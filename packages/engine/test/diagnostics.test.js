import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadlessRuntime,readNativeFrameStats,createFrameMetrics} from '@sofia/engine';
test('diagnostic wrapper reads the native PlayCanvas stats without inventing counters',()=>{
  const runtime=createHeadlessRuntime();
  try {
    runtime.start();runtime.app.update(1/60);
    const stats=readNativeFrameStats(runtime.app);
    assert.equal(stats.drawCalls,runtime.app.stats.drawCallCount);
    assert.equal(stats.primitives,runtime.app.stats.primitiveCount);
  }finally{runtime.dispose();}
  assert.equal(readNativeFrameStats(null).fps,null);
});
test('frame time history is bounded and invalid values are not counted',()=>{
  const m=createFrameMetrics({windowSize:3});
  m.sample({stats:{frameTime:10}});m.sample({stats:{frameTime:20}});
  m.sample({stats:{frameTime:30}});const n=m.sample({stats:{frameTime:40}});
  assert.equal(n.samples,3);assert.equal(n.medianFrameMs,30);assert.equal(n.p95FrameMs,40);
  assert.equal(m.sample({stats:{frameTime:NaN}}).samples,3);
  m.reset();assert.equal(m.sample(null).samples,0);assert.throws(()=>createFrameMetrics({windowSize:601}));
});
