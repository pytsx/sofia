import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import fixture from './fixtures/travessia-f23870a9-reference.json' with {type:'json'};
import * as ref from '../src/legacy-reference.js';
import { replayReference } from './legacy-reference-replay.js';

const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const frozen=value=>!value||typeof value!=='object'||Object.isFrozen(value)&&Object.values(value).every(frozen);
const facts={regions:ref.REFERENCE_REGIONS,names:ref.REFERENCE_NAMES,marks:ref.REFERENCE_MARKS,stars:ref.REFERENCE_STARS,gifts:ref.REFERENCE_GIFTS,
 slots:ref.REFERENCE_SLOTS,starters:ref.REFERENCE_STARTERS,unlockChapters:ref.REFERENCE_UNLOCK_CHAPTERS,guardians:ref.REFERENCE_GUARDIANS,
 waveCapacity:ref.REFERENCE_WAVES.capacity,limit:ref.REFERENCE_MAP.limit,extent:ref.REFERENCE_MAP.extent,resolution:ref.REFERENCE_MAP.resolution,
 seeds:ref.REFERENCE_SEEDS,start:ref.REFERENCE_MAP.start.z,exit:ref.REFERENCE_MAP.exit};

test('Pinned canonical facts are immutable authored data, not a legacy engine import',()=>{
 assert.deepEqual(fixture.source,ref.REFERENCE_SOURCE);
 assert.equal(ref.REFERENCE_SHA,'f23870a9f83d2107ed4bb6ed3014bb8753ae3375');
 assert.equal(ref.REFERENCE_SOURCE.tree,'93ac049d7f614efd02f914067018a72319b0cbe2');
 assert.equal(sha(facts),fixture.factsHash);
 for(const value of Object.values(ref))if(typeof value==='object')assert.ok(frozen(value));
 for(const [path,digest] of Object.entries(fixture.sourceHashes)){
  assert.ok(path.startsWith('games/divina-comedia/')||path.startsWith('engine/src/'));
  assert.match(digest,/^[a-f0-9]{64}$/);
 }
 const code=readFileSync(new URL('../src/legacy-reference.js',import.meta.url),'utf8');
 assert.doesNotMatch(code,/^\s*import\s/m);
 assert.deepEqual(ref.REFERENCE_SLOTS,['sword','fire','ice','pull','heal','ward','bolt','gust','drain']);
 assert.deepEqual(ref.REFERENCE_STARTERS,['fire','ice','pull']);
 for(const value of Object.values(ref.REFERENCE_GIFTS))assert.equal(value.ranks.length,3);
 assert.deepEqual(ref.REFERENCE_REGIONS.map(r=>r.name),['Selva Escura','Aqueronte','O vendaval','Cócito','As sete marcas','Jardim do Éden','As esferas','Empíreo']);
});

test('Nine actual map summaries preserve per-region seeds and alternate Selva seed',()=>{
 assert.deepEqual(ref.REFERENCE_SEEDS,[234890,234891,234892,234893,234894,234895,234896,234897]);
 assert.equal(fixture.maps.length,9);
 for(const [index,map] of fixture.maps.entries()){
  const chapter=index===8?0:index,seed=index===8?ref.REFERENCE_MAP.alternativeSeed:ref.REFERENCE_SEEDS[chapter];
  const region=ref.REFERENCE_REGIONS[chapter];
  assert.equal(map.chapter,chapter);assert.equal(map.seed,seed);assert.equal(map.title,region.name);
  assert.equal(map.items.length,region.items.length);assert.equal(map.terrainSamples,193*193);
  assert.deepEqual(map.start,ref.REFERENCE_MAP.start);assert.deepEqual(map.exit,ref.REFERENCE_MAP.exit);
  assert.match(map.heightGridLEFloat32Sha256,/^[a-f0-9]{64}$/);
  assert.ok(map.sceneryCount>0&&map.solidCount>0);
  assert.equal(map.spawns.filter(([kind])=>kind===region.boss).length,1);
  for(const [itemIndex,o] of map.items.entries()){
   assert.equal(o.id,itemIndex);assert.equal(o.kind,'item');
   assert.ok([o.x,o.z,o.y].every(Number.isFinite));assert.ok(Math.abs(o.x)<56&&Math.abs(o.z)<56);
  }
  assert.ok(map.samples.every(o=>Object.values(o).every(Number.isFinite)));
 }
 assert.notEqual(fixture.maps[0].heightGridLEFloat32Sha256,fixture.maps[8].heightGridLEFloat32Sha256);
 assert.notDeepEqual(fixture.maps[0].items,fixture.maps[8].items);
});

