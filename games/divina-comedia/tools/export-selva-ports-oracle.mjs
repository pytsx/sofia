// Generate test-only reference from the actual original game. No legacy
// runtime imports in Sofia production. Run in this repo with an exact clean
// Travessia source checkout + installed dependencies.
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
const reference=resolve(process.argv[2]??'');
const source={commit:'f23870a9f83d2107ed4bb6ed3014bb8753ae3375',tree:'93ac049d7f614efd02f914067018a72319b0cbe2'};
const git=(...args)=>execFileSync('git',['-C',reference,...args],{encoding:'utf8'}).trim();
if(git('rev-parse','HEAD^{tree}')!==source.tree||git('status','--porcelain','--untracked-files=no'))throw Error('Expected exact clean Travessia source tree');
const {layout,blocked,random}=await import(pathToFileURL(join(reference,'games/divina-comedia/src/mundo.js')));
const seed=Number(process.argv[3]??234890);
if(![234890,234891].includes(seed))throw Error('Supported Selva seeds: 234890, 234891');
const world=layout(0,seed),f=world.field;
const r=random(0x985a),depth=[],sight=[];
function sample(x,z){
 const point={x,z},inside=Math.abs(x)<=56-.38&&Math.abs(z)<=56-.38;
 const occupy=inside&&!blocked(world.obstacles,point,point,.38);
 depth.push([x,z,f.bank(x,z),f.depth(x,z),occupy,occupy&&!f.bridge(x,z)&&f.depth(x,z)<=.08]);
}
for(let i=0;i<2048;i++){
 const x=r()*112-56,z=r()*112-56;sample(x,z);
 const b={x:x+(r()-.5)*22,z:z+(r()-.5)*22};sight.push([x,z,b.x,b.z,!blocked(world.obstacles,{x,z},b)]);
}
// Known original dry valley below the extended river-plane and exact
// tangential disc intersection missed by the previous sampled sight port.
sample(-45.50467725470662,49.53222241997719);
{
 const a={x:-10.279869455844164,z:-49.26637604832649},b={x:-16.595485610421747,z:-43.052578897215426};
 sight.push([a.x,a.z,b.x,b.z,!blocked(world.obstacles,a,b)]);
}
for(const p of [{x:0,z:43},{x:0,z:-43},world.star,...world.items])sample(p.x,p.z);
for(const x of [-40,-5,-2.05,0,2.05,5,40])for(const z of [f.river(x)-f.radius(x)-2.01,f.river(x)-f.radius(x)-1.99,f.river(x),f.river(x)+f.radius(x)+1.99,f.river(x)+f.radius(x)+2.01])sample(x,z);
for(const o of world.obstacles.slice(0,16))sight.push([o.x,o.z,o.x,o.z,!blocked(world.obstacles,o,o)]);
const data={source,seed,depth,sight};
await writeFile(new URL(seed===234890?'../test/fixtures/legacy-selva-ports-oracle.json':`../test/fixtures/legacy-selva-ports-oracle-${seed}.json`,import.meta.url),JSON.stringify(data)+'\n');
console.log({depth:depth.length,sight:sight.length});
