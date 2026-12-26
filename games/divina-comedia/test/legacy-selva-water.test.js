import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceCharacter} from '@sofia/engine';
import {getLegacySelvaQueries,prepareLegacySelvaSeed} from '../src/legacy-selva.js';
import {createLegacyWorldPorts} from '../src/legacy-world-ports.js';
import oracle from './fixtures/legacy-selva-water-oracle.json' with {type:'json'};
test('both exact original Selva seeds preserve the current, crest, immersion, bridge and dry conditions',async()=>{
 for(const {seed,samples} of oracle.seeds){
  await prepareLegacySelvaSeed(seed);
  const map=getLegacySelvaQueries(seed),ports=createLegacyWorldPorts(map);
  assert.equal(map.legacy.source.commit,oracle.source.commit);
  let active=0,blocked=0;
  for(const [x,z,y,time,swell,dx,dz] of samples){
   const actual=ports.currentVelocity({x,y:map.heightAt(x,z)+y,z},{time,swell});
   assert.ok(Math.abs(actual.x-dx)<1e-12);assert.ok(Math.abs(actual.z-dz)<1e-12);
   if(dx>0)active++;else blocked++;
  }
  assert.ok(active>50&&blocked>50);
  const p={x:0,z:map.legacy.crossing,y:map.heightAt(0,map.legacy.crossing)};
  assert.deepEqual(ports.currentVelocity(p),{x:0,z:0});
  // Use actual reachable river points, not synthetic flat terrain.
  const wet=samples.find(([x,z,y,time,swell,dx])=>y===0&&dx>.5&&
   ports.canOccupy(x,z)&&ports.canOccupy(x+.8,z+.1));
  assert.ok(wet);
  let state={x:wet[0],z:wet[1],y:map.heightAt(wet[0],wet[1]),vx:0,vz:0,heading:0};
  const start=state;
  for(let i=0;i<60;i++){
   const externalVelocity=ports.currentVelocity(state,{time:i/60});
   state=advanceCharacter(state,{strafe:0,forward:0},0,1/60,{...ports,externalVelocity});
   assert.ok(ports.canOccupy(state.x,state.z));assert.equal(state.y,ports.heightAt(state.x,state.z));
   assert.equal(state.vx,0);assert.equal(state.vz,0);
  }
  assert.ok(state.x>start.x+.05&&state.x<=start.x+.52+1e-10);
  console.log('native water drift, no player input:',seed,state.x-start.x,state.z-start.z);
 }
});