test('Same legacy mission/ability rules and exact three-dom semantic Selva traces',()=>{
 const fields=['fire','ice','pull'];
 assert.deepEqual(fixture.campaign.map(o=>o.origin),fields);
 for(const replay of fixture.campaign){
  assert.deepEqual(ref.referenceTrialPlan(0,replay.origin),['use',replay.origin,replay.origin]);
  assert.deepEqual(ref.referenceGiftOrder(replay.origin).slice(0,3),[replay.origin,...fields.filter(x=>x!==replay.origin)]);
  assert.equal(replay.difficulty,1);
  assert.equal(replay.seed,ref.REFERENCE_MAP.sampleSeed);
  assert.equal(replay.dt,ref.REFERENCE_RULES.fixedDt);
  let ticks=0,events=0;
  for(const event of replay.trace){
   const [op,a,b]=event;
   assert.ok(['aim','equip','action','tick','advance'].includes(op));
   if(op==='aim')assert.ok(Number.isFinite(a)&&Number.isFinite(b));
   if(op==='equip')assert.ok(ref.REFERENCE_SLOTS.includes(a)&&typeof b==='boolean');
   if(op==='action')assert.ok(['primary','use','jump','dash'].includes(a));
   if(op==='tick'){ticks++;assert.ok(Object.keys(a).every(k=>['x','z','run','aim','secondary','walk','look','tilt','free','primary'].includes(k)));}
   events++;
  }
  assert.equal(replay.trace.at(-1)[0],'advance');
  const checkpoints=replay.checkpoints;
  assert.equal(checkpoints[0].eventIndex,0);
  assert.deepEqual(checkpoints[0].profile.unlocked,['sword',replay.origin]);
  for(let i=1;i<checkpoints.length;i++){
   assert.ok(checkpoints[i].eventIndex>=checkpoints[i-1].eventIndex);
   assert.ok(checkpoints[i].ticks>=checkpoints[i-1].ticks);
  }
  assert.deepEqual([...new Set(checkpoints.map(x=>x.mission.completed))],[0,1,2,3,4]);
  for(const snapshot of checkpoints){
   const m=snapshot.mission;
   assert.equal(m.total,4);
   assert.deepEqual(m.pressure,ref.referenceWavePressure(m.completed,m.total));
   if(snapshot.boss)assert.equal(snapshot.boss.kind,'Fome da Loba');
  }
  assert.deepEqual([...new Set(checkpoints.filter(c=>c.boss).map(c=>c.boss.phase))],[1,2,3]);
  const final=checkpoints.at(-1);
  assert.equal(final.mode,'outro');assert.equal(final.ticks,ticks);
  assert.equal(final.mission.finished,true);assert.deepEqual(final.mission.taken,[0,1,2]);assert.ok(final.mission.dead.includes(3));
  assert.equal(replay.outcome.eventIndex,events);assert.equal(replay.outcome.chapter,1);
  assert.equal(replay.outcome.mode,'intro');assert.equal(replay.outcome.profile.deaths,0);
  assert.equal(replay.outcome.profile.memories,1);
  assert.deepEqual(replay.outcome.profile.unlocked,ref.REFERENCE_SLOTS.filter(x=>x==='sword'||ref.referenceGiftOrder(replay.origin).slice(0,2).includes(x)));
 }
 for(const i of Array.from({length:8},(_,j)=>j))assert.equal(ref.referenceTrialPlan(i).length,ref.REFERENCE_REGIONS[i].items.length);
 assert.throws(()=>ref.referenceWavePressure(5,4),RangeError);
});

