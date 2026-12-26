import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadlessRuntime,advanceCharacter} from '@sofia/engine';
import {createPhysicsWorld} from '@sofia/engine/physics';
import {buildLegacySelva,prepareLegacySelvaSeed} from '../src/legacy-selva.js';
import {createPhysicsDemo} from '../src/physics-demo.js';

test('opt-in visual test sphere falls, physically moves under the capsule, and resets in both real maps',async()=>{
 for(const seed of [234890,234891]){
  await prepareLegacySelvaSeed(seed);const runtime=createHeadlessRuntime(),map=buildLegacySelva(runtime.app,{seed});
  const physics=await createPhysicsWorld({heightAt:map.heightAt,bounds:map.bounds,solids:map.colliders,spawn:map.spawn});
  const demo=createPhysicsDemo(runtime.app,physics,map);const init=()=>({...map.spawn,heading:0,vx:0,vz:0,vy:0,grounded:true});
  let p=init();const tick=forward=>p=advanceCharacter(p,{forward,strafe:0},0,1/60,{solveMovement:physics.solveMovement});
  try{
   assert.ok(demo.entity.render.meshInstances.length>0,'the diagnostic actually has a native visible mesh');
   const start={...demo.position()};for(let i=0;i<60;i++)tick(0);
   assert.ok(demo.position().y<start.y-.4,'real gravity');
   const initialZ=demo.position().z;for(let i=0;i<75;i++)tick(1);
   assert.ok(demo.position().z<initialZ-.8,'real capsule contact moves the rendered sphere');
   assert.ok(Math.abs(demo.position().z-demo.entity.getPosition().z)<1e-6);
   physics.reset(map.spawn);demo.reset();p=init();assert.equal(physics.diagnostics().dynamicBodies,1);
   assert.ok(Math.abs(demo.position().z-start.z)<1e-6);tick(0);
   demo.dispose();assert.equal(physics.diagnostics().dynamicBodies,0);
  }finally{demo.dispose();physics.dispose();map.destroy();runtime.dispose();}
 }
});
