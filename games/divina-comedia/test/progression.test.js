import test from 'node:test';
import assert from 'node:assert/strict';
import {initialJourney,journeyView,inspectLandmark} from '../src/progression.js';
const landmarks={entrance:{x:0,y:0,z:-45},lower:{x:3,y:-11,z:-78}};
test('physical exploration opens no portal and lower landmark is accessible without a prerequisite',()=>{
  const fresh=initialJourney();
  const position={...landmarks.entrance};
  const entrance=inspectLandmark(fresh,landmarks,position);
  assert.equal(entrance.journey.entranceSeen,true);
  assert.equal(journeyView(entrance.journey,landmarks,position).current,'lower');
  assert.deepEqual(position,landmarks.entrance,'Narrative state cannot move the player');
  const lower=inspectLandmark(fresh,landmarks,{...landmarks.lower});
  assert.equal(lower.journey.lowerSeen,true,'No entrance interaction gates physical descent');
  assert.equal(lower.journey.entranceSeen,false);
  assert.equal(journeyView(lower.journey,landmarks,position).completed,true);
});
test('same horizontal position on another level does not trigger inspection',()=>{
  const wrongLevel={...landmarks.lower,y:0};
  const fresh=initialJourney();
  assert.equal(inspectLandmark(fresh,landmarks,wrongLevel).message,null);
  assert.equal(journeyView(fresh,landmarks,wrongLevel).nearby,null);
});
