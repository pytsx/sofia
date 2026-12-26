import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceCharacter,moveIntent,responsiveMovement} from '@sofia/engine';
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

test('responsive Divina pace: reach 4.75 m/s and 7.35 m/s, immediate braking and reversal',()=>{
  const step=1/60;
  let state=start();
  const walk={strafe:0,forward:1};
  for(let i=0;i<8;i++)state=advanceCharacter(state,walk,0,step);
  assert.ok(state.actualSpeed>=4.7,'Walk reaches target within 133ms');
  const baseline=start();
  let old=baseline,next=baseline;
  for(let i=0;i<60;i++){
    old=advanceCharacter(old,walk,0,step,{walkSpeed:2.3,runSpeed:4.8,acceleration:14});
    next=advanceCharacter(next,walk,0,step);
  }
  assert.ok(Math.abs(next.z)>Math.abs(old.z)*1.9,'Measured first-second distance is nearly doubled');
  for(let i=0;i<12;i++)state=advanceCharacter(state,{...walk,run:true},0,step);
  assert.ok(Math.abs(state.actualSpeed-responsiveMovement.runSpeed)<1e-6);
  for(let i=0;i<10;i++)state=advanceCharacter(state,{strafe:0,forward:0},0,step);
  assert.equal(state.motion,'idle');assert.equal(state.vz,0);
  for(let i=0;i<20;i++)state=advanceCharacter(state,walk,0,step);
  for(let i=0;i<12;i++)state=advanceCharacter(state,{strafe:0,forward:-1},0,step);
  assert.ok(state.vz>4.6,'Reverse promptly, without old-direction drift');
});
test('same speed diagonally and bounded sprint sweeps against a thin wall',()=>{
  let straight=start(),diag=start();
  for(let i=0;i<20;i++){
    straight=advanceCharacter(straight,{strafe:0,forward:1,run:true},0,1/60);
    diag=advanceCharacter(diag,{strafe:1,forward:1,run:true},0,1/60);
    assert.ok(Math.abs(straight.actualSpeed-diag.actualSpeed)<1e-7);
  }
  const stopped=advanceCharacter({...start(),vz:-7.35},{strafe:0,forward:1,run:true},0,.1,{
    canOccupy:(_x,z)=>!(z<-.2&&z>-.35)
  });
  assert.ok(stopped.z>=-.2,'Sprint cannot tunnel through the obstacle');
  assert.equal(stopped.vz,0);
});

test('grounded jump follows original launch/gravity and lands without a second mid-air jump',()=>{
  let state=start();
  state=advanceCharacter(state,{strafe:0,forward:0,jump:true},0,1/60);
  assert.equal(state.grounded,false);assert.ok(state.y>.09&&state.vy<5.9);
  const first=state.vy;
  state=advanceCharacter(state,{strafe:0,forward:0,jump:true},0,1/60);
  assert.ok(state.vy<first,'Second jump input in air does not relaunch');
  let peak=state.y,ticks=2;
  while(!state.grounded&&ticks++<100){
    state=advanceCharacter(state,{strafe:0,forward:0},0,1/60);
    peak=Math.max(peak,state.y);
  }
  assert.equal(state.grounded,true);assert.equal(state.y,0);assert.equal(state.vy,0);
  assert.ok(Math.abs(peak-(5.9**2)/(2*16))<.03);
});
test('dash uses explicit authorized velocity and terrain collision, without residual 23m/s inertia',()=>{
  let state=start();
  state=advanceCharacter(state,{strafe:0,forward:0},0,1/60,{overrideVelocity:{x:0,z:-23}});
  assert.ok(Math.abs(state.z+23/60)<1e-6);assert.equal(state.vz,0);
  const after=advanceCharacter(state,{strafe:0,forward:0},0,1/60);
  assert.equal(after.z,state.z);
  const wall=advanceCharacter(start(),{strafe:0,forward:0},0,.1,{
    overrideVelocity:{x:0,z:-23},canOccupy:(_x,z)=>!(z<-.2&&z>-.35)
  });
  assert.ok(wall.z>=-.2);
});
test('world current is independently swept, cannot bypass a wall and leaves no input inertia',()=>{
 let p=advanceCharacter(start(),{strafe:0,forward:0},0,.1,{externalVelocity:{x:.52,z:.04}});
 assert.ok(Math.abs(p.x-.052)<1e-12);assert.ok(Math.abs(p.z-.004)<1e-12);assert.equal(p.vx,0);assert.equal(p.vz,0);
 const stopped=advanceCharacter(p,{strafe:0,forward:0},0,.1);
 assert.equal(stopped.x,p.x);assert.equal(stopped.z,p.z);
 const blocked=advanceCharacter(start(),{strafe:0,forward:0},0,.1,{externalVelocity:{x:.52,z:.04},canOccupy:(x)=>x<.02});
 assert.equal(blocked.x,0);
 p=advanceCharacter(start(),{strafe:0,forward:0},0,.1,{externalVelocity:{x:.52,z:.04},overrideVelocity:{x:0,z:-23}});
 assert.ok(Math.abs(p.x-.052)<1e-12);assert.ok(Math.abs(p.z+2.296)<1e-12);assert.equal(p.vx,0);assert.equal(p.vz,0);
 assert.throws(()=>advanceCharacter(start(),{strafe:0,forward:0},0,.1,{externalVelocity:{x:3,z:0}}),/external velocity/);
});
