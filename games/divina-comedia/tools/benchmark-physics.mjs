// CPU-only map traversal benchmark. No browser, GPU or FPS claim.
import {performance} from 'node:perf_hooks';
import {advanceCharacter} from '@sofia/engine';
import {createPhysicsWorld} from '@sofia/engine/physics';
import {getLegacySelvaQueries,prepareLegacySelvaSeed} from '../src/legacy-selva.js';
import {createLegacyWorldPorts} from '../src/legacy-world-ports.js';
const dt=1/60;
const stat=samples=>{
 const sorted=[...samples].sort((a,b)=>a-b),at=p=>sorted[Math.ceil(p*sorted.length)-1];
 return {ticks:samples.length,medianMs:at(.5),p95Ms:at(.95),worstMs:sorted.at(-1),over16_67ms:samples.filter(x=>x>1000/60).length};
};
for(const seed of [234890,234891]){
 await prepareLegacySelvaSeed(seed);
 const map=getLegacySelvaQueries(seed),ports=createLegacyWorldPorts(map);
 const results={kinematic:[],rapier:[]};let worldInitMs;
 for(let repeat=0;repeat<3;repeat++){
  for(const mode of repeat%2?['rapier','kinematic']:['kinematic','rapier']){
   const started=performance.now(),physics=mode==='rapier'?await createPhysicsWorld({heightAt:map.heightAt,bounds:map.bounds,solids:map.colliders,spawn:map.legacy.start}):null;
   if(physics)worldInitMs=performance.now()-started;
   try{
    let p={...map.legacy.start,vx:0,vz:0,heading:0};
    for(let i=0;i<900;i++){
     const turn=i<710?0:Math.PI,begin=performance.now();
     p=advanceCharacter(p,{forward:1,strafe:0,run:true},turn,dt,{...ports,solveMovement:physics?.solveMovement??null});
     if(i>=120)results[mode].push(performance.now()-begin);
    }
   }finally{physics?.dispose();}
  }
 }
 console.log(JSON.stringify({seed,scenario:'same 900 fixed movement intents, first120 warmup per run, 3 runs; no combat/render',lastWorldInitMs:worldInitMs,
  kinematic:stat(results.kinematic),rapier:stat(results.rapier)}));
}
// Bounded native dynamic stress in the same canonical terrain. Each actual
// PlayCanvas entity receives its Rapier transform; no rendering is timed.
const {Entity}=await import('@sofia/engine/playcanvas');
const map=getLegacySelvaQueries(),physics=await createPhysicsWorld({heightAt:map.heightAt,bounds:map.bounds,solids:map.colliders,spawn:map.legacy.start});
const entities=[];
try{
 for(let i=0;i<20;i++){
  const x=(i%5-2)*1.1,z=39-Math.floor(i/5)*1.4,e=new Entity('benchmark physics body '+i);entities.push(e);
  physics.addDynamicSphere(e,{radius:.25,mass:1,position:{x,z,y:map.heightAt(x,z)+3+i%3}});
 }
 let p={...map.legacy.start,vx:0,vz:0,heading:0},samples=[];
 for(let i=0;i<900;i++){
  const start=performance.now();
  p=advanceCharacter(p,{forward:1,strafe:0,run:true},i<710?0:Math.PI,dt,{solveMovement:physics.solveMovement});
  if(i>=120)samples.push(performance.now()-start);
 }
 console.log(JSON.stringify({seed:234890,scenario:'20 dynamic spheres + one native capsule, real canonical map, CPU only',...physics.diagnostics(),...stat(samples)}));
}finally{physics.dispose();for(const entity of entities)entity.destroy();}
