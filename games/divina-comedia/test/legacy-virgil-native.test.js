import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {createHeadlessRuntime,instantiateAnimatedCharacter} from '@sofia/engine';import {Asset,Texture} from '@sofia/engine/playcanvas';
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';
async function nativeContainer(app,file){const bytes=await readFile(new URL('../public/assets/characters/legacy/'+file,import.meta.url));const options={image:{processAsync(_image,callback){const asset=new Asset('headless-image','texture');asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});asset.loaded=true;app.assets.add(asset);callback(null,asset);}}};const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);const parsed=await new Promise((res,rej)=>GlbParser.parse(file,'',input,app.graphicsDevice,app.assets,options,[],(error,data)=>error?rej(error):res(data)));const asset=new Asset(file,'container');app.assets.add(asset);asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;return asset;}
function pose(entity){const out=[];const visit=o=>{const p=o.getLocalPosition(),q=o.getLocalRotation();out.push(p.x,p.y,p.z,q.x,q.y,q.z,q.w);for(const c of o.children)visit(c);};visit(entity);return out;}
function componentMeshes(entity){let count=entity.render?.meshInstances.length??0;for(const c of entity.children)count+=componentMeshes(c);return count;}

import {createHash} from 'node:crypto';
test('actual source Virgil GLB retains adult rig, embedded atlas, native skin and five real motion clips',async()=>{
  const bytes=await readFile(new URL('../public/assets/characters/legacy/virgil.glb',import.meta.url));
  const manifest=JSON.parse(await readFile(new URL('../public/assets/characters/legacy/virgil-manifest.json',import.meta.url)));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
  assert.equal(manifest.sourceCommit,'f23870a9f83d2107ed4bb6ed3014bb8753ae3375');
  assert.equal(manifest.staffIncluded,true);
  const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  assert.ok(doc.skins.length>=1&&doc.skins.every(s=>s.joints.length===65));
  assert.ok(doc.nodes.filter(n=>n.skin!==undefined).length>=6);
  assert.ok(doc.images.length>=3&&doc.images.every(i=>!i.uri));
  assert.ok(doc.animations.every(a=>a.channels.length>=53));
  const rt=createHeadlessRuntime();const {app}=rt;
  try{
    rt.start();const asset=await nativeContainer(app,'virgil.glb');
    const actor=instantiateAnimatedCharacter(app,asset,{name:'Virgílio',forwardOffset:180,
      clips:{idle:'Idle',walk:'Walk',run:'Run',talk:'Talk',cast:'Cast'}});
    try{
      assert.equal(componentMeshes(actor.visual),manifest.meshes);
      assert.deepEqual(actor.clipNames,['Idle','Walk','Run','Talk','Cast']);
      assert.ok(actor.visual.findByName('Head')&&actor.visual.findByName('hand_r'));
      for(let i=0;i<12;i++)app.update(1/60);
      const idle=pose(actor.visual);actor.setMotion('walk',2);
      for(let i=0;i<25;i++)app.update(1/60);
      assert.equal(actor.animationState,'walk');assert.ok(pose(actor.visual).some((v,i)=>Math.abs(v-idle[i])>.02));
      for(const mode of ['run','talk','cast']){
        actor.setMotion(mode);
        for(let i=0;i<12;i++)app.update(1/60);
        assert.equal(actor.animationState,mode);
      }
    }finally{actor.dispose();}
  }finally{rt.dispose();}
});
