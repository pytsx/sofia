import test from 'node:test';
import assert from 'node:assert/strict';
import {createFixedClock,createHeadlessRuntime} from '@sofia/engine';
import {Entity} from '@sofia/engine/playcanvas';

test('fixed ticks stay equivalent under different frame cadence',()=>{
  for(const hz of [30,60,120]){
    const clock=createFixedClock();
    let elapsed=0;
    for(let i=0;i<hz;i++)clock.advance(1/hz,dt=>elapsed+=dt);
    assert.equal(clock.ticks,60);
    assert.ok(Math.abs(elapsed-1)<1e-9);
  }
});
test('long gaps are bounded, pause resets fractional work',()=>{
  const clock=createFixedClock({maxSteps:4});
  assert.equal(clock.advance(10,()=>{}).count,4);
  assert.ok(clock.droppedSeconds>9);
  clock.advance(.001,()=>{throw Error('not a full tick')});
  clock.reset();
  assert.equal(clock.advance(.016,()=>{}).count,0);
  assert.throws(()=>clock.advance(NaN,()=>{}));
});
test('actual PlayCanvas headless app owns independent entity and lifecycle',()=>{
  const runtime=createHeadlessRuntime();
  try{
    assert.equal(runtime.backend,'null');
    const entity=new Entity('test');
    runtime.app.root.addChild(entity);
    let fixed=0,frames=0;
    runtime.onFixed(dt=>{fixed++;entity.translate(dt,0,0);});
    runtime.onFrame(()=>frames++);
    runtime.start();
    runtime.app.update(1/30);
    assert.equal(fixed,2);assert.equal(frames,1);
    assert.ok(Math.abs(entity.getPosition().x-1/30)<1e-6);
    runtime.setPaused(true);runtime.app.update(1);assert.equal(fixed,2);
    runtime.setPaused(false);runtime.app.update(1/60);assert.equal(fixed,3);
  }finally{runtime.dispose();runtime.dispose();}
});
