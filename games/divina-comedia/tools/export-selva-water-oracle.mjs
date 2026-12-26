// Test-only exact original water law. No old runtime dependency in Sofia.
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
const root=resolve(process.argv[2]??'');
const source={commit:'f23870a9f83d2107ed4bb6ed3014bb8753ae3375',tree:'93ac049d7f614efd02f914067018a72319b0cbe2'};
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
if(git('rev-parse','HEAD^{tree}')!==source.tree||git('status','--porcelain','--untracked-files=no'))throw Error('Expected exact clean Travessia source tree');
const {layout}=await import(pathToFileURL(join(root,'games/divina-comedia/src/mundo.js')));
const seeds=[234890,234891].map(seed=>{
 const {field:f}=layout(0,seed),samples=[];
 for(const x of [-54,-40,-20,-8,0,8,20,40,54]){
  for(const offset of [-1.1,-1,-.8,-.2,0,.2,.8,1,1.1]){
   const z=f.river(x)+offset*f.radius(x);
   for(const [y,time,swell] of [[0,0,1],[0,13.7,1.37],[.2,2.5,1.14],[1.1,3,1]]){
    const {dx,dz}=f.drift({x,y,z},time,1,swell);
    samples.push([x,z,y,time,swell,dx,dz]);
   }
  }
 }
 return {seed,samples};
});
await writeFile(new URL('../test/fixtures/legacy-selva-water-oracle.json',import.meta.url),JSON.stringify({source,seeds})+'\n');
