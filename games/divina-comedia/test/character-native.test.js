import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,instantiateAnimatedCharacter,createLocalBodyVisibility,attachFirstPersonViewmodel} from '@sofia/engine';
import {Asset,Texture,LAYERID_WORLD,Entity,ASPECT_MANUAL} from '@sofia/engine/playcanvas';
// Native parser used in headless tests only; browser uses public registry.
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';
import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';

const bodyHash='87cba330e9aae0841ee4886ee68955c7fe5a486df1b0686fab000353434485c3';
const armsHash='5c6a1d266195b85c8e8930cd6a17cd3ebc70113e5a3d1f7f28cf9556a5d8148e';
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

test('native authored combat interrupts gait, uses both same rig poses, holds an authored block, and recovers',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const body=instantiateAnimatedCharacter(app,await nativeContainer(app,'humanoid.glb',bodyHash),{clips:clipMap,speedByState});
    const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}});
    const {createCombatAnimationPresenter}=await import('../src/combat-animation.js');
    const combat=createCombatAnimationPresenter(body,arms);
    const state={mode:'play',player:{activeSlot:'sword',shield:false}};
    const tick=n=>{for(let i=0;i<n;i++){body.setMotion('walk',4.75);combat.update(state,1/60,4.75);app.update(1/60);}};
    const hand=c=>c.visual.findByName('hand_r').getLocalRotation().clone();
    runtime.start();tick(20);
    const original=hand(arms);
    combat.event({type:'attack',id:'player',action:'sword',combo:0});
    tick(10);
    assert.match(body.animationState,/SwordSlash/);assert.match(arms.animationState,/SwordSlash/);
    assert.ok(!hand(arms).equals(original));
    assert.ok(body.animationTime>0&&arms.animationTime>0);
    tick(16);
    assert.equal(body.animationState,'walk');assert.match(arms.animationState,/SwordIdle/);
    state.player.shield=true;tick(30);
    assert.match(arms.animationState,/SwordBlock/);assert.equal(arms.visual.anim.speed,0);
    const frozen=hand(arms);tick(20);assert.ok(hand(arms).equals(frozen));
    state.player.shield=false;tick(12);assert.equal(body.animationState,'walk');
    state.player.activeSlot='fire';combat.event({type:'slot'});combat.event({type:'cast',id:'fire',heavy:false});
    tick(8);assert.match(arms.animationState,/CastSweep/);
    tick(14);assert.match(arms.animationState,/action:Idle/);
    combat.event({type:'cast',id:'ice',heavy:true});tick(8);
    assert.match(body.animationState,/CastReach/);
    state.mode='paused';tick(1);assert.equal(body.animationState,'walk');
    body.dispose();arms.dispose();
  }finally{runtime.dispose();}
});

test('shared native prefab clones do not unload owner asset on discard or failed clone',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const asset=await nativeContainer(app,'humanoid.glb',bodyHash);
    const clone=instantiateAnimatedCharacter(app,asset,{clips:clipMap,ownsAsset:false});
    const clone2=instantiateAnimatedCharacter(app,asset,{clips:clipMap,ownsAsset:false});
    clone.dispose();assert.equal(app.assets.get(asset.id),asset);assert.ok(asset.resource);
    assert.throws(()=>instantiateAnimatedCharacter(app,asset,{clips:{idle:'bad',walk:'Walk',run:'Run'},ownsAsset:false}),/not found/);
    assert.equal(app.assets.get(asset.id),asset);assert.ok(asset.resource);
    runtime.start();clone2.setMotion('run',7.35);for(let i=0;i<12;i++)app.update(1/60);
    assert.equal(clone2.animationState,'run');clone2.dispose();assert.ok(asset.resource);
    asset.unload();app.assets.remove(asset);
  }finally{runtime.dispose();}
});

test('native combat viewmodel has meaningful projected hand motion without modifying joints',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const worldCamera=new Entity('Combat camera');worldCamera.addComponent('camera',{fov:70});app.root.addChild(worldCamera);
    worldCamera.setPosition(0,1.67,0);
    const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}});
    const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms);
    const camera=viewmodel.camera.camera;camera.aspectRatioMode=ASPECT_MANUAL;camera.aspectRatio=1280/720;
    runtime.start();
    const captures={};
    for(const [clip,duration] of [['Idle',2.5],['SwordIdle',1.6666666],['SwordSlash',1.5333333],['SwordBlock',1.2],['CastReach',.9333333],['CastSweep',.8]]){
      const poseOffset=clip.startsWith('Sword')?{x:0,y:.30,z:-.42}:clip==='Idle'?{x:0,y:.32,z:-.42}:undefined;
      for(let j=0;j<30;j++)viewmodel.update({view:'first',actualSpeed:0,yaw:0,dt:1/60,poseOffset});
      arms.setAction(clip,{blend:0,speed:1,restart:true});
      const samples=[];
      for(let i=0;i<Math.floor(duration*60);i++){
        app.update(1/60);camera.onAppPrerender();
        if(i%6===0)samples.push(['hand_l','hand_r'].map(name=>{
          const p=camera.worldToScreen(arms.visual.findByName(name).getPosition(),undefined,1280,720);
          return [Math.round(p.x/12.8),Math.round(p.y/7.2),Math.round(p.z*100)/100];
        }));
      }
      captures[clip]=samples;
    }
    console.log('Native combat projected frames containing a hand:',Object.fromEntries(Object.entries(captures).map(([clip,samples])=>[clip,[samples.filter(frame=>frame.some(([x,y,z])=>x>0&&x<100&&y>0&&y<100&&z>0)).length,samples.length]])));
    for(const [clip,samples] of Object.entries(captures)){
      assert.ok(samples.some(frame=>frame.some(([x,y,z])=>x>0&&x<100&&y>0&&y<100&&z>0)),clip+' shows at least one real hand');
      if(!['SwordIdle','Idle'].includes(clip))assert.ok(samples.some((frame,i)=>i>0&&frame.some((p,h)=>Math.hypot(p[0]-samples[0][h][0],p[1]-samples[0][h][1])>10)),clip+' real motion');
    }
  }finally{runtime.dispose();}
});
