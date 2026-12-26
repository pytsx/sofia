import test from 'node:test';
import assert from 'node:assert/strict';
import {eyeDirection,clampCameraSegment,EYE_PITCH_LIMIT,moveIntent} from '@sofia/engine';

test('first-person look uses bounded pitch without changing horizontal movement',()=>{
  assert.deepEqual(eyeDirection(0,0),{x:-0,y:0,z:-1});
  const raised=eyeDirection(Math.PI/2,100);
  assert.ok(Math.abs(raised.y-Math.sin(EYE_PITCH_LIMIT))<1e-9);
  assert.ok(Math.abs(Math.hypot(raised.x,raised.y,raised.z)-1)<1e-9);
  const forward=moveIntent(0,1,Math.PI/2);
  assert.ok(Math.abs(forward.x+1)<1e-9&&Math.abs(forward.z)<1e-9);
});
test('orbit segment stops before a solid obstacle and rising ground',()=>{
  const from={x:0,y:1.4,z:0},to={x:0,y:2.5,z:6};
  const clear=clampCameraSegment(from,to);
  assert.deepEqual(clear,to);
  const wall=clampCameraSegment(from,to,(_x,z)=>!(z>=2&&z<=2.4));
  assert.ok(wall.z>1.8&&wall.z<2);
  const ground=clampCameraSegment(from,to,()=>true,(_x,z)=>z>1?4:0);
  assert.ok(ground.z>.8&&ground.z<=1);
  const immediate=clampCameraSegment(from,to,(_x,z)=>z<.01);
  assert.ok(immediate.z<.01);
});
