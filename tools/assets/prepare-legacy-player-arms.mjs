/** Offline conversion only. Requires exact authorized Travessia checkout with pinned Three 0.186.0 and Python Pillow. No legacy code shipped in Sofia runtime. */
import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const SHA='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const [repoArg,outArg]=process.argv.slice(2);if(!repoArg||!outArg)throw Error('Usage: node prepare-legacy-player-arms.mjs <authorized Travessia checkout> <output-dir>');
const repo=resolve(repoArg),out=resolve(outArg);mkdirSync(out,{recursive:true});
const source=(file)=>execFileSync('git',['-C',repo,'show',`${SHA}:${file}`],{maxBuffer:20*1024*1024});
const read=(file)=>source(`games/divina-comedia/src/${file}`).toString();
const req=createRequire(resolve(repo,'engine/package.json'));const threeEntry=req.resolve('three');const threeRoot=resolve(dirname(threeEntry),'..');
if(JSON.parse(readFileSync(resolve(threeRoot,'package.json'),'utf8')).version!=='0.186.0')throw Error('Exact Three 0.186.0 required');
const T=await import(pathToFileURL(resolve(threeRoot,'build/three.module.js')));const {GLTFExporter}=await import(pathToFileURL(resolve(threeRoot,'examples/jsm/exporters/GLTFExporter.js')));
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}};
const PI=Math.PI,Y=new T.Vector3(0,1,0);function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
const exact=(start,end,input)=>{const a=input.indexOf(start),b=input.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Pinned source boundary missing');return input.slice(a,b);};
const arte=read('arte.js');
const human=source('engine/src/humans.js').toString();
const {mergeGeometries}=await import(pathToFileURL(resolve(threeRoot,'examples/jsm/utils/BufferGeometryUtils.js')));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const upperSource=source('engine/src/upper-body.js').toString();
const gesturesSource=source('engine/src/gestures.js').toString();
const turn=new Function('return '+source('engine/src/physics.js').toString().match(/export const turn = (.*)/)[1])();
const {humanRig,bodyMesh}=new Function('T','group','palmOffset',
  exact('export function skin(', '// Colour the native suit',human).replaceAll('export function','function')+
  '\nreturn {humanRig,bodyMesh};'
)(T,group,()=>{throw Error('Prop attachment is owned by native runtime');});
const playerGestures=new Function('T','turn',gesturesSource.slice(gesturesSource.indexOf('const { clamp')).replace('export function playerGestures','function playerGestures')+'\nreturn playerGestures;')(T,turn);
const upperBody=new Function('T','clamp','turn','limbSolver',
 upperSource.slice(upperSource.indexOf('export function palmOffset')).replaceAll('export function','function')+'\nreturn upperBody;'
)(T,clamp,turn,()=>()=>{throw Error('IK reach not sampled by authored gesture export');});
const eyeDrawRange=new Function(exact('export function eyeDrawRange','// Flight is driven',human).replace('export function','function')+'\nreturn eyeDrawRange;')();
const metalwork=read('ourivesaria.js');
const vambrace=new Function('T','group','PI',exact('const bronze =','// The central rose',metalwork)+metalwork.slice(metalwork.indexOf('export function vambrace')).replace('export function vambrace','function vambrace')+'\nreturn vambrace;')(T,group,PI);
const primitiveCode=exact('    this.g = {','\n    this.mats',arte);
const {mesh,beam,panel}=new Function('T','Y',`return class {${exact('  mesh(p,','\n  glow(p,',arte)}${exact('  panel(p,','\n  dynamic(',arte)}}`)(T,Y).prototype;
class OfflineArt {
 constructor(){new Function('T',primitiveCode).call(this,T);this.mats=new Map();this.glows=[];}
 // Phong→PBR approximation: original named palette, exact scale factors, material texture choices; emissive preserved as unlit.
 mat(id){if(typeof id==='object')return id;if(this.mats.has(id))return this.mats.get(id);const glow=id[0]==='!',metal=id[0]==='@';let m;
  if(glow)m=new T.MeshBasicMaterial({color:id.slice(1)});
  else if(metal)m=new T.MeshStandardMaterial({color:id.slice(1),roughness:.36,metalness:.54});
  else m=new T.MeshStandardMaterial({color:id,roughness:.86,metalness:0});
  m.name=id;if(!glow){let map,scale;if(metal){map=['@#e3aa53','@#ba8951','@#8c603f'].includes(id)?'brass':'steel';scale=map==='brass'?1.21:1.09;}else if(['#38251f','#181b25','#61221c','#392321'].includes(id)){map='leather';scale=3.4;}else if(['#243e56','#f0debe','#482c26','#741929','#f0e7d4','#371825'].includes(id)){map='cloth';scale=2.38;}else{map='stone';scale=2.55;}m.userData.atlasMap=map;m.color.multiplyScalar(scale);}
  this.mats.set(id,m);return m;}
 glow(p,color,x,y,z,size,opacity=.7){const marker=group(p,x,y,z);marker.userData={legacyGlow:{color,size,opacity}};this.glows.push(marker);return marker;}
}
Object.assign(OfflineArt.prototype,{mesh,beam,panel});
const atlasCrop=(file,index,size)=>execFileSync('python',['-c',`from PIL import Image\nimport sys,io\nim=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB'); w,h=im.width/2,im.height/2;i=int(sys.argv[1]);sz=int(sys.argv[2]);im=im.crop((i%2*w+3,i//2*h+3,(i%2+1)*w-3,(i//2+1)*h-3)).resize((sz,sz),Image.Resampling.BILINEAR).transpose(Image.Transpose.FLIP_TOP_BOTTOM);im.save(sys.stdout.buffer,'PNG',compress_level=9)`,String(index),String(size)],{input:source(`games/divina-comedia/assets/${file}`),maxBuffer:20*1024*1024});
const textures={cloth:atlasCrop('trajes.webp',0,512),leather:atlasCrop('trajes.webp',1,512),steel:atlasCrop('trajes.webp',2,512),brass:atlasCrop('trajes.webp',3,512),stone:atlasCrop('pedra.webp',1,640)};
const align=n=>(n+3)&~3;
function encodeDocument(buffer,tex){const jsonLen=buffer.readUInt32LE(12),doc=JSON.parse(buffer.subarray(20,20+jsonLen)),base=20+jsonLen;const binary=Buffer.from(buffer.subarray(base+8));let chunks=[binary],len=binary.length;
 doc.images??=[];doc.textures??=[];doc.samplers??=[];const sampler=doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:33648,wrapT:33648})-1,slots=new Map();
 for(const m of doc.materials??[]){const map=m.extras?.atlasMap;if(!map||!tex[map])continue;if(!slots.has(map)){const img=tex[map],off=align(len);if(off>len)chunks.push(Buffer.alloc(off-len));chunks.push(img);len=off+img.length;const view=doc.bufferViews.push({buffer:0,byteOffset:off,byteLength:img.length})-1;const image=doc.images.push({name:`legacy_${map}`,mimeType:'image/png',bufferView:view})-1;slots.set(map,doc.textures.push({source:image,sampler})-1);}m.pbrMetallicRoughness.baseColorTexture={index:slots.get(map)};}
 const bin=Buffer.concat(chunks);doc.buffers[0].byteLength=bin.length;const raw=Buffer.from(JSON.stringify(doc)),jlen=align(raw.length),blen=align(bin.length),header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+jlen+blen,8);header.writeUInt32LE(jlen,12);header.writeUInt32LE(0x4e4f534a,16);const bh=Buffer.alloc(8);bh.writeUInt32LE(blen,0);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,raw,Buffer.alloc(jlen-raw.length,0x20),bh,bin,Buffer.alloc(blen-bin.length)]);}

