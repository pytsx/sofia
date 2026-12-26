// Offline fixture exporter for user-owned Travessia content. No old runtime
// is installed, imported or bundled by Sofia. Run only against a verified,
// already-built clean reference checkout. The subprocess imports it for tests.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(process.argv[2]||'');
const commit='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const tree='93ac049d7f614efd02f914067018a72319b0cbe2';
if(!process.argv[2])throw Error('Usage: node .../export-legacy-reference.mjs /absolute/Travessia');
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
if(git('rev-parse','HEAD^{tree}')!==tree || git('status','--porcelain','--untracked-files=no'))
 throw Error('Reference checkout must match exact canonical tree and have no tracked edits');
const here=dirname(fileURLToPath(import.meta.url)), game=resolve(here,'..');
const extraction=String.raw`
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {prepareCharacters} from '@travessia/engine/character-controller';
import {regions,names,marks,layout,start,stars,exit,angle,dist,blocked} from './games/divina-comedia/src/mundo.js';
import {limit,extent,resolution} from './games/divina-comedia/src/relevo.js';
import {gifts,slots,starters,unlockChapters} from './games/divina-comedia/src/dons.js';
import {guardians} from './games/divina-comedia/src/guardioes.js';
import {waveCapacity} from './games/divina-comedia/src/missao.js';
import {fresh} from './games/divina-comedia/src/memoria.js';
import {Game} from './games/divina-comedia/src/jogo.js';
const seeds=Array.from({length:8},(_,i)=>234890+i);
const hash=b=>createHash('sha256').update(b).digest('hex');
const sourceFiles=['mundo','relevo','dons','guardioes','duelo','missao','provas','memoria','jogo','main','render'].map(k=>'games/divina-comedia/src/'+k+'.js').concat(['games/divina-comedia/tests/travessia.test.mjs','engine/src/player.js','engine/src/look.js','engine/src/abilities.js','engine/src/character-controller.js','engine/src/terrain.js','engine/src/physics.js','engine/src/gestures.js','engine/src/humans.js']);
const sourceHashes=Object.fromEntries(sourceFiles.map(p=>[p,hash(readFileSync(p))]));
function mapSummary(i,seed){
 const m=layout(i,seed),f=m.field;
 const bytes=Buffer.alloc(f.heights.length*4);
 f.heights.forEach((v,k)=>bytes.writeFloatLE(v,4*k));
 const samples=[[0,start],[0,exit.z],[0,f.crossing],[0,f.crossing-8],[0,f.crossing+8],
  [-10,0],[10,0],[-37,12],[29,-19],[1.99,f.crossing+3],[2.5,f.crossing+3],
  ...m.items.map(o=>[o.x,o.z]),[m.star.x,m.star.z]]
  .map(([x,z])=>({x,z,bed:f.bed(x,z),height:f.height(x,z),depth:f.depth(x,z),pace:f.pace(x,z)}));
 return {chapter:i,seed,title:regions[i].name,crossing:f.crossing,start:{x:0,z:start},exit,
  items:m.items.map(o=>({...o,y:f.height(o.x,o.z)})),star:{...m.star,y:f.height(m.star.x,m.star.z)},
  spawns:m.spawns,stranger:m.stranger??null,sceneryCount:m.scenery.length,solidCount:m.obstacles.length,
  terrainSamples:f.heights.length,heightGridLEFloat32Sha256:hash(bytes),samples};
}
const summaries=seeds.map((seed,i)=>mapSummary(i,seed));
summaries.push(mapSummary(0,234891));
await prepareCharacters();
const dt=1/60, round=n=>Number.isFinite(n)?Number(n.toFixed(8)):null;
function checkpoint(g,iteration,ticks,label,eventIndex){
 const p=g.p,b=g.boss;
 return {iteration,ticks,eventIndex,label,mode:g.mode,time:round(g.time),chapter:g.i,
  player:{x:round(p.x),z:round(p.z),y:round(p.y),support:round(p.support),yaw:round(p.yaw),pitch:round(p.pitch),eye:round(g.eye(p)),moving:round(p.moving),grounded:p.grounded??null,hp:round(p.hp),mana:round(p.mana),energy:round(p.energy),slot:p.equipped},
  mission:{completed:g.mission.completed,total:g.mission.steps.length,finished:g.mission.finished,
   taken:[...g.level.taken],bossId:g.mission.bossId,dead:[...g.level.dead],
   current:g.target?.kind??null,pressure:g.mission.pressure??null},
  boss:b?{kind:b.kind,hp:round(b.hp),phase:b.phase??null,id:b.id}:null,
  profile:{kills:g.data.kills,assists:g.data.assists,deaths:g.data.deaths,blades:g.data.blades,spells:g.data.spells,parries:g.data.parries,
   stars:[...g.data.stars],choices:{...g.data.choices},unlocked:slots.filter(s=>s==='sword'||g.book.rank(s)),
   memories:g.data.gifts?.points??0}};
}
// Source test/travessia.test.mjs uses target-aware aim and real game
// actions/ticks. Capture its first chapter only; not a physical mouse replay.
// Every aim is a logical camera heading, never a position or damage mutation.
function selva(origin){
 const s=fresh('Parity Fixture');s.origin=origin;s.seeds=Object.fromEntries(seeds.map((seed,i)=>[i,seed]));
 const g=new Game(s);g.mode='play'; // skip the authored intro, not a mission event
 let ticks=0,last='',stuck=0,prev=999,signature='',iteration=0;
 const trace=[],checkpoints=[checkpoint(g,0,0,'start',0)];
 const push=(kind,...args)=>trace.push([kind,...args]);
 const strike=id=>{
  if(id==='use'){push('action','use');g.action('use');return;}
  const ok=g.equip(id);push('equip',id,ok);
  if(ok){push('action','primary');g.action('primary');}
 };
 const advance=input=>{push('tick',input);g.tick(dt,input);ticks++;};
 try{
  for(iteration=0;iteration<60*180;iteration++){
   if(g.mode==='outro')break;
   if(g.mode!=='play')throw Error('Reference died or entered unexpected state: '+origin+' '+g.mode);
   const p=g.p,foe=g.boss&&dist(p,g.boss)<19&&!blocked(g.obstacles,p,g.boss)
    ?g.boss:g.nearest(g.alive.filter(m=>dist(p,m)<6&&!blocked(g.obstacles,p,m)));
   const goal=foe||g.target,d=dist(p,goal);
   p.yaw=angle(p,goal);p.pitch=foe?Math.atan2(g.eye(foe)-.2-g.eye(p),d):0;
   push('aim',p.yaw,p.pitch);
   if(p.hp<60)strike('heal');
   if(g.warnings.some(w=>w.life<.4&&w.life>.29&&dist(w,p)<w.r)){push('action','jump');g.action('jump');}
   if(foe){
    if(d<5&&p.mana>55)strike('ice');
    if(d<3.1)strike('sword');else if(d<19)strike('fire');
   }else if(goal.kind==='item'&&d<2.5){
    strike(goal.id?origin:'use');advance({});
    observe();continue;
   }else if(d<2.25&&g.interact()?.o===goal){
    push('action','use');g.action('use');observe();continue;
   }
   if(last===goal&&Math.abs(prev-d)<.02)stuck++;else stuck=0;
   prev=d;last=goal;
   advance({z:d>(foe?2.25:1.2)?1:0,x:stuck>14?.9:0});
   observe();
  }
  if(g.mode!=='outro')throw Error('Canonical Selva not completed for '+origin+' '+g.goal);
  checkpoints.push(checkpoint(g,iteration,ticks,'exit',trace.length));
  push('advance');g.advance();
  const outcome=checkpoint(g,iteration,ticks,'next-region',trace.length);
  return {origin,difficulty:s.difficulty,dt,startChapter:0,seed:seeds[0],trace,checkpoints,outcome};
 }finally{g.disposeMotion();}
 function observe(){
  const next=[g.mission.completed,g.boss?.phase??0,g.mode].join('/');
  if(next!==signature){signature=next;checkpoints.push(checkpoint(g,iteration,ticks,'state-change',trace.length));}
 }
}
// A separate compact movement/camera trace in campaign, no teleports.
// Game.tick consumes logical inputs; pointer-lock/DOM tests belong to P0 C.
function movement(){
 const s=fresh('Reference Motion');s.origin='fire';s.seeds=Object.fromEntries(seeds.map((seed,i)=>[i,seed]));
 const g=new Game(s);g.mode='play';const trace=[],checkpoints=[checkpoint(g,0,0,'start',0)];
 let ticks=0;
 const run=(label,count,input,action)=>{
   if(action){g.action(action);trace.push({action});}
   trace.push({ticks:count,input});for(let i=0;i<count;i++){g.tick(dt,input);ticks++;}
   checkpoints.push(checkpoint(g,ticks,ticks,label,trace.length));
 };
 try{
  run('walk',60,{z:1});run('release',30,{});run('turn-right',30,{look:1});
  run('sprint',40,{z:1,run:true});run('reverse',30,{z:-1});
  run('jump-rise',12,{},'jump');run('jump-land',70,{});
  run('guard',15,{secondary:true});run('stop',30,{});
  return {dt,seed:seeds[0],origin:'fire',difficulty:s.difficulty,trace,checkpoints};
 }finally{g.disposeMotion();}
}
process.stdout.write(JSON.stringify({facts:{regions,names,marks,stars,gifts,slots,starters,unlockChapters,guardians,waveCapacity,limit,extent,resolution,seeds,start,exit},sourceHashes,maps:summaries,movement:movement(),campaign:starters.map(selva)}));
`;
const raw=execFileSync(process.execPath,['--input-type=module','--eval',extraction],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
const ref=JSON.parse(raw),facts=ref.facts;
const fmt=data=>JSON.stringify(data,null,2);
const referenceSource={repository:'https://github.com/pytsx/Travessia',commit,tree};
const map={limit:facts.limit,extent:facts.extent,resolution:facts.resolution,start:{x:0,z:facts.start},exit:facts.exit,
 sampleSeed:facts.seeds[0],alternativeSeed:234891,physics:{resolution:288,extent:72,bounds:{x:56,z:56},maxStep:.42,acceleration:16,jumpSpeed:5.9,splitSupport:true}};
const waves={capacity:facts.waveCapacity,initialDelay:3,minInterval:4,maxInterval:12,initialCap:2,initialWave:1,maxWave:3,advanceDelay:1.25,retryDelay:.75,despawnDistance:39,seedXor:0x413d72};
const rules={fixedDt:1/60,motion:{walkSpeed:4.75,sprintSpeed:7.35,guardSpeed:2.32,eyeHeight:1.67,aimMultiplier:.53,slowMultiplier:.49,chillMultiplier:.58,
 jumpSpeed:5.9,dashSpeed:23,dashSeconds:.19,dashEnergy:22,dashCooldown:.79,dashCooldownSilent:.58},
 camera:{mouseRadiansPerUnit:.0023,pitchMin:-1.49,pitchMax:1.49,bobMax:.038,eyeHeightResponse:20,aimGain:.46,zoomFovDelta:16},
 combat:{chargeSeconds:.85,chargeMultiplier:1.6,initialMana:100,initialEnergy:100,initialHP:100,starHP:4,
 sword:{range:2.85,cone:.96,damage:34,comboDamage:55,wind:.39,cooldown:.4,finisherCooldown:.56},
 guard:{cone:1.48,perfectWindow:.33,ordinaryEnergyCost:19,freezeNormal:1.05,freezePerfect:2.2,freezeBoss:.65},
 manaRegen:6.7,energySprint:-10,energyGuard:2,energyIdle:21},
 trial:{iceSeconds:6,markSeconds:2,markMana:25,markEnergy:40,memoryFollowSpeed:4.6,memoryMaxGap:6,circleSeconds:1.65,circleRange:14,circleCone:.12}};
const control={move:['KeyW','KeyA','KeyS','KeyD'],run:['ShiftLeft','ShiftRight'],jump:['Space'],dash:['KeyC','ControlLeft'],interact:['KeyE'],
 primary:['MouseLeft'],secondary:['MouseRight'],slot:['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Wheel'],
 aim:['KeyZ'],slow:['KeyT'],freeLook:['KeyL'],view:['KeyV'],book:['KeyU'],map:['Tab'],atlas:['KeyM'],pause:['Escape','KeyP'],skipScene:['Space','Enter']};
const lines=[`// Generated from verified Travessia reference tree. Neutral authored data only.
 // No Travessia package, renderer, controller or asset is imported at runtime.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freeze);Object.freeze(value);}
 return value;
};`];
for(const [name,data] of Object.entries({REFERENCE_SOURCE:referenceSource,REFERENCE_SHA:commit,REFERENCE_VERSION:1,REFERENCE_SEEDS:facts.seeds,REFERENCE_MAP:map,
 REFERENCE_REGIONS:facts.regions,REFERENCE_STARS:facts.stars,REFERENCE_NAMES:facts.names,REFERENCE_MARKS:facts.marks,REFERENCE_GIFTS:facts.gifts,
 REFERENCE_SLOTS:facts.slots,REFERENCE_STARTERS:facts.starters,REFERENCE_UNLOCK_CHAPTERS:facts.unlockChapters,REFERENCE_GUARDIANS:facts.guardians,
 REFERENCE_RULES:rules,REFERENCE_WAVES:waves,REFERENCE_CONTROLS:control})){
 lines.push('export const '+name+'='+((data&&typeof data==='object')?'freeze('+fmt(data)+')':fmt(data))+';');
}
lines.push(`
// Deliberately game-specific pure policies, not implementations of movement,
// combat or rendering. Consumers use the authored constants rather than
// duplicate tables; the actual effects remain in their owner systems.
export function referenceGiftOrder(origin='fire'){
 if(!REFERENCE_STARTERS.includes(origin))origin='fire';
 return [origin,...REFERENCE_STARTERS.filter(x=>x!==origin),'heal','bolt','ward','gust','drain'];
}
export function referenceWavePressure(completed,total){
 if(!Number.isInteger(completed)||!Number.isInteger(total)||total<2||completed<0||completed>total)
  throw new RangeError('Invalid mission progress');
 if(completed===total)return null;
 const progress=completed/(total-1);
 return {cap:Math.min(REFERENCE_WAVES.capacity,2+completed),wave:1+Math.floor(2*progress),interval:12-8*progress};
}
export function referenceTrialPlan(chapter,origin='fire'){
 if(!Number.isInteger(chapter)||chapter<0||chapter>=REFERENCE_REGIONS.length)throw new RangeError('Unknown reference chapter');
 if(!REFERENCE_STARTERS.includes(origin))throw new RangeError('Invalid initial gift');
 if(chapter===0)return ['use',origin,origin];
 if(chapter===1)return ['sail','sail','sail'];
 if(chapter===2)return ['pull','pull','pull'];
 if(chapter===3)return ['ice+sword','ice+sword','ice+sword'];
 if(chapter===4)return ['guard','mana','aim','dash','energy','jump','guard-or-ward'];
 if(chapter===5)return ['use','memory+heal'];
 if(chapter===6)return ['fire','ice','pull','ward'];
 return ['contemplate','contemplate','contemplate'];
}
`);
writeFileSync(resolve(game,'src/legacy-reference.js'),lines.join('\n'));
const data={version:1,source:referenceSource,sourceHashes:ref.sourceHashes,factsHash:createHash('sha256').update(JSON.stringify(facts)).digest('hex'),maps:ref.maps,movement:ref.movement,campaign:ref.campaign};
writeFileSync(resolve(game,'test/fixtures/travessia-f23870a9-reference.json'),JSON.stringify(data)+'\n');
console.log('Verified source tree',tree,'· maps',ref.maps.length,'· Selva replays',ref.campaign.map(c=>[c.origin,c.trace.length,c.outcome.mode]));
