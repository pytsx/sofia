import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSceneSequence} from '../src/scene-sequence.js';
const records=[{id:'first',who:'Virgílio',line:'A',duration:1},{id:'second',who:'Virgílio',line:'B',duration:2}];
test('captions progress on bounded scene clock independently of audio availability',()=>{
  const seen=[],ended=[];const scene=createSceneSequence({onLine:r=>seen.push(r.id),onEnd:r=>ended.push(r.exit)});
  scene.start(records);scene.update(60);assert.deepEqual(seen,['first']);
  for(let i=0;i<3;i++)scene.update(.25);assert.deepEqual(seen,['first','second']);
  for(let i=0;i<8;i++)scene.update(.25);assert.deepEqual(ended,[false]);assert.equal(scene.active,false);assert.equal(scene.skip(),false);
});
test('skip and cancellation never replay a previous scene or finish twice',()=>{
  const seen=[],ended=[];const scene=createSceneSequence({onLine:r=>seen.push(r.id),onEnd:r=>ended.push(r.exit)});
  scene.start(records);scene.cancel();scene.update(5);assert.deepEqual(ended,[]);
  scene.start(records.slice(1),{outro:true});assert.equal(scene.skip(),true);assert.deepEqual(ended,[true]);assert.equal(scene.skip(),false);assert.deepEqual(seen,['first','second']);
  assert.throws(()=>scene.start([{...records[0],duration:Infinity}]),TypeError);
});