test('Compact real reference movement captures turn, walk, reverse, air/land, release and guard',()=>{
 const m=fixture.movement,by=Object.fromEntries(m.checkpoints.map(c=>[c.label,c.player]));
 assert.equal(m.seed,ref.REFERENCE_MAP.sampleSeed);assert.equal(m.dt,1/60);
 assert.ok(by.walk.z<by.start.z-4);assert.ok(by.release.moving<.02);
 assert.ok(by['turn-right'].yaw>by.release.yaw+1);
 assert.ok(by.sprint.energy<100&&by.sprint.x>by['turn-right'].x);
 assert.ok(by.reverse.x<by.sprint.x&&by['jump-rise'].grounded===false&&by['jump-rise'].y>.7);
 assert.equal(by['jump-land'].grounded,true);assert.equal(by['jump-land'].y,0);
 assert.equal(by.stop.hp,100);
 assert.ok(m.checkpoints.every(c=>Object.values(c.player).filter(v=>typeof v==='number').every(Number.isFinite)));
});

test('Replay dispatcher consumes all recorded public intents with exact tick/event checkpoint indexing',()=>{
 // Dispatcher protocol test only: no mock state is accepted as gameplay
 // parity. A future real Sofia adapter provides its actual snapshots.
 for(const original of fixture.campaign){
  let index=0,ticks=0,observed=0;
  const replay=original;
  const accept=(expected,...args)=>{
   const [kind,...event]=replay.trace[index++];
   assert.equal(kind,expected);assert.deepEqual(event.slice(0,args.length),args);
   return event;
  };
  const driver={
   aim:(...args)=>accept('aim',...args),equip:id=>accept('equip',id)[1],
   action:id=>accept('action',id),
   tick:(dt,input)=>{assert.equal(dt,1/60);accept('tick',input);ticks++;},advance:()=>accept('advance'),
   snapshot:()=>({index,ticks}),
  };
  replayReference(replay,driver,(state,expected)=>{
   assert.equal(state.index,expected.eventIndex);assert.equal(state.ticks,expected.ticks);observed++;
  });
  assert.equal(index,replay.trace.length);assert.equal(observed,replay.checkpoints.length+1);
 }
});

test('The delivered production Selva snapshot is exactly the independently captured reference map',()=>{
 // Produced by the map owner; a missing asset is a real integration failure.
 const scene=JSON.parse(readFileSync(new URL('../assets/parity/selva-layout.json',import.meta.url),'utf8'));
 const canonical=fixture.maps[0];
 assert.equal(scene.source.commit,ref.REFERENCE_SOURCE.commit);
 assert.equal(scene.source.tree,ref.REFERENCE_SOURCE.tree);
 assert.equal(scene.seed,ref.REFERENCE_MAP.sampleSeed);
 assert.equal(scene.crossing,canonical.crossing);
 assert.equal(scene.extent,ref.REFERENCE_MAP.extent);
 assert.equal(scene.limit,ref.REFERENCE_MAP.limit);
 assert.equal(scene.resolution,ref.REFERENCE_MAP.resolution);
 assert.deepEqual(scene.region,ref.REFERENCE_REGIONS[0]);
 assert.deepEqual({x:scene.start.x,z:scene.start.z},canonical.start);
 assert.deepEqual({x:scene.exit.x,z:scene.exit.z},canonical.exit);
 assert.deepEqual(scene.items,canonical.items);
 assert.deepEqual(scene.star,canonical.star);
 assert.deepEqual(scene.spawns,canonical.spawns);
 assert.equal(scene.scenery.length,canonical.sceneryCount);
 assert.equal(scene.obstacles.length,canonical.solidCount);
 const terrain=Buffer.from(scene.terrain,'base64');
 assert.equal(terrain.length,canonical.terrainSamples*4);
 assert.equal(createHash('sha256').update(terrain).digest('hex'),canonical.heightGridLEFloat32Sha256);
});
