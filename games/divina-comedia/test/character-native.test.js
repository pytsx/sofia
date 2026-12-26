import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,instantiateAnimatedCharacter,createLocalBodyVisibility} from '@sofia/engine';
import {Asset,Texture,LAYERID_WORLD} from '@sofia/engine/playcanvas';
// The internal parser is used only in this test against pinned 2.25.0 to
// feed original GLB bytes to PlayCanvas in Node. Browser uses public registry.
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';
import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';

const clipMap={idle:'Idle',walk:'Walking_A',run:'Running_A'};
const hide=['1H_Sword_Offhand','Badge_Shield','Rectangle_Shield','Round_Shield','Spike_Shield','1H_Sword','2H_Sword'];
const hash='60428e3abc09ba83e595d256e3af8c5c976b46cdae599f0802fc82b4a3445168';

test('authored CC0 Knight GLB uses real PlayCanvas rig clips and crossfades in headless mode',async()=>{
  const bytes=await readFile(new URL('../public/assets/characters/knight.glb',import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
  const runtime=createHeadlessRuntime();
  const {app}=runtime;
  let character;
  try{
    // NullGraphicsDevice cannot decode browser images. Supply native 1×1
    // textures ONLY here; original mesh, joints, skin and animation data are
    // parsed intact by PlayCanvas. No visual claim from this headless check.
    const options={image:{processAsync(_image,callback){
      const asset=new Asset('headless-image','texture');
      asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});
      asset.loaded=true;app.assets.add(asset);callback(null,asset);
    }}};
    const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    const parsed=await new Promise((resolve,reject)=>GlbParser.parse('knight.glb','',input,app.graphicsDevice,app.assets,options,[],(error,data)=>error?reject(error):resolve(data)));
    assert.ok(parsed.animations.length>=70);assert.ok(parsed.skins.length>0);
    const asset=new Asset('Knight','container');app.assets.add(asset);
    asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;
    character=instantiateAnimatedCharacter(app,asset,{name:'Viajante',scale:.75,forwardOffset:180,clips:clipMap,hide});
    runtime.start();
    const layer=app.scene.layers.getLayerById(LAYERID_WORLD);
    const originalDraw=layer.meshInstances.slice(),originalShadows=layer.shadowCasters.slice();
    assert.ok(originalDraw.length>0&&originalShadows.length>0,'Actual Knight visible mesh and shadow caster sets required');
    const visibility=createLocalBodyVisibility(app,character.visual);
    visibility.setHidden(true);
    assert.equal(layer.meshInstances.length,0,'First person must not draw any local body mesh');
    assert.deepEqual(layer.shadowCasters,originalShadows,'Native shadow caster set is unchanged');
    assert.ok(originalShadows.every(mesh=>mesh.visible&&mesh.castShadows));
    const snapshot=()=>{
      const values=[];
      const visit=node=>{const q=node.getLocalRotation();values.push(q.x,q.y,q.z,q.w);for(const child of node.children)visit(child);};
      visit(character.visual);return values;
    };
    for(let i=0;i<12;i++)app.update(1/60);
    assert.equal(character.animationState,'idle');
    const idle=snapshot();
    character.setMotion('walk');
    for(let i=0;i<30;i++)app.update(1/60);
    assert.equal(character.animationState,'walk');assert.ok(character.animationTime>0);
    assert.ok(snapshot().some((v,i)=>Math.abs(v-idle[i])>.01),'Actual joint pose must change');
    character.setMotion('run');
    for(let i=0;i<30;i++)app.update(1/60);
    assert.equal(character.animationState,'run');
    assert.ok(character.animationTime>0);
    visibility.setHidden(false);
    assert.deepEqual(new Set(layer.meshInstances),new Set(originalDraw),'Third person restores exactly originally visible meshes, not disabled gear');
    assert.deepEqual(new Set(layer.shadowCasters),new Set(originalShadows));
    visibility.dispose();
  }finally{character?.dispose();runtime.dispose();}
});
