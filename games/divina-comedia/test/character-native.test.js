import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,instantiateAnimatedCharacter,createLocalBodyVisibility,attachFirstPersonViewmodel} from '@sofia/engine';
import {Asset,Texture,LAYERID_WORLD,Entity,ASPECT_MANUAL} from '@sofia/engine/playcanvas';
// Native parser used in headless tests only; browser uses public registry.
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';
import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';

const bodyHash='f0da88ec6d3139546587b1f8a639ffbf4b8c491678e783d29a86b4db0d653c0d';
const armsHash='5c342d8bf84b19b35ce8ca593db80be90c1974dde8e2ff84ba3fd7eb50befeda';
async function nativeContainer(app,file,expected){
  const bytes=await readFile(new URL('../public/assets/characters/'+file,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected);
  // NullGraphicsDevice cannot decode browser images. Supply native 1×1
  // textures ONLY here; original mesh, joints, skin and animation are parsed.
  const options={image:{processAsync(_image,callback){
    const asset=new Asset('headless-image','texture');
    asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});
    asset.loaded=true;app.assets.add(asset);callback(null,asset);
  }}};
  const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const parsed=await new Promise((resolve,reject)=>GlbParser.parse(file,'',input,app.graphicsDevice,app.assets,options,[],(error,data)=>error?reject(error):resolve(data)));
  assert.ok(parsed.animations.length>=3);assert.ok(parsed.skins.length>0);
  const asset=new Asset(file,'container');app.assets.add(asset);
  asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;
  return asset;
}
const clipMap={idle:'Idle',creep:'Walk',walk:'Run',run:'Run'};
const speedByState={creep:1.04,walk:6.02,run:6.02};

test('authored human GLB uses native proportional skin, exact clips and velocity-matched gait',async()=>{
  const runtime=createHeadlessRuntime();
  const {app}=runtime;
  let character;
  try{
    character=instantiateAnimatedCharacter(app,await nativeContainer(app,'humanoid.glb',bodyHash),{
      name:'Viajante',scale:1,forwardOffset:180,clips:clipMap,speedByState
    });
    runtime.start();
    const layer=app.scene.layers.getLayerById(LAYERID_WORLD);
    const originalDraw=layer.meshInstances.slice(),originalShadows=layer.shadowCasters.slice();
    assert.ok(originalDraw.length>0&&originalShadows.length>0);
    const visibility=createLocalBodyVisibility(app,character.visual);
    visibility.setHidden(true);
    assert.equal(layer.meshInstances.length,0,'First person does not draw a local body mesh');
    assert.deepEqual(layer.shadowCasters,originalShadows,'Real native body shadows remain');
    const snapshot=()=>{
      const values=[];
      const visit=node=>{const q=node.getLocalRotation();values.push(q.x,q.y,q.z,q.w);for(const child of node.children)visit(child);};
      visit(character.visual);return values;
    };
    for(let i=0;i<12;i++)app.update(1/60);
    assert.equal(character.animationState,'idle');
    const idle=snapshot();
    character.setMotion('walk',4.75);
    for(let i=0;i<30;i++)app.update(1/60);
    assert.equal(character.animationState,'walk');assert.ok(character.animationTime>0);
    assert.ok(Math.abs(character.visual.anim.speed-4.75/6.02)<1e-6);
    assert.ok(snapshot().some((v,i)=>Math.abs(v-idle[i])>.01),'Actual native joint pose must change');
    character.setMotion('run',7.35);
    for(let i=0;i<30;i++)app.update(1/60);
    assert.equal(character.animationState,'run');assert.ok(Math.abs(character.visual.anim.speed-7.35/6.02)<1e-6);
    visibility.setHidden(false);
    assert.deepEqual(new Set(layer.meshInstances),new Set(originalDraw));
    assert.deepEqual(new Set(layer.shadowCasters),new Set(originalShadows));
    visibility.dispose();
  }finally{character?.dispose();runtime.dispose();}
});

test('real Guard arm rig projects both anatomical hands and isolates overlay draw/shadow lists',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const worldCamera=new Entity('World camera');worldCamera.addComponent('camera',{fov:70});app.root.addChild(worldCamera);
    worldCamera.setPosition(0,1.64,0);
    const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{
      name:'Native arms',scale:1,forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}
    });
    const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms);
    const world=app.scene.layers.getLayerById(LAYERID_WORLD);
    const layer=viewmodel.layer;
    assert.ok(layer.meshInstances.length>0,'Actual GLB arm meshes belong to the overlay');
    assert.equal(world.meshInstances.length,0,'No duplicated arms in world render');
    assert.equal(world.shadowCasters.length,0,'No duplicated world body shadows');
    assert.equal(layer.shadowCasters.length,0,'First-person arms do not cast a second shadow');
    assert.equal(viewmodel.camera.camera.clearColorBuffer,false);
    assert.equal(viewmodel.camera.camera.clearDepthBuffer,true);
    assert.ok(viewmodel.camera.camera.priority>worldCamera.camera.priority);
    assert.deepEqual(viewmodel.camera.camera.layers,[layer.id]);
    runtime.start();
    for(let i=0;i<30;i++)app.update(1/60);
    const camera=viewmodel.camera.camera;
    camera.aspectRatioMode=ASPECT_MANUAL;camera.aspectRatio=1280/720;
    camera.onAppPrerender();
    const hands=['hand_l','hand_r'].map(name=>{
      const joint=arms.visual.findByName(name);assert.ok(joint,'Original hand joint '+name);
      const position=joint.getPosition(),screen=camera.worldToScreen(position,undefined,1280,720);
      return {x:screen.x/1280,y:screen.y/720};
    });
    console.log('Native guard hand projection:',hands);
    assert.ok(hands[0].x>.04&&hands[0].x<.48&&hands[1].x>.52&&hands[1].x<.96);
    assert.ok(hands.every(p=>p.y>.52&&p.y<.98),'Both guard hands must be inside lower screen');
    viewmodel.update({view:'third',actualSpeed:0,yaw:0,dt:1/60});
    assert.equal(viewmodel.visible,false);assert.equal(viewmodel.camera.enabled,false);
    viewmodel.update({view:'first',actualSpeed:4.75,yaw:.4,dt:1/60});
    assert.equal(viewmodel.visible,true);assert.equal(viewmodel.camera.enabled,true);
    assert.ok(arms.root.getLocalPosition().length()>1);
  }finally{runtime.dispose();}
});
