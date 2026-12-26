import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHeadlessRuntime,instantiateAnimatedCharacter} from '@sofia/engine';
import {Asset,Texture} from '@sofia/engine/playcanvas';
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';
import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';
import {createLegacyVisuals} from '../src/legacy-visuals.js';
async function actualContainer(app,url){
  const bytes=await readFile(url);
  const options={image:{processAsync(_image,cb){
    const asset=new Asset('headless-texture','texture');asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});
    asset.loaded=true;app.assets.add(asset);cb(null,asset);
  }}};
  const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const file=url.pathname.split('/').at(-1);
  const parsed=await new Promise((resolve,reject)=>GlbParser.parse(file,'',input,app.graphicsDevice,app.assets,options,[],(error,data)=>error?reject(error):resolve(data)));
  const asset=new Asset(file,'container');app.assets.add(asset);
  asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;return asset;
}
const root=new URL('../public/assets/characters/',import.meta.url);
test('the actual native visual host instantiates, animates, removes and reuses original combat models from scoped snapshots',async()=>{
  const runtime=createHeadlessRuntime(),app=runtime.app;
  let visuals,character;
  try{
    const guideAsset=await actualContainer(app,new URL('humanoid.glb',root));
    character=instantiateAnimatedCharacter(app,guideAsset,{clips:{idle:'Idle',walk:'Run',run:'Run'}});
    visuals=await createLegacyVisuals(app,file=>new URL('legacy/'+file,root),{loadAsset:actualContainer});
    const sword=visuals.attachSword(character);assert.equal(sword.parent.name,'hand_r');
    runtime.start();
    const snapshot={time:0,guide:{x:0,y:1.45,z:40,yaw:0,action:'idle'},enemies:[{id:7,kind:'Fome da Loba',x:4,y:0,z:-33,yaw:Math.PI/2,action:'walk'}],
      projectiles:[{id:1,kind:'fire',x:1,y:2,z:3,heavy:false}],warnings:[{id:3,kind:'fire',x:0,y:1,z:6,r:2}]};
    visuals.sync(snapshot);assert.deepEqual(visuals.diagnostics(),{enemies:1,effects:2});
    const virgil=app.root.findByName('Virgílio');assert.ok(virgil.children[0].findByName('Head'));
    const wolf=app.root.findByName('Fome da Loba');assert.ok(wolf);assert.equal(wolf.getPosition().z,-33);
    const native=wolf.children[0];for(let i=0;i<20;i++)app.update(1/60);
    assert.equal(native.anim.baseLayer.activeState,'walk');
    const direction=native.forward; // forward -Z of the visual, its authored mesh faces +Z
    assert.ok(Number.isFinite(direction.x));
    snapshot.enemies[0].action='attack';visuals.sync(snapshot);for(let i=0;i<10;i++)app.update(1/60);
    assert.equal(native.anim.baseLayer.activeState,'action:Attack:once');
    snapshot.enemies=[];snapshot.projectiles=[];snapshot.warnings=[];visuals.sync(snapshot);
    assert.deepEqual(visuals.diagnostics(),{enemies:0,effects:0});assert.equal(wolf.enabled,false);assert.equal(wolf.name,'Pooled Fome da Loba');
    snapshot.enemies=[{id:8,kind:'Fome da Loba',x:2,y:0,z:7,yaw:0,action:'idle'}];visuals.sync(snapshot);assert.ok(app.root.findByName('Fome da Loba')===wolf,'native pooled model reuses exact instance across waves');assert.equal(wolf.enabled,true);
    visuals.reset();assert.deepEqual(visuals.diagnostics(),{enemies:0,effects:0});
  }finally{visuals?.dispose();character?.dispose();runtime.dispose();}
});
