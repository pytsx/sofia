/** Offline conversion only. Requires exact authorized Travessia checkout with pinned Three 0.186.0 and Python Pillow. No legacy code shipped in Sofia runtime. */
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const SHA='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const [repoArg,outArg]=process.argv.slice(2);if(!repoArg||!outArg)throw Error('Usage: node prepare-legacy-selva-entities.mjs <authorized Travessia checkout> <output-dir>');
const repo=resolve(repoArg),out=resolve(outArg);mkdirSync(out,{recursive:true});
const source=(file)=>execFileSync('git',['-C',repo,'show',`${SHA}:${file}`],{maxBuffer:20*1024*1024});
const read=(file)=>source(`games/divina-comedia/src/${file}`).toString();
const req=createRequire(resolve(repo,'engine/package.json'));const threeEntry=req.resolve('three');const threeRoot=resolve(dirname(threeEntry),'..');
if(JSON.parse(readFileSync(resolve(threeRoot,'package.json'),'utf8')).version!=='0.186.0')throw Error('Exact Three 0.186.0 required');
const T=await import(pathToFileURL(resolve(threeRoot,'build/three.module.js')));const {GLTFExporter}=await import(pathToFileURL(resolve(threeRoot,'examples/jsm/exporters/GLTFExporter.js')));
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}};
const PI=Math.PI,Y=new T.Vector3(0,1,0);function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
const exact=(start,end,input)=>{const a=input.indexOf(start),b=input.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Pinned source boundary missing');return input.slice(a,b);};
const arte=read('arte.js'),characters=read('personagens.js'),effigies=read('efigies.js'),metalwork=read('ourivesaria.js');
// Import only the pinned authored geometry construction and exact transforms from local source. No game simulation or renderer instantiated.
const beast=new Function('T','group','PI','ink',exact('function beast(', '\nfunction face(',characters)+'\nreturn beast;')(T,group,PI,'#181b25');
const effigy=new Function('T','group','PI',exact('const gold =','\n// Joint transforms',effigies)+effigies.slice(effigies.indexOf('export function effigy')).replace('export function effigy','function effigy')+'\nreturn effigy;')(T,group,PI);
const sword=new Function('T','group','PI',exact('const bronze =','\n// The central rose',metalwork)+exact('export function pilgrimSword','\nexport function vambrace',metalwork).replace('export function pilgrimSword','function pilgrimSword')+'\nreturn pilgrimSword;')(T,group,PI);
// Original Virgil staff construction: detach only the back attachment transform, preserving every local authored mesh.
const staffSource=exact("    mesh(staff, 'rod'",'\n  }',characters);
const staff=new Function('a','staff','leather','gilded',`const mesh=a.mesh.bind(a);${staffSource}`);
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
function construct(kind){const art=new OfflineArt(),scene=new T.Scene(),root=group(scene),body=group(root);root.name=kind;body.scale.setScalar(kind==='Fome da Loba'?2.03:kind==='leão'?1.24:1);let animate=null,m={kind,hp:100,wind:0,fall:1,duel:{cast:false,run:false}};
 if(kind==='Espada do peregrino')sword(art,body);else if(kind==='Cajado de Virgílio')staff(art,body,'#38251f','@#e3aa53');else animate=(kind==='Fome da Loba'?effigy:beast)(art,body,m);
 let i=0;root.traverse(o=>{if(o!==root)o.name=`part_${String(i++).padStart(3,'0')}`;if(o.material?.color){const c=o.material.color;c.setRGB(Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b));}});
 scene.updateMatrixWorld(true);return {art,scene,root,animate,m};}
