import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadlessRuntime,advanceCharacter} from '@sofia/engine';
import {Entity,Vec3} from '@sofia/engine/playcanvas';
import {createPhysicsWorld} from '@sofia/engine/physics';
import {buildLegacySelva,prepareLegacySelvaSeed} from '../src/legacy-selva.js';
const dt=1/60,initial=p=>({...p,heading:0,vx:0,vz:0,vy:0,grounded:true});
const move=(physics,p,input={},yaw=0)=>advanceCharacter(p,{forward:0,strafe:0,...input},yaw,dt,{solveMovement:physics.solveMovement});
test('real physical capsule traverses both original bridges and all four authored low rocks with support, not circle bypass',async()=>{
 for(const seed of [234890,234891]){
  await prepareLegacySelvaSeed(seed);const rt=createHeadlessRuntime(),map=buildLegacySelva(rt.app,{seed});
  const physics=await createPhysicsWorld({heightAt:map.heightAt,bounds:map.bounds,solids:map.colliders,spawn:map.spawn});
  try{
   let p=initial(map.spawn),crossings=0;
   for(const [goal,yaw] of [[-43,0],[43,Math.PI]]){
    for(let ticks=0;Math.abs(p.z-goal)>.15;ticks++){
     assert.ok(ticks<1300,'actual native capsule reaches end of original route');
     const prior=p;p=move(physics,p,{forward:1,run:true},yaw);
     assert.ok(Math.hypot(p.x-prior.x,p.z-prior.z)<=7.35*dt+.001);
     assert.ok(p.y+.32>=map.heightAt(p.x,p.z));
     if(Math.abs(p.z-map.legacy.crossing)<.2){crossings++;assert.ok(p.y>1.29);}
    }
   }
   assert.ok(crossings>=2);
   const rocks=map.colliders.filter(o=>o.stepHeight);
   assert.equal(rocks.length,seed===234890?1:3);
   for(const [i,o] of rocks.entries()){
    // Approach angles confirmed against exact original Rapier source world.
    const a=(seed===234890?[3*Math.PI/4]:[Math.PI/2,0,5*Math.PI/4])[i],dx=Math.cos(a),dz=Math.sin(a),x=o.x-dx*1.35,z=o.z-dz*1.35;
    p=initial({x,z,y:map.heightAt(x,z)});physics.reset(p);
    let nearest=Infinity,error=Infinity,exitDistance=0;
    for(let j=0;j<120;j++){
     p=move(physics,p,{forward:1},Math.atan2(-dx,-dz));
     const d=Math.hypot(p.x-o.x,p.z-o.z);
     if(d<nearest){nearest=d;error=p.y-(map.heightAt(o.x,o.z)+o.stepHeight);}
     exitDistance=Math.max(exitDistance,(p.x-o.x)*dx+(p.z-o.z)*dz);
    }
    assert.ok(nearest<.06&&Math.abs(error-.015)<.003&&exitDistance>1);
    const cameraY=Math.max(map.heightAt(o.x-dx,o.z-dz),map.heightAt(o.x+dx,o.z+dz),map.heightAt(o.x,o.z)+o.stepHeight)+1.5;
    const cameraStart={x:o.x-dx,y:cameraY,z:o.z-dz},cameraEnd={x:o.x+dx,y:cameraY,z:o.z+dz};
    assert.deepEqual(physics.clampCameraSegment(cameraStart,cameraEnd),cameraEnd,'camera above low step is not blocked by its 2D footprint');
    console.log('physical authored step:',seed,{height:o.stepHeight,nearest,centerAboveTop:error});
   }
   const tall=map.colliders.find(o=>o.height>3&&Math.abs(o.x)<45&&Math.abs(o.z)<40&&
     map.colliders.every(q=>q===o||(q.x-o.x)**2+(q.z-o.z)**2>(q.radius+o.radius+2)**2));
   assert.ok(tall);
   const x=tall.x,z=tall.z+tall.radius+1;
   p=initial({x,z,y:map.heightAt(x,z)});physics.reset(p);
   for(let i=0;i<90;i++)p=move(physics,p,{forward:1});
   assert.ok(Math.hypot(p.x-tall.x,p.z-tall.z)>=tall.radius+.30,'tall cylinder is not walk-through');
   const eyeY=map.heightAt(tall.x,tall.z)+1.7;
   const from={x:tall.x,y:eyeY,z:tall.z+tall.radius+1},to={x:tall.x,y:eyeY,z:tall.z-tall.radius-1};
   const camera=physics.clampCameraSegment(from,to);
   assert.ok(camera.z>=tall.z+tall.radius+.1,'same world physically occludes camera at tall cylinder');
   assert.equal(physics.diagnostics().colliders,map.colliders.length+6);
  }finally{physics.dispose();map.destroy();rt.dispose();}
 }
});
test('native Rapier dynamic sphere in actual canonical map updates PlayCanvas entity, falls, contacts, responds to impulse and cleans up',async()=>{
 const rt=createHeadlessRuntime(),map=buildLegacySelva(rt.app),physics=await createPhysicsWorld({heightAt:map.heightAt,bounds:map.bounds,solids:map.colliders,spawn:map.spawn});
 try{
  const entity=new Entity('diagnostic physical stone');rt.app.root.addChild(entity);
  const x=0,z=46,radius=.25,start={x,z,y:map.heightAt(x,z)+3};
  const ball=physics.addDynamicSphere(entity,{radius,position:start,mass:2});
  let p=initial(map.spawn);
  for(let i=0;i<120;i++)p=move(physics,p);
  const landed=ball.position,render=entity.getPosition();
  assert.ok(Math.abs(landed.y-map.heightAt(landed.x,landed.z)-radius)<.18);
  assert.ok(landed.y<start.y-2);
  assert.ok(new Vec3(landed.x,landed.y,landed.z).distance(render)<1e-6);
  ball.impulse({x:1,y:3,z:0});
  let ballPeak=landed.y;
  for(let i=0;i<12;i++){p=move(physics,p);ballPeak=Math.max(ballPeak,ball.position.y);}
  assert.ok(ballPeak>landed.y+.04);
  ball.dispose();ball.dispose();entity.destroy();
  assert.equal(physics.diagnostics().dynamicBodies,0);
  const pushedEntity=new Entity('diagnostic contact stone');rt.app.root.addChild(pushedEntity);
  const pushed=physics.addDynamicSphere(pushedEntity,{position:{x:0,z:41,y:map.heightAt(0,41)+.3},radius:.25,mass:2});
  for(let i=0;i<30;i++)p=move(physics,p);
  const initialZ=pushed.position.z;
  for(let i=0;i<75;i++)p=move(physics,p,{forward:1});
  assert.ok(pushed.position.z<initialZ-1,'player capsule applies real native impulse through dynamic contact');
  assert.ok(p.z>pushed.position.z+.45,'player does not walk through the dynamic body');
  pushed.dispose();pushedEntity.destroy();
  // Exact actual native jump, no second mid-air jump.
  const before=p.y;p=move(physics,p,{jump:true});assert.equal(p.grounded,false);
  p=move(physics,p,{jump:true});assert.ok(p.vy<5.9);
  let peak=p.y;for(let i=0;i<100&&!p.grounded;i++){p=move(physics,p);peak=Math.max(peak,p.y);}
  assert.ok(p.grounded);assert.ok(peak-before>.95&&peak-before<1.3);
 }finally{physics.dispose();physics.dispose();map.destroy();rt.dispose();}
});
