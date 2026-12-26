/** Offline shared world-motion conversion, no renderer dependency in game. */
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const sha='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const [repo,armsPath,bodyPath,out,blendArg='0.8']=process.argv.slice(2);
const blend=Number(blendArg);if(!Number.isFinite(blend)||blend<0||blend>1)throw Error('Invalid composition weight');
if(!out)throw Error('Usage: node prepare-legacy-player-motion.mjs <Travessia> <approved static arms GLB> <original body GLB> <output>');
const get=f=>JSON.parse(gunzipSync(execFileSync('git',['-C',repo,'show',sha+':engine/assets/'+f+'.gz'],{maxBuffer:20*1024*1024})));
const source={...get('movimentos'),...get('mocap')};
const req=createRequire(resolve(repo,'engine/package.json')),threeRoot=resolve(dirname(req.resolve('three')),'..');
if(JSON.parse(readFileSync(resolve(threeRoot,'package.json'),'utf8')).version!=='0.186.0')throw Error('Pinned Three 0.186.0 needed');
const T=await import(pathToFileURL(resolve(threeRoot,'build/three.module.js')));
const hash=b=>createHash('sha256').update(b).digest('hex');
const parse=(path,expected)=>{const bytes=readFileSync(path);if(hash(bytes)!==expected)throw Error('Unexpected geometry source');const n=bytes.readUInt32LE(12);return {doc:JSON.parse(bytes.subarray(20,20+n)),bin:bytes.subarray(28+n)};};
const arms=parse(armsPath,'a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb');
const body=parse(bodyPath,'34be7f2395eb42fdd8e9866f6e532f82aa9d8a64d93d6463fcd973e26f303af0');
const joints=arms.doc.skins[0].joints.map(i=>arms.doc.nodes[i]);
const value=(g,a)=>{const at=g.doc.accessors[a],v=g.doc.bufferViews[at.bufferView],n={VEC3:3,VEC4:4}[at.type],off=(v.byteOffset??0)+(at.byteOffset??0);return Array.from({length:n},(_,i)=>g.bin.readFloatLE(off+4*i));};
function prior(name,joint){const a=arms.doc.animations.find(a=>a.name===name),c=a.channels.find(c=>arms.doc.nodes[c.target.node].name===joint&&c.target.path==='rotation');return value(arms,a.samplers[c.sampler].output);}
function array(g,a){const at=g.doc.accessors[a],v=g.doc.bufferViews[at.bufferView],n={SCALAR:1,VEC3:3,VEC4:4}[at.type],off=(v.byteOffset??0)+(at.byteOffset??0);return Array.from({length:n*at.count},(_,i)=>g.bin.readFloatLE(off+4*i));}
const fpTracks=new Map(arms.doc.animations.map(a=>[a.name,{duration:Math.max(...a.samplers.map(s=>arms.doc.accessors[s.input].max?.[0]??array(arms,s.input).at(-1))),tracks:new Map(a.channels.filter(c=>c.target.path==='rotation').map(c=>{const s=a.samplers[c.sampler];return [arms.doc.nodes[c.target.node].name,new T.QuaternionKeyframeTrack('q',array(arms,s.input),array(arms,s.output)).createInterpolant()];}))}]));
const isArm=n=>/^(clavicle|upperarm|lowerarm|hand)_[lr]$/.test(n);
const isDigit=n=>/^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/.test(n);
const sourceClips=new Map(Object.entries(source).map(([name,[duration,tracks]])=>[name,{duration,tracks:new Map(tracks.map(([path,t,v])=>[path,(path.endsWith('.quaternion')?new T.QuaternionKeyframeTrack(path,t,v):new T.VectorKeyframeTrack(path,t,v)).createInterpolant()]))}]));
// World-authored mocap/animation; no camera-oriented shoulders or hand placement.
// Weapon idle uses original guarded warrior base pose; the owner controls duration
// in gameplay and each source is sampled at the same normalized phase.
const mapping=[
 ['Idle','idle',2.5,false],['Walk','walk',1.1,false],['Run','run',.78,false],
 ['SwordIdle','idle',2.5,true],['SwordWalk','walk',1.1,true],['SwordRun','run',.78,true],['SwordSlash','attack',.40,true],['SwordBlock','guard',1.2,true],
 ['Guard','prepare',1,false],['CastReach','cast',.46,false],['CastSweep','cast',.33,false],
];
// Same flat-floor sole sample and bounded root support formula as original
// corpo.js + groundActionMotion. This changes only visual root vertical
// support, never simulation, limb lengths, or the horizontal root path.
const rigObjects=new Map(joints.map(j=>[j.name,new T.Object3D()]));
const scene=new T.Group(),byIndex=new Map(arms.doc.skins[0].joints.map(i=>[i,arms.doc.nodes[i].name]));
const parents=new Map(arms.doc.nodes.flatMap((n,i)=>(n.children??[]).map(c=>[c,i])));
for(const [i,name] of byIndex){const j=arms.doc.nodes[i],o=rigObjects.get(name);o.position.fromArray(j.translation??[0,0,0]);o.quaternion.fromArray(j.rotation??[0,0,0,1]);(rigObjects.get(byIndex.get(parents.get(i)))??scene).add(o);}
scene.updateMatrixWorld(true);
const eyes=get('humano-m').eyes,eyeCenter=new T.Vector3(...eyes[0]).lerp(new T.Vector3(...eyes[1]),.5);
// Original anatomical eye midpoint, in the exact original Head bind frame.
const eyeLocal=eyeCenter.clone().applyMatrix4(rigObjects.get('Head').matrixWorld.clone().invert()).toArray();
const sole=['l','r'].flatMap(side=>[['foot_',-.119],['ball_',.097]].map(([prefix,z])=>{const bone=rigObjects.get(prefix+side);return {bone,point:new T.Vector3(side==='l'?.11:-.11,0,z).applyMatrix4(bone.matrixWorld.clone().invert())};}));
const tracksets=mapping.map(([name,key,duration,armed])=>{
 const clip=sourceClips.get(key),frames=Math.ceil(duration*60),times=Array.from({length:frames+1},(_,i)=>i*duration/frames);
 const curves=joints.flatMap(j=>['rotation','translation'].map(path=>{
   const prop=path==='rotation'?'quaternion':'position',track=clip.tracks.get(j.name+'.'+prop),rest=j[path]??(path==='rotation'?[0,0,0,1]:[0,0,0]);
   let values=[];
   for(let i=0;i<=frames;i++){
     let v=track?Array.from(track.evaluate(i/frames*clip.duration)):rest;
     if(name==='SwordIdle'){
       // A modest authored guard layer avoids a static close-legged idle
       // without adopting its full crouch. Same data in both views.
       const guard=sourceClips.get('guard'),g=guard.tracks.get(j.name+'.'+prop);
       if(g){const sample=Array.from(g.evaluate(i/frames*guard.duration)),weight=.28;
         v=path==='rotation'?new T.Quaternion().fromArray(v).slerp(new T.Quaternion().fromArray(sample),weight).normalize().toArray():v.map((x,k)=>x+(sample[k]-x)*weight);}
     }
     if(path==='rotation'&&(isArm(j.name)||(['SwordSlash','SwordBlock','CastReach','CastSweep','Guard'].includes(name)&&['spine_02','spine_03'].includes(j.name)))){
       // Blend two exact source animations on this same rig: world base and
       // previous authored arm gesture, never camera-dependent at runtime.
       // Preserve original world torso/legs and all joint lengths.
       const f=fpTracks.get(name==='SwordWalk'?'Walk':name==='SwordRun'?'Run':name),sample=f.tracks.get(j.name).evaluate(i/frames*f.duration);
       const weight=blend*(j.name.startsWith('spine_')?.35:['Walk','Run','SwordWalk','SwordRun'].includes(name)?.30:1);
       v=new T.Quaternion().fromArray(v).slerp(new T.Quaternion().fromArray(sample),weight).normalize().toArray();
     }
     if(path==='rotation'&&isDigit(j.name)){
       if(armed&&j.name.endsWith('_r'))v=prior('SwordIdle',j.name); // exact previously approved original grip
       else if(name==='Idle'||name==='SwordIdle'||name==='SwordBlock')v=prior('Idle',j.name); // exact approved stable stationary open digits
     }
     values.push(...(path==='rotation'?new T.Quaternion().fromArray(v).normalize().toArray():v));
   }
   return {joint:j.name,path,values};
 }));
 const root=curves.find(c=>c.joint==='root'&&c.path==='translation'),support=[];
 for(let i=0;i<=frames;i++){
   for(const c of curves){const o=rigObjects.get(c.joint),width=c.path==='rotation'?4:3;(c.path==='rotation'?o.quaternion:o.position).fromArray(c.values,i*width);}
   scene.updateMatrixWorld(true);
   const bottom=Math.min(...sole.map(({bone,point})=>point.clone().applyMatrix4(bone.matrixWorld).y));
   const y=T.MathUtils.clamp(-Math.min(bottom,.16-(key==='run'?.14:0))-.038,-.19,.16);
   root.values[i*3+1]+=y;support.push(y);
 }
 return {name,key,duration,times,curves,support:[Math.min(...support),Math.max(...support)]};
});
const align=n=>(n+3)&~3;
function eyeRepresentation(g){
 const doc=structuredClone(g.doc),bin=Buffer.from(g.bin);
 // The original game retains all garment rings/sleeves; only the actual head
 // skin and head-mounted accessories are hidden from the eye view.
 const head=doc.nodes.find(n=>n.name==='Head');if(!head)throw Error('Original head missing');
 function hideAttached(index){const n=doc.nodes[index];if(n.mesh!==undefined){delete n.mesh;delete n.skin;delete n.weights;}for(const c of n.children??[])hideAttached(c);}
 for(const c of head.children??[])hideAttached(c);
 const face=doc.nodes.find(n=>n.name==='PilgrimBodyPart_068');if(!face||face.skin!==5)throw Error('Original face missing');delete face.mesh;delete face.skin;delete face.weights;
 const mesh=doc.meshes[doc.nodes.find(n=>n.name==='PilgrimBodyPart_063').mesh].primitives[0];
 const pos=doc.accessors[mesh.attributes.POSITION],pv=doc.bufferViews[pos.bufferView],po=(pv.byteOffset??0)+(pos.byteOffset??0),stride=pv.byteStride??12;
 const a=doc.accessors[mesh.indices],v=doc.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0);
 const size={5123:2,5125:4}[a.componentType];if(!size)throw Error('Unknown original index format');
 const read=i=>size===2?bin.readUInt16LE(off+i*size):bin.readUInt32LE(off+i*size);
 const inside=i=>{const x=bin.readFloatLE(po+i*stride),y=bin.readFloatLE(po+i*stride+4);return y<1.52||(y>1.08&&Math.abs(x)>.25);};
 let count=0,max=0,min=Infinity;
 for(let i=0;i<a.count;i+=3){const tri=[read(i),read(i+1),read(i+2)];if(!tri.every(inside))continue;for(const k of tri){if(size===2)bin.writeUInt16LE(k,off+count*size);else bin.writeUInt32LE(k,off+count*size);count++;max=Math.max(max,k);min=Math.min(min,k);}}
 a.count=count;a.max=[max];a.min=[min];
 return {doc,bin};
}
function geometryOnly(g){
 const doc=g.doc,oldAccessors=doc.accessors,oldViews=doc.bufferViews,oldMeshes=doc.meshes;
 if(doc.extensionsUsed?.some(n=>n!=='KHR_materials_unlit'))throw Error('Unknown geometry extension');
 doc.accessors=[];doc.bufferViews=[];doc.meshes=[];doc.animations=[];
 const views=new Map(),accessors=new Map(),meshes=new Map(),chunks=[];let len=0;
 const view=i=>{if(views.has(i))return views.get(i);const v=oldViews[i];if(v.buffer!==0)throw Error('External geometry');const off=align(len);if(off>len)chunks.push(Buffer.alloc(off-len));chunks.push(g.bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength));len=off+v.byteLength;const id=doc.bufferViews.push({...v,byteOffset:off})-1;views.set(i,id);return id;};
 const acc=i=>{if(accessors.has(i))return accessors.get(i);const a=oldAccessors[i];if(a.sparse)throw Error('Unsupported sparse geometry');const id=doc.accessors.push({...a,bufferView:view(a.bufferView)})-1;accessors.set(i,id);return id;};
 for(const n of doc.nodes)if(n.mesh!==undefined){if(!meshes.has(n.mesh)){const m=structuredClone(oldMeshes[n.mesh]);for(const p of m.primitives){for(const k of Object.keys(p.attributes))p.attributes[k]=acc(p.attributes[k]);if(p.indices!==undefined)p.indices=acc(p.indices);for(const t of p.targets??[])for(const k of Object.keys(t))t[k]=acc(t[k]);}meshes.set(n.mesh,doc.meshes.push(m)-1);}n.mesh=meshes.get(n.mesh);}
 for(const skin of doc.skins)if(skin.inverseBindMatrices!==undefined)skin.inverseBindMatrices=acc(skin.inverseBindMatrices);
 for(const image of doc.images)if(image.bufferView!==undefined)image.bufferView=view(image.bufferView);
 return {doc,bin:Buffer.concat(chunks)};
}
function render(g,file){
 g=geometryOnly(g);
 const {doc,bin}=g,nodes=new Map(doc.skins[0].joints.map(i=>[doc.nodes[i].name,i]));
 if(!doc.nodes.some(n=>n.name==='PilgrimEyeSocket')){
   const i=doc.nodes.push({name:'PilgrimEyeSocket',translation:eyeLocal})-1;
   (doc.nodes[nodes.get('Head')].children??=[]).push(i);
 }
 if(!doc.nodes.some(n=>n.name==='PilgrimSwordSocket')){
   const original=body.doc.nodes.find(n=>n.name==='PilgrimSwordSocket');
   if(!original)throw Error('Missing original sword socket');
   const i=doc.nodes.push({name:original.name,translation:original.translation,rotation:original.rotation,scale:original.scale})-1;
   (doc.nodes[nodes.get('hand_r')].children??=[]).push(i);
 }

 if(nodes.size!==65||joints.some(n=>!nodes.has(n.name)))throw Error('Different rig');
 let len=bin.length;const chunks=[bin];
 function accessor(values,type){const v=Buffer.alloc(values.length*4);values.forEach((x,i)=>v.writeFloatLE(x,i*4));const off=align(len);if(off>len)chunks.push(Buffer.alloc(off-len));chunks.push(v);len=off+v.length;
 const view=doc.bufferViews.push({buffer:0,byteOffset:off,byteLength:v.length})-1;
 const n={SCALAR:1,VEC3:3,VEC4:4}[type];return doc.accessors.push({bufferView:view,componentType:5126,count:values.length/n,type,...(type==='SCALAR'?{min:[values[0]],max:[values.at(-1)]}:{})})-1;}
 doc.animations=tracksets.map(({name,times,curves})=>{
   const input=accessor(times,'SCALAR'),samplers=[],channels=[];
   for(const c of curves){const output=accessor(c.values,c.path==='rotation'?'VEC4':'VEC3');channels.push({sampler:samplers.length,target:{node:nodes.get(c.joint),path:c.path}});samplers.push({input,output,interpolation:'LINEAR'});}
   return {name,samplers,channels};
 });
 const binary=Buffer.concat(chunks);doc.buffers[0].byteLength=binary.length;
 const raw=Buffer.from(JSON.stringify(doc)),jn=align(raw.length),bn=align(binary.length),header=Buffer.alloc(20),bh=Buffer.alloc(8);
 header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+jn+bn,8);header.writeUInt32LE(jn,12);header.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bn,0);bh.writeUInt32LE(0x004e4942,4);
 const glb=Buffer.concat([header,raw,Buffer.alloc(jn-raw.length,0x20),bh,binary,Buffer.alloc(bn-binary.length)]);
 writeFileSync(resolve(out,file),glb);return {file,sha256:hash(glb),bytes:glb.length};
}
mkdirSync(out,{recursive:true});const a=render(eyeRepresentation(body),'legacy-player-world-arms.glb'),b=render(body,'legacy-player-body.glb');
const manifest={sourceCommit:sha,sourceTree:'93ac049d7f614efd02f914067018a72319b0cbe2',armsSHA256:a.sha256,...b,arms:a,bones:65,clipsCopied:mapping.map(x=>x[0]),channels:1430,compositionWeight:blend,worldMaster:mapping.map(([name,source,duration],i)=>({name,source,duration,flatSupportRange:tracksets[i].support})),eyeSocket:{name:'PilgrimEyeSocket',translation:eyeLocal,originalEyeCenter:eyeCenter.toArray()},eyeRepresentation:'original eyeDrawRange.body, full garment rings, head/face hidden',geometry:{arms:'a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb',body:'34be7f2395eb42fdd8e9866f6e532f82aa9d8a64d93d6463fcd973e26f303af0'}};
writeFileSync(resolve(out,'legacy-player-body-manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(manifest);
