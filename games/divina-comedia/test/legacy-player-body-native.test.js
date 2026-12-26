import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {createHeadlessRuntime,instantiateAnimatedCharacter} from '@sofia/engine';import {Asset,Texture} from '@sofia/engine/playcanvas';
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';
async function nativeContainer(app,file){const bytes=await readFile(new URL('../public/assets/characters/'+file,import.meta.url));const options={image:{processAsync(_image,callback){const asset=new Asset('headless-image','texture');asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});asset.loaded=true;app.assets.add(asset);callback(null,asset);}}};const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);const parsed=await new Promise((res,rej)=>GlbParser.parse(file,'',input,app.graphicsDevice,app.assets,options,[],(error,data)=>error?rej(error):res(data)));const asset=new Asset(file,'container');app.assets.add(asset);asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;return asset;}
function pose(entity){const out=[];const visit=o=>{const p=o.getLocalPosition(),q=o.getLocalRotation();out.push(p.x,p.y,p.z,q.x,q.y,q.z,q.w);for(const c of o.children)visit(c);};visit(entity);return out;}
function componentMeshes(entity){let count=entity.render?.meshInstances.length??0;for(const c of entity.children)count+=componentMeshes(c);return count;}

import {Entity} from '@sofia/engine/playcanvas';
import {createHash} from 'node:crypto';
const root=new URL('../public/assets/characters/',import.meta.url);
const parse=bytes=>{const n=bytes.readUInt32LE(12);return {doc:JSON.parse(bytes.subarray(20,20+n)),bin:bytes.subarray(28+n)};};
function bytesAt(glb,index){
 const a=glb.doc.accessors[index],v=glb.doc.bufferViews[a.bufferView];
 const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
 const size={5121:1,5123:2,5125:4,5126:4}[a.componentType],row=width*size;
 const first=(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??row;
 if(stride===row)return glb.bin.subarray(first,first+a.count*row);
 return Buffer.concat(Array.from({length:a.count},(_,i)=>glb.bin.subarray(first+i*stride,first+i*stride+row)));
}
const names=['Idle','Walk','Run','SwordIdle','SwordWalk','SwordRun','SwordSlash','SwordBlock','Guard','CastReach','CastSweep'];
test('all 1430 rotation/translation channels have identical first-person samples and times; exact original skin and hand grip',async()=>{
 const armsBytes=await readFile(new URL('legacy-player-world-arms.glb',root)),bodyBytes=await readFile(new URL('legacy-player-body.glb',root));
 const manifest=JSON.parse(await readFile(new URL('legacy-player-body-manifest.json',root)));
 assert.equal(createHash('sha256').update(armsBytes).digest('hex'),manifest.armsSHA256);
 assert.equal(createHash('sha256').update(bodyBytes).digest('hex'),manifest.sha256);
 assert.equal(manifest.sourceCommit,'f23870a9f83d2107ed4bb6ed3014bb8753ae3375');
 const arms=parse(armsBytes),body=parse(bodyBytes);
 assert.deepEqual(arms.doc.animations.map(a=>a.name),names);
 assert.deepEqual(body.doc.animations.map(a=>a.name),names);
 const jointNames=(x)=>x.doc.skins[0].joints.map(i=>x.doc.nodes[i].name);
 assert.equal(jointNames(body).length,65);assert.deepEqual(jointNames(body),jointNames(arms));
 // Bind matrices and local joint poses are identical, not just names.
 for(const s of body.doc.skins){
   assert.deepEqual(s.joints.map(i=>body.doc.nodes[i].name),jointNames(arms));
   assert.deepEqual(bytesAt(body,s.inverseBindMatrices),bytesAt(arms,arms.doc.skins[0].inverseBindMatrices));
 }
 let count=0;
 for(const [i,a] of arms.doc.animations.entries()){
   const b=body.doc.animations[i];assert.equal(a.channels.length,b.channels.length);
   for(const [j,c] of a.channels.entries()){
     const d=b.channels[j],as=a.samplers[c.sampler],bs=b.samplers[d.sampler];
     assert.equal(arms.doc.nodes[c.target.node].name,body.doc.nodes[d.target.node].name);
     assert.equal(c.target.path,d.target.path);
     assert.equal(as.interpolation,bs.interpolation);
     assert.deepEqual(bytesAt(arms,as.input),bytesAt(body,bs.input));
     assert.deepEqual(bytesAt(arms,as.output),bytesAt(body,bs.output));count++;
   }
 }
 assert.equal(count,1430);
 const socket=body.doc.nodes.find(n=>n.name==='PilgrimSwordSocket');
 assert.ok(socket);const hand=body.doc.nodes.find(n=>n.name==='hand_r');
 assert.ok(hand.children.includes(body.doc.nodes.indexOf(socket)));
 for(const [i,v] of [-.048,.094,.123].entries())assert.ok(Math.abs(socket.translation[i]-v)<1e-7);
 assert.ok(socket.scale.every(v=>Math.abs(v-.88)<1e-7));
 const armPrim=arms.doc.meshes[arms.doc.nodes.find(n=>n.skin!==undefined).mesh].primitives[0];
 const bodyPrim=body.doc.meshes[body.doc.nodes.find(n=>n.skin!==undefined).mesh].primitives[0];
 for(const attr of ['POSITION','NORMAL','JOINTS_0','WEIGHTS_0','TEXCOORD_0','COLOR_0'])
   assert.deepEqual(bytesAt(arms,armPrim.attributes[attr]),bytesAt(body,bodyPrim.attributes[attr]),'same arm surface attribute '+attr);
 // Exact original eyeDrawRange.body keeps torso and arms, removes neck/head.
 const pos=bytesAt(body,bodyPrim.attributes.POSITION),idx=bytesAt(body,bodyPrim.indices),eyes=bytesAt(arms,armPrim.indices),width={5123:2,5125:4}[body.doc.accessors[bodyPrim.indices].componentType];
 const read=(buffer,offset)=>width===2?buffer.readUInt16LE(offset):buffer.readUInt32LE(offset);
 const inside=i=>{const x=pos.readFloatLE(i*12),y=pos.readFloatLE(i*12+4);return y<1.52||(y>1.08&&Math.abs(x)>.25);};
 const expected=[];for(let offset=0;offset<idx.length;offset+=3*width){if([0,width,width*2].every(k=>inside(read(idx,offset+k))))expected.push(idx.subarray(offset,offset+3*width));}
 assert.deepEqual(eyes,Buffer.concat(expected));
 const bh=body.doc.nodes.find(n=>n.name==='Head'),ah=arms.doc.nodes.find(n=>n.name==='Head');
 assert.ok(bh.children.some(i=>body.doc.nodes[i].mesh!==undefined));assert.ok(ah.children.every(i=>arms.doc.nodes[i].mesh===undefined));
 for(const name of ['PilgrimBodyPart_065','PilgrimBodyPart_066','PilgrimBodyPart_067'])assert.ok(arms.doc.nodes.find(n=>n.name===name).mesh!==undefined,'retain original complete garment '+name);
 assert.equal(arms.doc.nodes.find(n=>n.name==='PilgrimBodyPart_068').mesh,undefined,'hide original face');
 for(const clip of manifest.worldMaster){assert.ok(clip.flatSupportRange.every(x=>Number.isFinite(x)&&x>=-.19-1e-7&&x<=.16+1e-7));}
 const rotation=(a,n)=>{const c=a.channels.find(c=>arms.doc.nodes[c.target.node].name===n&&c.target.path==='rotation');return bytesAt(arms,a.samplers[c.sampler].output);};
 const digits=jointNames(arms).filter(n=>/^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/.test(n));
 assert.equal(digits.length,30);
 const idle=arms.doc.animations.find(a=>a.name==='Idle'),sword=arms.doc.animations.find(a=>a.name==='SwordIdle');
 for(const n of digits){
  const original=rotation(idle,n),grip=rotation(sword,n);
  for(const clip of arms.doc.animations.filter(a=>a.name.startsWith('Sword'))){
   if(n.endsWith('_r')){const q=rotation(clip,n);for(let i=0;i<q.length;i+=16)assert.deepEqual(q.subarray(i,i+16),grip.subarray(0,16),'stable literal sword grip '+clip.name+' '+n);}
  }
  for(let i=0;i<original.length;i+=16)assert.deepEqual(original.subarray(i,i+16),original.subarray(0,16),'stationary digits stable');
 }

});
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const rotationDelta=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)));
test('actual native PlayCanvas samples all 65 joints and exact sword socket at matching normalized time in both views',async()=>{
 const rt=createHeadlessRuntime(),{app}=rt;
 let body,arms;
 try{
  rt.start();
  const a=await nativeContainer(app,'legacy-player-world-arms.glb'),b=await nativeContainer(app,'legacy-player-body.glb');
  const options={forwardOffset:180,clips:{idle:'Idle',walk:'Walk',run:'Run'}};
  arms=instantiateAnimatedCharacter(app,a,options);body=instantiateAnimatedCharacter(app,b,options);
  const fp=parse(await readFile(new URL('legacy-player-world-arms.glb',root)));
  const boneNames=fp.doc.skins[0].joints.map(n=>fp.doc.nodes[n].name);
  const w=body.visual.findByName('PilgrimSwordSocket'),f=arms.visual.findByName('PilgrimSwordSocket');
  const we=body.visual.findByName('PilgrimEyeSocket'),fe=arms.visual.findByName('PilgrimEyeSocket');assert.ok(we&&fe);
  assert.ok(f);
  assert.ok(w);
  let maxTranslation=0,maxRotation=0,maxSocket=0;
  for(const clip of names){
    for(const c of [body,arms])c.setAction(clip,{blend:0,loop:false,restart:true});
    app.update(1/60);
    const duration=body.clipDuration(clip);
    assert.equal(duration,arms.clipDuration(clip));
    for(const phase of [0,.125,.25,.375,.5,.625,.75,.875,.999]){
      for(const c of [body,arms])c.freezeAnimationAt(duration*phase);
      app.update(1/60);
      for(const name of boneNames){
        const x=body.visual.findByName(name),y=arms.visual.findByName(name);
        assert.ok(x&&y);
        const pos=delta(x.getLocalPosition(),y.getLocalPosition()),rot=rotationDelta(x.getLocalRotation(),y.getLocalRotation());
        maxTranslation=Math.max(maxTranslation,pos);maxRotation=Math.max(maxRotation,rot);
        assert.ok(pos<1e-6,clip+' '+name+' translation');assert.ok(rot<.002,clip+' '+name+' rotation');
      }
      const socket=delta(w.getPosition(),f.getPosition());maxSocket=Math.max(maxSocket,socket);
      assert.ok(socket<1e-5,clip+' sword socket');assert.ok(delta(we.getPosition(),fe.getPosition())<1e-5,clip+' exact original eye socket');
      assert.ok(rotationDelta(w.getRotation(),f.getRotation())<.002,clip+' sword orientation');
    }
  }
  console.log({nativePoseSamples:names.length*9*65,maxTranslation,maxRotation,maxSocket});
 }finally{body?.dispose();arms?.dispose();rt.dispose();}
});
