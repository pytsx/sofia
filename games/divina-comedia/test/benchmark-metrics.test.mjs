import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarize,median,stageSummary,compareStage} from '../tools/benchmark-metrics.mjs';

test('RAF statistics retain hitches and never manufacture numbers for empty samples',()=>{
 const expected=Array(90).fill(16).concat(Array(9).fill(30),[200]);
 const actual=summarize([...expected,NaN,Infinity,0,-1]);
 assert.equal(actual.samples,100);assert.equal(actual.medianMs,16);assert.equal(actual.p95Ms,30);
 assert.equal(actual.p99Ms,30);assert.equal(actual.worstMs,200);assert.equal(actual.over33ms,1);
 assert.equal(actual.medianFps,62.5);assert.ok(actual.meanFps<actual.medianFps);
 assert.equal(summarize([]).medianFps,null);assert.equal(median([null,NaN]),null);
});
// Synthetic statistics fixtures test the calculation/gating only, never a
// performance claim. The actual harness requires real browser observations.
function stage(width=1280,extra={}){
 const s={mode:'play',visible:true,seed:234890,chapter:0,world:'legacy-selva',view:'first',dpr:1,
  buffer:[width,720],css:[1280,720],enemies:2,drawCalls:100,trackedVramBytes:null};
 return stageSummary({start:s,end:s,states:[s],intervals:Array(100).fill(16.67),elapsedMs:1667,
  visibleThroughout:true,focusedThroughout:true,validation:{ok:true},...extra});
}
test('only equal backend, hardware, real buffer dimensions and valid gameplay enable ratios',()=>{
 const base=stage(),candidate=stage();
 const opts={name:'combat',backend:'webgl2',expectedResolution:'1280x720',rendererVerified:true};
 assert.equal(compareStage(base,candidate,opts).eligible,true);
 assert.equal(compareStage(base,candidate,opts).relativeMedianFps,1);
 assert.equal(compareStage(stage(960),candidate,opts).eligible,false);
 assert.equal(compareStage(base,candidate,{...opts,backend:'webgpu'}).relativeMedianFps,null);
 assert.equal(compareStage(base,candidate,{...opts,rendererVerified:false}).eligible,false);
 assert.equal(compareStage(base,stage(1280,{focusedThroughout:false}),opts).eligible,false);
 assert.equal(compareStage(base,stage(1280,{validation:{ok:false,reason:'cast-not-observed'}}),opts).relativeMedianFps,null);
 assert.equal(compareStage(base,undefined,opts).eligible,false);
 assert.equal(base.counters.trackedVramBytes,null);
 assert.ok(base.counters.drawCalls);
});
