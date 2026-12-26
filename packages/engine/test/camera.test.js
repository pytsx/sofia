import test from 'node:test';
import assert from 'node:assert/strict';
import {eyeDirection,clampCameraSegment,EYE_PITCH_LIMIT,moveIntent,interpolateGroundedPosition} from '@sofia/engine';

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

test('render interpolation follows actual ramp elevation and avoids a blocked corner',()=>{
  const previous={x:0,y:0,z:0},current={x:1,y:-2,z:1};
  const height=(x,z)=>-2*x*z;
  assert.deepEqual(interpolateGroundedPosition(previous,current,.5,height),{x:.5,y:-.5,z:.5});
  const blocked=(x,z)=>!(x>.4&&x<.6&&z>.4&&z<.6);
  assert.deepEqual(interpolateGroundedPosition(previous,current,.5,height,blocked),{x:1,y:-2,z:1});
});

test('native camera controller switches view and handles pointer-lock denial with drag fallback',async()=>{
  // The real PlayCanvas camera/entity runs on its NullGraphicsDevice;
  // document/pointer-lock events are simulated to exercise lifecycle logic.
  const {createHeadlessRuntime,attachCharacterCamera}=await import('@sofia/engine');
  const {Entity}=await import('@sofia/engine/playcanvas');
  const keyboard={isPressed:()=>false,update(){},detach(){},off(){}};
  const runtime=createHeadlessRuntime({keyboard});
  const doc=new EventTarget();
  doc.activeElement=null;doc.pointerLockElement=null;
  const canvas=new EventTarget();
  canvas.ownerDocument=doc;
  let captured=null,requests=0,deny=false;
  canvas.focus=()=>{doc.activeElement=canvas;};
  canvas.setPointerCapture=id=>{captured=id;};
  canvas.hasPointerCapture=id=>id===captured;
  canvas.releasePointerCapture=()=>{captured=null;};
  canvas.requestPointerLock=()=>{
    requests++;
    if(deny)return Promise.reject(Error('denied'));
    doc.pointerLockElement=canvas;doc.dispatchEvent(new Event('pointerlockchange'));
    return Promise.resolve();
  };
  doc.exitPointerLock=()=>{doc.pointerLockElement=null;doc.dispatchEvent(new Event('pointerlockchange'));};
  const emit=(target,type,props={})=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  const root=new Entity('actor'),visual=new Entity('rig');
  root.addChild(visual);runtime.app.root.addChild(root);
  const controller=attachCharacterCamera(runtime,canvas,{root,visual,setMotion(){}},{spawn:{x:0,y:0,z:0}});
  try{
    canvas.focus();runtime.start();runtime.app.update(1/60);
    assert.equal(controller.view,'first');assert.ok(Math.abs(controller.camera.getPosition().y-1.64)<1e-5);
    emit(canvas,'pointerdown',{button:0,pointerId:1,clientX:0,clientY:0});
    emit(canvas,'pointerup',{button:0,pointerId:1});
    assert.equal(requests,1);assert.equal(controller.locked,true);
    emit(doc,'mousemove',{movementX:100,movementY:10});
    const yaw=controller.heading;assert.ok(yaw<-.2);
    emit(canvas,'keydown',{code:'KeyV'});
    assert.equal(controller.view,'third');assert.equal(controller.locked,false);assert.equal(controller.heading,yaw);
    emit(canvas,'keydown',{code:'KeyV'});
    assert.equal(controller.view,'first');assert.equal(controller.heading,yaw);
    deny=true;
    emit(canvas,'pointerdown',{button:0,pointerId:2,clientX:0,clientY:0});
    emit(canvas,'pointerup',{button:0,pointerId:2});await Promise.resolve();
    assert.equal(requests,2);assert.equal(controller.locked,false);
    emit(canvas,'pointerdown',{button:0,pointerId:3,clientX:0,clientY:0});
    emit(canvas,'pointermove',{pointerId:3,clientX:80,clientY:20});
    emit(canvas,'pointerup',{button:0,pointerId:3});
    assert.ok(controller.heading<yaw-.15);assert.equal(requests,2);
    emit(canvas,'keydown',{code:'Escape'});
    assert.equal(controller.locked,false);
  }finally{runtime.dispose();}
});

test('gameplay shoulder camera uses the same heading/pitch ray rather than an unrelated orbit',async()=>{
  const {shoulderCameraRig,eyeDirection}=await import('../src/camera.js');
  const eye={x:2,y:1.67,z:4},yaw=.7,pitch=-.45;
  const rig=shoulderCameraRig(eye,yaw,pitch,{speed:5}),dir=eyeDirection(yaw,pitch);
  assert.ok(Math.abs((rig.aim.x-eye.x)/10-dir.x)<1e-8);
  assert.ok(Math.abs((rig.aim.y-eye.y)/10-dir.y)<1e-8);
  assert.ok(Math.abs((rig.aim.z-eye.z)/10-dir.z)<1e-8);
  assert.ok(Math.hypot(rig.desired.x-eye.x,rig.desired.y-eye.y,rig.desired.z-eye.z)>3);
  const zoom=shoulderCameraRig(eye,yaw,pitch,{speed:5,zoom:1});
  assert.ok(Math.hypot(zoom.desired.x-eye.x,zoom.desired.y-eye.y,zoom.desired.z-eye.z)<Math.hypot(rig.desired.x-eye.x,rig.desired.y-eye.y,rig.desired.z-eye.z));
});
