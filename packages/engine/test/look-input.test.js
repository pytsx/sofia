import test from 'node:test';import assert from 'node:assert/strict';
import {createLockedLookSamples} from '../src/look-input.js';
const e=(dx,dy,timeStamp)=>({movementX:dx,movementY:dy,timeStamp});
test('native pointer coalescing uses detailed samples once, never doubles mouse movement',()=>{
 const l=createLockedLookSamples();l.collect({pointerType:'mouse',timeStamp:22,getCoalescedEvents:()=>[e(3,4,20),e(5,6,22)]});
 assert.deepEqual(l.consume(e(8,10,22)),[{dx:3,dy:4},{dx:5,dy:6}]);
 assert.deepEqual(l.consume(e(2,1,23)),[{dx:2,dy:1}]);
});
test('warp rejection is independent per axis, sustained real turning accepted, reset clears history',()=>{
 const l=createLockedLookSamples({width:()=>1000,height:()=>600});
 assert.deepEqual(l.consume(e(1000,12,1)),[{dx:0,dy:12}]);
 assert.deepEqual(l.consume(e(280,0,2)),[{dx:280,dy:0}]);
 assert.deepEqual(l.consume(e(500,200,3)),[{dx:500,dy:0}]);
 l.reset();assert.deepEqual(l.consume(e(500,0,4)),[]);
 l.collect({pointerType:'mouse',timeStamp:6,getCoalescedEvents:()=>[e(4,0,5),e(4,0,6)]});l.reset();assert.deepEqual(l.consume(e(8,0,6)),[{dx:8,dy:0}]);
});