function clip(kind,name,duration){const x=construct(kind);const times=Array.from({length:Math.ceil(duration*30)+1},(_,i)=>Math.min(duration,i/30));const joints=[];x.root.traverse(o=>joints.push({o,pos:[],rot:[]}));for(const t of times){let swing=0,step=0;if(name==='Walk')step=Math.sin(t*8)*.55;if(name==='Attack'){swing=Math.sin(PI*t/duration);x.m.duel.cast=t<duration*.45;x.m.duel.run=false;}
  x.animate(t,swing,step);for(const j of joints){j.pos.push(...j.o.position.toArray());j.rot.push(...j.o.quaternion.toArray());}}
 const tracks=[];for(const j of joints)for(const [property,values,size,Track] of [['position',j.pos,3,T.VectorKeyframeTrack],['quaternion',j.rot,4,T.QuaternionKeyframeTrack]]){
 if(values.some((v,i)=>Math.abs(v-values[i%size])>1e-7))tracks.push(new Track(`${j.o.name}.${property}`,times,values));}
 return new T.AnimationClip(name,duration,tracks);}
const align=n=>(n+3)&~3;
function encodeDocument(buffer,tex){const jsonLen=buffer.readUInt32LE(12),doc=JSON.parse(buffer.subarray(20,20+jsonLen)),base=20+jsonLen;const binary=Buffer.from(buffer.subarray(base+8));let chunks=[binary],len=binary.length;
 doc.images??=[];doc.textures??=[];doc.samplers??=[];const sampler=doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:33648,wrapT:33648})-1,slots=new Map();
 for(const m of doc.materials??[]){const map=m.extras?.atlasMap;if(!map||!tex[map])continue;if(!slots.has(map)){const img=tex[map],off=align(len);if(off>len)chunks.push(Buffer.alloc(off-len));chunks.push(img);len=off+img.length;const view=doc.bufferViews.push({buffer:0,byteOffset:off,byteLength:img.length})-1;const image=doc.images.push({name:`legacy_${map}`,mimeType:'image/png',bufferView:view})-1;slots.set(map,doc.textures.push({source:image,sampler})-1);}m.pbrMetallicRoughness.baseColorTexture={index:slots.get(map)};}
 const bin=Buffer.concat(chunks);doc.buffers[0].byteLength=bin.length;const raw=Buffer.from(JSON.stringify(doc)),jlen=align(raw.length),blen=align(bin.length),header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+jlen+blen,8);header.writeUInt32LE(jlen,12);header.writeUInt32LE(0x4e4f534a,16);const bh=Buffer.alloc(8);bh.writeUInt32LE(blen,0);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,raw,Buffer.alloc(jlen-raw.length,0x20),bh,bin,Buffer.alloc(blen-bin.length)]);}
const report=[];
for(const [kind,file] of [['Espada do peregrino','pilgrim-sword.glb'],['Cajado de Virgílio','virgil-staff.glb'],['onça','onca.glb'],['leão','leao.glb'],['loba','loba.glb'],['Fome da Loba','fome-da-loba.glb']]){
 const x=construct(kind),clips=x.animate?[clip(kind,'Idle',2*PI),clip(kind,'Walk',2*PI),clip(kind,'Attack',.48)]:[];const meshes=[];x.root.traverse(o=>{if(o.isMesh)meshes.push(o);});const bounds=new T.Box3().setFromObject(x.root);const raw=Buffer.from(await new GLTFExporter().parseAsync(x.scene,{binary:true,trs:true,animations:clips}));const glb=encodeDocument(raw,textures);writeFileSync(resolve(out,file),glb);report.push({kind,file,sha256:createHash('sha256').update(glb).digest('hex'),bytes:glb.length,meshes:meshes.length,triangles:meshes.reduce((n,o)=>n+(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0),bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},animations:clips.map(c=>({name:c.name,duration:c.duration,tracks:c.tracks.length})),glowMarkers:x.art.glows.length});console.log(JSON.stringify(report.at(-1)));}
writeFileSync(resolve(out,'manifest.json'),JSON.stringify({schemaVersion:1,sourceCommit:SHA,units:'metres',forward:'+Z',entities:report},null,2)+'\n');