// Source exact historical player arm vertices, skin weights, colors and vambrace
// geometry. The first-person draw range is the original game author's
// eyeDrawRange arm slice. No new anatomy/poses; the original gesture
// implementation is sampled offline to native GLTF tracks.
const sourceMan=JSON.parse(gunzipSync(source('engine/assets/humano-m.gz')));
const motions={...JSON.parse(gunzipSync(source('engine/assets/movimentos.gz'))),...JSON.parse(gunzipSync(source('engine/assets/mocap.gz')))};
const art=new OfflineArt(),scene=new T.Scene();
const rig=humanRig(scene,sourceMan),{root,bones,list,skeleton}=rig;
root.name='Original Pilgrim Arms';
const palette=['#a12227','#412a22','#302938','#a12227'].map(c=>new T.Color(c).multiplyScalar(2.45));
const armSkin=bodyMesh(root,skeleton,sourceMan,{omit:(x,y)=>y>.63&&y<1.01,
 color:(x,y)=>palette[y<.43||Math.abs(x)>.59?1:y<.95?2:Math.abs(x)>.23?3:0]});
const eye=eyeDrawRange(armSkin,1.52);
armSkin.geometry.setIndex(Array.from(armSkin.geometry.index.array.slice(0,eye.arms)));
armSkin.material=new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.86,metalness:0});
armSkin.material.name='Original Pilgrim Arm Skin';armSkin.material.userData.atlasMap='cloth';
for(const side of ['l','r'])vambrace(art,bones['lowerarm_'+side],bones['hand_'+side],side);
// Merge only authored rigid pieces with the same nearest joint and material;
// preserve exact local geometry, normals, UVs and attached bone. This avoids
// >100 tiny draw calls for the original metalwork in the overlay.
scene.updateMatrixWorld(true);
const groups=new Map();
root.traverse(o=>{
 if(!o.isMesh||o.isSkinnedMesh)return;
 let bone=o.parent;while(bone&&!bone.isBone)bone=bone.parent;
 if(!bone)throw Error('Unbound original accessory');
 const key=[bone.name,o.material.uuid,Object.keys(o.geometry.attributes).sort().join(','),!!o.geometry.index].join('|');
 if(!groups.has(key))groups.set(key,{bone,material:o.material,parts:[]});
 groups.get(key).parts.push(o);
});
for(const {bone,material,parts} of groups.values()){
 const geometries=parts.map(o=>o.geometry.clone().applyMatrix4(bone.matrixWorld.clone().invert().multiply(o.matrixWorld)));
 const merged=mergeGeometries(geometries);if(!merged)throw Error('Original rigid mesh merge failed');
 for(const o of parts)o.removeFromParent();
 const mesh=new T.Mesh(merged,material);bone.add(mesh);
 for(const geometry of geometries)geometry.dispose();
}
let i=0,meshCount=0,triangles=0;
root.traverse(o=>{
 if(o!==root&&!o.isBone)o.name='PilgrimPart_'+String(i++).padStart(3,'0');
 if(o.isMesh){meshCount++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
  if(o.material?.color){const c=o.material.color;c.setRGB(Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b));}
 }
});
const sourceClips=Object.fromEntries(Object.entries(motions).map(([key,[duration,curves]])=>[key,new T.AnimationClip(key,duration,curves.map(([path,t,v])=>path.endsWith('position')?new T.VectorKeyframeTrack(path,t,v):new T.QuaternionKeyframeTrack(path,t,v)))]));
// Original first-person authored gesture composition, not runtime retargeting.
// Restore original bind before each clip, then sample the original idle
// base and original arm sway/look/gesture/grip at deterministic 30Hz.
const bind=list.map(b=>({p:b.position.clone(),q:b.quaternion.clone()}));
const cam=new T.PerspectiveCamera(62,16/9,.025,5);cam.updateProjectionMatrix();
const animated=[];
for(const [name,duration,armed,guard,charge,attack,cast] of [
 ['Idle',2.5,false,false,0,false,false],['Walk',sourceClips.walk.duration,false,false,0,false,false],['Run',sourceClips.run.duration,false,false,0,false,false],
 ['SwordIdle',2.5,true,false,0,false,false],['SwordSlash',.40,true,false,0,true,false],
 ['SwordBlock',1.2,true,true,0,false,false],['Guard',1,false,false,.8,false,false],
 ['CastReach',.46,false,false,0,false,true],['CastSweep',.33,false,false,0,false,true]]){
 for(let j=0;j<list.length;j++){list[j].position.copy(bind[j].p);list[j].quaternion.copy(bind[j].q);}
 scene.updateMatrixWorld(true);const gesture=playerGestures(bones,sourceClips),upper=upperBody(bones);
 const mixer=new T.AnimationMixer(root);const key=name==='Walk'?'walk':name==='Run'?'run':'idle';
 const base=mixer.clipAction(sourceClips[key]);base.play();base.paused=true;
 // The original source idle clip holds a fist. The old offline mixer cache
 // intermittently left the exact original bind/rest finger pose, which is
 // the predominantly visible open-handed stance Henrique was using. Keep
 // that actual original rest pose steady for stationary digits only, never
 // mix it unpredictably with the captured fist. The exact source gesture
 // and weapon grip still compose afterwards (right sword hand remains
 // closed around the original grip). The two middle thumb joints instead
 // use their curved source idle samples: that was the dominant prior pose
 // for those joints, and keeps the open hand's original thumb silhouette.
 // No new finger poses are invented.
 const idleDigits=['Idle','SwordIdle'].includes(name)?list
   .map((bone,i)=>({bone,rotation:bind[i].q}))
   .filter(({bone})=>/^(index|middle|ring|pinky|thumb)_0[123]_([lr])$/.test(bone.name)):[];
 if(idleDigits.length&&idleDigits.length!==30)throw Error('Pinned stationary finger joints missing');
 for(const digit of idleDigits)if(/^thumb_02_[lr]$/.test(digit.bone.name)){
  const track=sourceClips.idle.tracks.find(t=>t.name===digit.bone.name+'.quaternion');
  if(!track)throw Error('Pinned curved thumb sample missing');
  digit.rotation=new T.Quaternion().fromArray(track.createInterpolant().evaluate(0)).normalize();
 }
 const frames=Math.ceil(duration*30);const times=Array.from({length:frames+1},(_,i)=>i*duration/frames);
 const q=list.map(()=>[]),p=list.map(()=>[]);
 const gait={move:Number(key!=='idle'),run:Number(key==='run'),phase:0,bank:0};
 for(const t of times){
  for(let j=0;j<list.length;j++){list[j].position.copy(bind[j].p);list[j].quaternion.copy(bind[j].q);}
  gait.phase=t/duration;base.time=t%sourceClips[key].duration;mixer.update(0);
  for(const {bone,rotation} of idleDigits)bone.quaternion.copy(rotation);
  // Original runtime samples idle, applies source upper-body look/sway,
  // then playerGestures, then sword grip. Camera pitch zero and neutral
  // gait are explicit offline presentation samples; not full old runtime.
  upper.look(1/30,0,0,1);upper.sway(t,gait,1);
  gesture(1/30,gait,{camera:cam,armed,magic:!armed,charge:name==='Guard'?Math.max(.001,t/duration):charge,guard,
    attackPhase:attack?t/duration:0,castPhase:cast?t/duration:0,pitch:0,yaw:0});
  if(armed)upper.grip('r',1,.026);
  for(let j=0;j<list.length;j++){q[j].push(...list[j].quaternion.toArray());p[j].push(...list[j].position.toArray());}
 }
 mixer.stopAllAction();mixer.uncacheRoot(root);
 const tracks=list.flatMap((b,j)=>[new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,q[j]),new T.VectorKeyframeTrack(b.name+'.position',times,p[j])]);
 animated.push(new T.AnimationClip(name,duration,tracks));
}
for(let j=0;j<list.length;j++){list[j].position.copy(bind[j].p);list[j].quaternion.copy(bind[j].q);}
scene.updateMatrixWorld(true);
const raw=Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true,trs:true,animations:animated}));
const glb=encodeDocument(raw,textures);const file='legacy-player-arms.glb';writeFileSync(resolve(out,file),glb);
const report={sourceCommit:SHA,file,sha256:createHash('sha256').update(glb).digest('hex'),bytes:glb.length,bones:list.length,meshes:meshCount,triangles,armTriangles:eye.arms/3,forward:'+Z',animations:animated.map(c=>({name:c.name,duration:c.duration,tracks:c.tracks.length}))};
writeFileSync(resolve(out,'legacy-player-arms-manifest.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
