import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceCharacter,moveIntent} from '@sofia/engine';
const start=()=>({x:0,y:0,z:0,vx:0,vz:0,heading:0,motion:'idle',actualSpeed:0});
test('camera-relative movement normalizes diagonal and tracks orbit',()=>{
  assert.deepEqual(moveIntent(0,1,0),{x:0,z:-1});
  const diag=moveIntent(1,1,0);
  assert.ok(Math.abs(Math.hypot(diag.x,diag.z)-1)<1e-9);
  const rotated=moveIntent(0,1,Math.PI/2);
  assert.ok(Math.abs(rotated.x+1)<1e-9);
  assert.ok(Math.abs(rotated.z)<1e-9);
});
test('kinematic locomotion accelerates, runs, stops and respects world occupancy',()=>{
  let state=start();
  const tick=(input,opts={})=>state=advanceCharacter(state,input,0,1/60,opts);
  for(let i=0;i<60;i++)tick({strafe:0,forward:1});
  assert.equal(state.motion,'walk');assert.ok(state.z< -1.5);
  for(let i=0;i<60;i++)tick({strafe:0,forward:1,run:true});
  assert.equal(state.motion,'run');assert.ok(state.actualSpeed>4);
  const blocked=state.z;
  for(let i=0;i<60;i++)tick({strafe:0,forward:1,run:true},{canOccupy:(_x,z)=>z>=blocked});
  assert.equal(state.z,blocked);assert.equal(state.motion,'idle');
  for(let i=0;i<60;i++)tick({strafe:0,forward:0});
  assert.equal(state.motion,'idle');
});
