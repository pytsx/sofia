/** Offline conversion only. Requires exact authorized Travessia checkout with pinned Three 0.186.0 and Python Pillow. No legacy code shipped in Sofia runtime. */
import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const SHA='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const [repoArg,armsArg,outArg]=process.argv.slice(2);if(!repoArg||!armsArg||!outArg)throw Error('Usage: node prepare-legacy-player-body.mjs <authorized Travessia checkout> <verified arms GLB> <output-dir>');
const repo=resolve(repoArg),out=resolve(outArg);mkdirSync(out,{recursive:true});
const source=(file)=>execFileSync('git',['-C',repo,'show',`${SHA}:${file}`],{maxBuffer:20*1024*1024});
const read=(file)=>source(`games/divina-comedia/src/${file}`).toString();
const req=createRequire(resolve(repo,'engine/package.json'));const threeEntry=req.resolve('three');const threeRoot=resolve(dirname(threeEntry),'..');
if(JSON.parse(readFileSync(resolve(threeRoot,'package.json'),'utf8')).version!=='0.186.0')throw Error('Exact Three 0.186.0 required');
const T=await import(pathToFileURL(resolve(threeRoot,'build/three.module.js')));const {GLTFExporter}=await import(pathToFileURL(resolve(threeRoot,'examples/jsm/exporters/GLTFExporter.js')));
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}};
const PI=Math.PI,Y=new T.Vector3(0,1,0);function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
const exact=(start,end,input)=>{const a=input.indexOf(start),b=input.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Pinned source boundary missing');return input.slice(a,b);};
const arte=read('arte.js'),characters=read('personagens.js'),costume=read('corpo.js');
const human=source('engine/src/humans.js').toString();
const {mergeGeometries}=await import(pathToFileURL(resolve(threeRoot,'examples/jsm/utils/BufferGeometryUtils.js')));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const upperSource=source('engine/src/upper-body.js').toString();
const palmOffset=new Function('T',exact('export function palmOffset','\nexport function upperBody',upperSource).replace('export function','function')+'\nreturn palmOffset;')(T);
const eyeDrawRange=new Function(exact('export function eyeDrawRange','// Flight is driven',human).replace('export function','function')+'\nreturn eyeDrawRange;')();
const metalwork=read('ourivesaria.js');
const vambrace=new Function('T','group','PI',exact('const bronze =','// The central rose',metalwork)+metalwork.slice(metalwork.indexOf('export function vambrace')).replace('export function vambrace','function vambrace')+'\nreturn vambrace;')(T,group,PI);
const {humanRig,bodyMesh,skin,humanHead,bindHumanMesh}=new Function('T','group','palmOffset',
  exact('export function skin(', '// Colour the native suit',human).replaceAll('export function','function')+
  exact('export function humanFeatures(', '\nexport { Gait',human).replaceAll('export function','function')+
  '\nreturn {humanRig,bodyMesh,skin,humanHead,bindHumanMesh};'
)(T,group,palmOffset);
const outfit=new Function('T','group','PI','clamp','mergeGeometries','humanRig','humanHead','bodyMesh','skin','bindHumanMesh','motion','eyeDrawRange','vambrace',
  costume.slice(costume.indexOf('export function outfit(')).replace('export function outfit','function outfit')+'\nreturn outfit;'
)(T,group,PI,clamp,mergeGeometries,humanRig,humanHead,bodyMesh,skin,bindHumanMesh,
  ()=>()=>{},eyeDrawRange,vambrace);
const humanoid=new Function('T','group','PI','outfit','gilded','iron','leather','pilgrimSword','sword',
  exact('function face(', '\nexport function model(',characters)+'\nreturn humanoid;'
)(T,group,PI,outfit,'@#e3aa53','@#566275','#38251f',
  // Keep the actual authored socket, but the native host attaches the exact
  // existing sword GLB separately for both views. No duplicate weapon mesh.
  (_art,parent)=>group(parent),()=>{throw Error('Not enemy');});
const primitiveCode=exact('    this.g = {','\n    this.mats',arte);
const {mesh,beam,panel}=new Function('T','Y',`return class {${exact('  mesh(p,','\n  glow(p,',arte)}${exact('  panel(p,','\n  dynamic(',arte)}}`)(T,Y).prototype;
class OfflineArt {
 constructor(){new Function('T',primitiveCode).call(this,T);this.mats=new Map();this.glows=[];}
 // Phong→PBR approximation: original named palette, exact scale factors, material texture choices; emissive preserved as unlit.
 mat(id){if(typeof id==='object')return id;if(this.mats.has(id))return this.mats.get(id);const glow=id[0]==='!',metal=id[0]==='@';let m;
  if(glow)m=new T.MeshBasicMaterial({color:id.slice(1)});
  else if(metal)m=new T.MeshStandardMaterial({color:id.slice(1),roughness:.36,metalness:.54});
  else m=new T.MeshStandardMaterial({color:id,roughness:.86,metalness:0});
  m.name=id;if(!glow){let map,scale;if(metal){map=['@#e3aa53','@#ba8951','@#8c603f'].includes(id)?'brass':'steel';scale=map==='brass'?1.21:1.09;}else if(['#38251f','#181b25','#61221c','#392321'].includes(id)){map='leather';scale=3.4;}else if(['#a12227','#243e56','#f0debe','#482c26','#741929','#f0e7d4','#371825'].includes(id)){map='cloth';scale=2.38;}else{map='stone';scale=2.55;}m.userData.atlasMap=map;m.color.multiplyScalar(scale);}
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

const sourceMan=JSON.parse(gunzipSync(source('engine/assets/humano-m.gz')));
const art=new OfflineArt(),scene=new T.Scene(),root=group(scene),body=group(root);
root.name='Original Pilgrim Full Body';body.name='PilgrimBody';
art.tex={actors:{man:sourceMan,woman:sourceMan,clips:{}},armor:[null],light:null};
const animate=humanoid(art,body,{kind:'player',face:2,hp:100,moving:0,still:false},{i:0});
animate(0,0,0,0,false,false);
for(const node of root.children.slice())if(node!==body)root.remove(node); // source ground-shadow planes removed
const rig=body.getObjectByName('Humano');
const sword=rig.getObjectByName('Espada do peregrino');if(!sword)throw Error('Original weapon mount missing');
const hand=rig.getObjectByName('hand_r');
scene.updateMatrixWorld(true);
// Flatten source palm socket + blade placement into the exact native grip.
const local=hand.matrixWorld.clone().invert().multiply(sword.matrixWorld);
sword.parent.remove(sword);hand.add(sword);local.decompose(sword.position,sword.quaternion,sword.scale);
sword.name='PilgrimSwordSocket';const xyz=sword.position.toArray(),q=sword.quaternion.toArray(),scale=sword.scale.toArray();
if(Math.max(...xyz.map((v,i)=>Math.abs(v-[-.048,.094,.123][i])))>1e-7||scale.some(v=>Math.abs(v-.88)>1e-7))throw Error('Original weapon grip changed');
scene.updateMatrixWorld(true);
// Merge original rigid accessories only by nearest bone/material/attribute
// arrangement. Keep every source skinned garment and morphology.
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
 const merged=mergeGeometries(geometries);if(!merged)throw Error('Rigid accessory merge failed');
 for(const o of parts)o.removeFromParent();
 bone.add(new T.Mesh(merged,material));
 for(const g of geometries)g.dispose();
}
let i=0,meshCount=0,triangles=0,skinned=0,bodyMapAssigned=false;
root.traverse(o=>{
 if(o!==root&&o!==body&&!o.isBone&&o!==sword&&o.name!=='Chama')o.name='PilgrimBodyPart_'+String(i++).padStart(3,'0');
 if(o.isMesh){
  meshCount++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
  if(o.isSkinnedMesh)skinned++;
  if(o.material?.isMeshPhongMaterial){
   const prev=o.material,m=new T.MeshStandardMaterial({color:prev.color,vertexColors:prev.vertexColors,side:prev.side,roughness:.86,metalness:0});
   m.name='Original Pilgrim Skin';if(o.geometry.attributes.color&&!bodyMapAssigned){m.userData.atlasMap='cloth';bodyMapAssigned=true;}
   o.material=m;
  }
  if(o.material?.color){const c=o.material.color;c.setRGB(Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b));}
 }
});
scene.updateMatrixWorld(true);
const raw=Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true,trs:true}));
const decorated=encodeDocument(raw,textures);
// Copy approved first-person curve bytes exactly; no second animation bake,
// no re-targeting; assert identical skeletal bind transforms/parent names.
function parse(buffer){
 if(buffer.readUInt32LE(0)!==0x46546c67||buffer.readUInt32LE(4)!==2||buffer.readUInt32LE(8)!==buffer.length)throw Error('Invalid GLB');
 const n=buffer.readUInt32LE(12),doc=JSON.parse(buffer.subarray(20,20+n));
 const bin=buffer.subarray(28+n);if(doc.buffers.length!==1||doc.buffers[0].uri)throw Error('Expected embedded GLB');
 return {doc,bin};
}
const armsBytes=readFileSync(resolve(armsArg)),armsSHA=createHash('sha256').update(armsBytes).digest('hex');
const approvedSHA='a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb';
if(armsSHA!==approvedSHA)throw Error('Expected final corrected first-person GLB '+approvedSHA);
const {doc:fp,bin:fpBin}=parse(armsBytes),{doc,bin}=parse(decorated);
const fpBones=new Map(fp.skins[0].joints.map(i=>[fp.nodes[i].name,i]));
const worldBones=new Map(doc.skins[0].joints.map(i=>[doc.nodes[i].name,i]));
if(fpBones.size!==65||worldBones.size!==65||[...fpBones.keys()].some(n=>!worldBones.has(n)))throw Error('First and third-person rigs differ');
const parentMap=d=>new Map(d.nodes.flatMap((n,i)=>(n.children??[]).map(c=>[c,i])));
const fpParents=parentMap(fp),worldParents=parentMap(doc),component=(node,key,defaultValue)=>node[key]??defaultValue;
for(const [name,fpIndex] of fpBones){
 const wIndex=worldBones.get(name),p=fp.nodes[fpIndex],w=doc.nodes[wIndex];
 for(const [key,defaultValue] of [['translation',[0,0,0]],['rotation',[0,0,0,1]],['scale',[1,1,1]]])
  if(component(p,key,defaultValue).some((v,i)=>Math.abs(v-component(w,key,defaultValue)[i])>1e-7))throw Error('Different bind pose '+name+' '+key);
 const fpParent=fp.nodes[fpParents.get(fpIndex)]?.name,worldParent=doc.nodes[worldParents.get(wIndex)]?.name;
 if(name!=='root'&&fpParent!==worldParent)throw Error('Different bone parent '+name);
}
const chunks=[bin],copiedViews=new Map(),copiedAccessors=new Map();let length=bin.length;
const copyAccessor=index=>{
 if(copiedAccessors.has(index))return copiedAccessors.get(index);
 const old=fp.accessors[index];if(old.sparse||old.componentType!==5126)throw Error('Unsupported animation accessor');
 let view=copiedViews.get(old.bufferView);
 if(view===undefined){
  const src=fp.bufferViews[old.bufferView];if(src.buffer!==0)throw Error('External curve buffer');
  const offset=align(length);if(offset>length)chunks.push(Buffer.alloc(offset-length));
  chunks.push(fpBin.subarray(src.byteOffset??0,(src.byteOffset??0)+src.byteLength));length=offset+src.byteLength;
  view=doc.bufferViews.push({...src,byteOffset:offset})-1;copiedViews.set(old.bufferView,view);
 }
 const acc=doc.accessors.push({...old,bufferView:view})-1;copiedAccessors.set(index,acc);return acc;
};
const expected=['Idle','Walk','Run','SwordIdle','SwordSlash','SwordBlock','Guard','CastReach','CastSweep'];
if(fp.animations.map(a=>a.name).join()!==expected.join())throw Error('Unexpected approved clip set');
doc.animations=fp.animations.map(a=>{
 const channels=a.channels.map(c=>{
  const name=fp.nodes[c.target.node].name,target=worldBones.get(name);
  if(target===undefined)throw Error('Nonbone animation target '+name);
  return {...c,target:{...c.target,node:target}};
 });
 if(channels.length!==130)throw Error('Incomplete original curve set');
 return {...a,channels,samplers:a.samplers.map(s=>({...s,input:copyAccessor(s.input),output:copyAccessor(s.output)}))};
});
const binary=Buffer.concat(chunks);doc.buffers[0].byteLength=binary.length;
const json=Buffer.from(JSON.stringify(doc)),jp=align(json.length),bp=align(binary.length),header=Buffer.alloc(20);
header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+jp+bp,8);header.writeUInt32LE(jp,12);header.writeUInt32LE(0x4e4f534a,16);
const bh=Buffer.alloc(8);bh.writeUInt32LE(bp,0);bh.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([header,json,Buffer.alloc(jp-json.length,0x20),bh,binary,Buffer.alloc(bp-binary.length)]);
writeFileSync(resolve(out,'legacy-player-body.glb'),glb);
const bounds=new T.Box3().setFromObject(root);
const report={sourceCommit:SHA,sourceTree:'93ac049d7f614efd02f914067018a72319b0cbe2',armsSHA256:armsSHA,file:'legacy-player-body.glb',sha256:createHash('sha256').update(glb).digest('hex'),bytes:glb.length,bones:65,meshes:meshCount,skinned,triangles,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},swordSocket:{name:sword.name,translation:xyz,rotation:q,scale},forward:'+Z',clipsCopied:expected,channels:doc.animations.reduce((n,a)=>n+a.channels.length,0)};
writeFileSync(resolve(out,'legacy-player-body-manifest.json'),JSON.stringify(report,null,2)+'\n');console.log(report);
