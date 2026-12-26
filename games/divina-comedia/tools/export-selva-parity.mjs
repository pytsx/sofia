// Data-only export from the user's exact Travessia source tree. No renderer
// or physics engine enters Sofia. See assets/parity/SOURCES.md for provenance.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const reference=resolve(process.argv[2]??'');
const tree='93ac049d7f614efd02f914067018a72319b0cbe2';
const commit='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const git=(...args)=>execFileSync('git',['-C',reference,...args],{encoding:'utf8'}).trim();
if(git('rev-parse','HEAD^{tree}')!==tree||git('status','--porcelain','--untracked-files=no'))throw Error('Expected exact clean Travessia source tree '+tree);
const source=join(reference,'games/divina-comedia');
const {layout,start,exit,random,regions}=await import(pathToFileURL(join(source,'src/mundo.js')));
const {extent,limit,resolution}=await import(pathToFileURL(join(source,'src/relevo.js')));
const seed=Number(process.argv[3]??234890);
if(![234890,234891].includes(seed))throw Error('Supported Selva seeds: 234890, 234891');
const game=layout(0,seed),f=game.field,crossing=f.crossing;
const defaultSeed=seed===234890;
const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=(array,Type=Float32Array)=>Buffer.from(new Type(array).buffer).toString('base64');
const dir=fileURLToPath(new URL('../assets/parity/',import.meta.url));
await mkdir(dir,{recursive:true});
const write=async(name,bytes)=>{await writeFile(join(dir,name),bytes);return {file:name,size:Buffer.byteLength(bytes),sha256:sha(bytes)};};
const files=[], sourceHashes={};
const load=async(file)=>{const bytes=await readFile(join(source,'assets',file));sourceHashes[file]=sha(bytes);return bytes;};
if(defaultSeed){
for(const name of ['forest_ground_04.webp','rocky_terrain_02.webp','mossy_rock.webp'])files.push(await write(name,await load(name)));
const flora=JSON.parse(gunzipSync(await load('flora.gz'))),geo={};
for(const [kind,{lods,tex}] of Object.entries(flora)){
 files.push(await write('flora-'+kind+'.webp',Buffer.from(tex,'base64')));
 geo[kind]=lods.map(([data,indices])=>({data:pack(data),indices:pack(indices,Uint32Array)}));
}
files.push(await write('flora-geometry.json',JSON.stringify(geo)+'\n'));
}
// Renderer-independent recreation of legacy flora positions: exact seeds,
// draws, selection, scales and terrain queries from src/flora.js lines 64–151.
const floraSets={wood:[],leaf:[],stone:[],grass:[],bush:[]};
const plant=(kind,x,y,z,sx,sy,sz,angle)=>floraSets[kind].push(x,y,z,sx,sy,sz,angle);
const rand=random(seed^927489);
for(const {x,y,z,r,h,kind,spin} of game.scenery){
 if(kind==='rock')plant('stone',x,y-.27*h,z,10*r,8*h,6.7*r,spin);
 if(kind==='tree'){
   const w=((.54+r*.56)*h)/4.5;
   plant('wood',x,y-.28,z,w,h/4.5,w,spin);
   if(rand()<.76)plant('leaf',x,y-.28,z,w,h/4.5,w,spin);
 }
}
const gravel=random(seed^24831);
for(let j=0;j<125;j++){
 const cx=gravel()*112-56,side=gravel()<.5?-1:1;
 if(Math.abs(cx)<4)continue;
 for(let k=0;k<6;k++){
  const x=cx+(gravel()-.5)*3,z=f.river(x)+side*(f.radius(x)+gravel()*1.95-.85);
  const r=.056+.38*gravel()**3;
  plant('stone',x,f.bed(x,z)-.13*r,z,10*r,4*r,7*r,gravel()*6.28);
 }
}
for(let k=0;k<24000;k++){
 const x=rand()*114-57,z=rand()*114-57,bank=f.bank(x,z);
 if(bank<.26||Math.abs(x-f.path(z))<1.85||(Math.abs(x)<5&&Math.abs(z-f.crossing)<10))continue;
 const y=f.bed(x,z);
 if(k<580&&Math.abs(x)>4&&Math.abs(z)<54){
  const s=.49+rand()*.76;plant('bush',x,y-.14*s,z,s,s,s,rand()*6.28);
 }else if(Math.sin(x*.9+z*.42)+Math.cos(z*1.64)>-.54||bank<2){
  const s=4.4+rand()*4;plant('grass',x,y-.045,z,s,s,s,rand()*6.28);
  if(bank<2.4||rand()<.29)for(let j=0;j<3;j++){
   const u=x+rand()*.64-.32,v=z+rand()*.64-.32;
   plant('grass',u,f.bed(u,v)-.04,v,s,s*.84,s,rand()*6.28);
  }
 }
}
// Native renderer will use exactly the original triangular terrain vertices
// and a sampled terrain mask. (The original shader code is intentionally not copied.)
const mask=[],water=[];
for(let j=0;j<=resolution;j++)for(let i=0;i<=resolution;i++){
 const x=-extent+2*extent*i/resolution,z=-extent+2*extent*j/resolution;
 mask.push(f.bank(x,z),Math.abs(x-f.path(z)));
}
for(let j=0;j<=48;j++)for(let i=0;i<=396;i++){
 const x=(i/396-.5)*138,z=f.river(x)-(.5-j/48)*(f.radius(x)+1.9)*2;
 water.push(x,f.surface(x),z,Math.max(0,f.surface(x)-f.bed(x,z)));
}
const point=p=>({...p,y:f.height(p.x,p.z)});
const oracleRand=random(seed^0x11bc);
const heightOracle=Array.from({length:512},()=>{const x=oracleRand()*112-56,z=oracleRand()*112-56;return [x,z,f.height(x,z)];});
for(const x of [-5,-4.84,-3.77,-2.4,-2.05,0,2.05,2.4,3.77,4.84,5])for(const z of [crossing-8.001,crossing-8,crossing-7.999,crossing,crossing+7.999,crossing+8,crossing+8.001])heightOracle.push([x,z,f.height(x,z)]);
const original={
 schema:1,source:{repo:'https://github.com/pytsx/Travessia',commit,tree},seed,region:regions[0],
 extent,resolution,limit,crossing:f.crossing,start:point({x:0,z:start}),exit:point(exit),
 terrain:pack(f.heights),mask:pack(mask),water:pack(water),heightOracle,
 obstacles:game.obstacles.map(o=>({...o})),scenery:game.scenery,
 items:game.items.map(point),star:point(game.star),spawns:game.spawns,
 flora:Object.fromEntries(Object.entries(floraSets).map(([k,a])=>[k,pack(a)])),
 floraCounts:Object.fromEntries(Object.entries(floraSets).map(([k,a])=>[k,a.length/7]))
};
if(!defaultSeed)original.pathOracle=Array.from({length:225},(_,i)=>{const z=i*.5-56;return [z,f.path(z)];});
files.push(await write(defaultSeed?'selva-layout.json':`selva-layout-${seed}.json`,JSON.stringify(original)+'\n'));
await write(defaultSeed?'manifest.json':`manifest-${seed}.json`,JSON.stringify({source:original.source,seed,sourceHashes,files},null,2)+'\n');
console.log({seed,terrainVertices:f.heights.length,scenery:game.scenery.length,obstacles:game.obstacles.length,crossing:f.crossing,floraCounts:original.floraCounts,files});
