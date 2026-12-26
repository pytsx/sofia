import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSelvaGame,selvaSpacingOffset} from '../src/selva-game.js';

const ref=JSON.parse(readFileSync(new URL('./fixtures/travessia-f23870a9-reference.json',import.meta.url),'utf8'));
const map=ref.maps.find(m=>m.chapter===0&&m.seed===234890),flat=p=>({...p,y:0});
const legacy={...map,items:map.items.map(flat),start:flat(map.start),exit:flat(map.exit),star:flat(map.star)};
const dt=1/60;
const arena=(options={})=>createSelvaGame({legacy,heightAt:()=>0,canOccupy:(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=56,canSee:()=>true,...options});
const step=(game,n,input)=>{for(let i=0;i<n;i++)game.step(dt,input)};
const firstEnemy=game=>game.snapshot().enemies.find(e=>e.hp>0);

test('dodge uses the observed strafe/backward velocity, locks direction, and falls back to aim at rest',()=>{
  const moving=arena({canSpawn:()=>false});moving.chooseGift('fire');
  moving.step(dt,{yaw:0,velocityX:3,velocityZ:4,dashPressed:true});
  assert.deepEqual(moving.snapshot().player.movement.dashDirection,{x:.6,z:.8});
  assert.equal(moving.snapshot().player.movement.dashSpeed,23);
  moving.step(dt,{yaw:Math.PI,velocityX:-4,velocityZ:0,dashPressed:true});
  assert.deepEqual(moving.snapshot().player.movement.dashDirection,{x:.6,z:.8},'One dash cannot turn or spend again while on cooldown');
  const stationary=arena({canSpawn:()=>false});stationary.chooseGift('fire');
  stationary.step(dt,{yaw:0,velocityX:0,velocityZ:.5,dashPressed:true});
  assert.deepEqual(stationary.snapshot().player.movement.dashDirection,{x:0,z:-1});
});

test('actual clear Selva pursuit takes alternating flank direction rather than a direct pile-on',()=>{
  const game=arena();game.chooseGift('fire');step(game,183,{position:legacy.start});
  let before;
  for(let i=0;i<100;i++){
    const e=firstEnemy(game),d=e&&Math.hypot(legacy.start.x-e.x,legacy.start.z-e.z);
    if(e?.action==='walk'&&d>3&&d<11){before=e;break}
    game.step(dt,{position:legacy.start});
  }
  assert.ok(before,'Seeded onça enters original clear 3–11m flank interval');
  game.step(dt,{position:legacy.start});
  const after=game.snapshot().enemies.find(e=>e.id===before.id);
  const dx=legacy.start.x-before.x,dz=legacy.start.z-before.z,d=Math.hypot(dx,dz);
  const mx=after.x-before.x,mz=after.z-before.z,lateral=(mx*dz-mz*dx)/d;
  assert.ok(lateral>.005,'Even-ID flank makes real lateral progress; old straight pursuit was zero');
  assert.ok(Math.hypot(mx,mz)<=3.8*dt+1e-9,'No speed buff or teleport');
});

test('original soft pair/player spacing uses authored radii and native occupancy, never a position teleport',()=>{
  const offset=selvaSpacingOffset({x:.3,z:0,r:.43},{x:0,z:0,r:.38});
  assert.ok(Math.abs(offset.x-.28)<1e-10);
  assert.equal(offset.z,0);
  assert.deepEqual(selvaSpacingOffset({x:1.1,z:0,r:.43},{x:0,z:0,r:.38}),{x:0,z:0});
  for(const blocked of [false,true]){
    let wall=false;
    const game=arena({canOccupy:()=>!wall,canSpawn:()=>true});game.chooseGift('fire');step(game,183,{position:legacy.start});
    const e=firstEnemy(game),position={x:e.x+.2,y:0,z:e.z};
    wall=blocked;game.step(dt,{position,yaw:0});
    const next=game.snapshot().enemies.find(o=>o.id===e.id),gap=Math.hypot(next.x-position.x,next.z-position.z);
    assert.ok(Math.abs(gap-(blocked ? .2 : .52))<1e-7,blocked?'Native solid refuses correction':'Actual enemy backs out by legacy 40% of overlap');
  }
});

test('Geada interrupts a real in-progress lunge; expired freeze cannot revive the stale attack',()=>{
  // Isolate the beast's timing from guide damage; normal native campaign
  // tests retain the true terrain, collisions and guide behavior.
  const game=arena({canSee:a=>a.kind!=='Virgílio'});game.chooseGift('ice');step(game,183,{position:legacy.start});
  let enemy,pose;
  for(let i=0;i<300;i++){
    const e=firstEnemy(game);assert.ok(e);
    pose={position:{x:e.x,y:0,z:e.z+4},yaw:0};
    if(e.action==='leap'){enemy=e;break}
    game.step(dt,pose);
  }
  assert.ok(enemy,'Actual onça began its original windup and lunge');
  game.selectSlot('ice');game.step(dt,{...pose,primaryPressed:true});
  assert.equal(game.snapshot().enemies.find(e=>e.id===enemy.id).frozen,true);
  let thawed=false;
  for(let i=0;i<220;i++){
    game.step(dt,pose);
    const target=game.snapshot().enemies.find(e=>e.id===enemy.id);
    assert.ok(target&&target.hp>0);
    if(!target.frozen){
      thawed=true;
      assert.notEqual(target.action,'leap','No stale lunge after stun; next attack must anticipate anew');
    }
  }
  assert.ok(thawed,'Reached the original 2.7-second freeze expiry');
});
