import test from 'node:test';import assert from 'node:assert/strict';import {buildChartData} from '../src/ui/selva-chart.js';import {legacySelvaInfo,legacySelvaBed,legacySelvaHeight,legacySelvaDepth} from '../src/legacy-selva.js';import {DIFFICULTY_OPTIONS,createProfile} from '../src/ui/profile.js';
test('map samples production bed and wetness, canonical coordinates and bridge',()=>{
 const data=buildChartData({legacy:legacySelvaInfo,bounds:legacySelvaInfo.bounds,heightAt:legacySelvaHeight,bedAt:legacySelvaBed,depthAt:legacySelvaDepth},112);
 assert.equal(data.seed,234890);assert.equal(data.span,112);assert.equal(data.range,112);assert.equal(data.crossing,16);
 assert.equal(data.pixels.length,112*112*4);
 const wet=(16+56)*112*4+(0+56)*4;
 assert.ok(data.pixels[wet+2]>data.pixels[wet]);assert.ok(data.pixels.every(Number.isFinite));
});
test('three original difficulty options are explicit and preserved in profile',()=>{assert.deepEqual(DIFFICULTY_OPTIONS.map(x=>x.value),[.57,1,1.55]);for(const x of DIFFICULTY_OPTIONS)assert.equal(createProfile({difficulty:x.value}).difficulty,x.value);});
test('canonical checkpoint retains seed, old save migrates only to the canonical map and foreign seed rejected',async()=>{
 const {createSelvaGame,validateSelvaCheckpoint}=await import('../src/selva-game.js');
 const g=createSelvaGame({legacy:legacySelvaInfo,heightAt:legacySelvaHeight,canOccupy:()=>true});
 g.chooseGift('fire',{difficulty:.57});const saved=g.save();assert.equal(saved.seed,234890);
 const {seed,...old}=saved;assert.equal(validateSelvaCheckpoint(old,legacySelvaInfo).seed,234890);
 assert.equal(validateSelvaCheckpoint({...saved,seed:234891},legacySelvaInfo),null);assert.equal(validateSelvaCheckpoint(old,{...legacySelvaInfo,seed:234891}),null);
 assert.equal(g.snapshot().mission.pressure.wave,1);
});
