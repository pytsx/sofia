import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadlessRuntime,advanceCharacter} from '@sofia/engine';
import {createPhysicsWorld} from '@sofia/engine/physics';
import {buildLegacySelva,prepareLegacySelvaSeed} from '../src/legacy-selva.js';
import {createLegacyWorldPorts} from '../src/legacy-world-ports.js';
import {createSelvaGame} from '../src/selva-game.js';
import fixture from './fixtures/travessia-f23870a9-reference.json' with {type:'json'};

const dt=1/60,maxTicks=60*180;
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const angle=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z);

// A semantic replay of the three reference campaign outcomes, NOT the old
// engine's open-loop mouse/frame trace. It observes public mission, enemy and
// player snapshots and produces ordinary move/aim/slot/click/jump intents.
// No fixed HP, unlocked progress, flat terrain, spawn suppression, direct
// damage, coordinate writes or synthetic victory. Each movement is computed
// by the same native controller that the browser uses.
function playSelection(map,ports,reference,{seed=reference.seed,physics=null}={}){
  assert.equal(map.legacy.seed,seed);
  const game=createSelvaGame({legacy:map.legacy,...ports});
  assert.equal(game.chooseGift(reference.origin,{difficulty:reference.difficulty}),true);
  assert.deepEqual(game.snapshot().slots.filter(s=>s.available).map(s=>s.id),['sword',reference.origin]);
  let p={...map.spawn,vx:0,vz:0,heading:0},stuck=0,previousDistance=999,previousTarget;
  if(physics)physics.reset(p);
  const phases=[],lit=[],rituals=[],stages=[],deaths=[];
  let crossing=false,maxDisplacement=0,dashes=0;
  for(let i=0;i<maxTicks;i++){
    const s=game.snapshot();
    if(s.mode!=='play'){
      assert.equal(s.mode,'complete',reference.origin+' unexpectedly '+s.mode+' at '+i);
      const saved=game.save();
      assert.equal(saved.completed,true);
      assert.equal(saved.bossDefeated,true);
      assert.equal(s.exit.unlocked,true);
      assert.equal(s.mission.finished,true);
      assert.equal(s.mission.completed,4);
      assert.equal(saved.origin,reference.origin);
      assert.deepEqual(saved.lit,reference.checkpoints.findLast(c=>c.label==='exit').mission.taken);
      assert.deepEqual(lit,[0,1,2]);
      assert.deepEqual(rituals,[1,2]);
      assert.deepEqual(phases,reference.checkpoints.map(c=>c.boss?.phase).filter(Boolean));
      assert.deepEqual(stages,[0,1,2,3,4]);
      assert.equal(saved.memories,reference.outcome.profile.memories);
      assert.equal(saved.starTaken,false);
      assert.equal(deaths.length,reference.outcome.profile.deaths);
      assert.ok(s.player.hp>0&&s.player.hp<=s.player.max);
      assert.ok(distance(p,map.legacy.exit)<3.15);
      if(seed===reference.seed&&!physics)assert.ok(crossing,'native trajectory traversed the original river bridge');
      // The alternate layout can be crossed by wading as in the original.
      // Its bridge round-trip is asserted independently, not forced on combat policy.
      assert.ok(dashes>0,'Native route exercises actual directional dodge cooldown and movement');
      console.log('Selva native semantic replay:',{
        backend:physics?"Rapier":"kinematic",seed,origin:reference.origin,ticks:i,legacyTicks:seed===reference.seed?(reference.ticks??reference.outcome.ticks):null,
        hp:Number(s.player.hp.toFixed(2)),dashes,maxDisplacement:Number(maxDisplacement.toFixed(4)),lit,phases,
        memories:saved.memories,completed:saved.completed
      });
      return {saved,phases,lit,ticks:i,hp:s.player.hp};
    }
    if(stages.at(-1)!==s.mission.completed)stages.push(s.mission.completed);
    if(s.mission.completed<4)assert.equal(s.exit.unlocked,false,'Gate opened before mandatory guardian');
    const player=s.player,target=s.mission.target;
    const threats=s.enemies.filter(e=>e.hp>0&&distance(e,p)<(e.boss?20:5.8)&&ports.canSee(p,e))
      .sort((a,b)=>distance(a,p)-distance(b,p));
    // A close flanking beast is an immediate threat, even during a guardian
    // fight. Face/guard it first instead of letting its attack hit our back.
    const foe=threats.find(e=>!e.boss&&distance(e,p)<4.2)??threats.find(e=>e.boss)??threats[0];
    const goal=foe||target,d=distance(p,goal);
    // The game convention is positive yaw toward +X; PlayCanvas controller
    // convention is the opposite. Mirror only at the same adapter boundary.
    const yaw=angle(p,goal),pitch=foe
      ?Math.atan2(foe.y+(foe.boss?1.85:.8)-.2-(p.y+1.67),d)
      :Math.atan2(goal.y+1.5-(p.y+1.67),d);
    let forward=d>(foe?2.5:s.mission.stage==='farol'?1.5:1.8)?1:0;
    let strafe=0,primaryPressed=false,interactPressed=false,secondaryHeld=false,dashPressed=false;
    if(previousTarget&&distance(previousTarget,goal)<.4&&Math.abs(previousDistance-d)<.015&&forward)stuck++;
    else stuck=0;
    previousDistance=d;previousTarget=goal;
    if(stuck>12)strafe=stuck%120<60?.9:-.9;
    if(foe){
      const slot=s.slots.find(x=>x.id===reference.origin);
      if(['windup','charge','leap'].includes(foe.action)){
        game.selectSlot('sword');secondaryHeld=true;forward=d<3.8?-.65:0;
        if(foe.boss||foe.action==='leap'){
          strafe=1;forward=-.4;
          // Choose an ordinary lateral/backward dodge after velocity points
          // away from the threat. The controller must honor the game policy.
          const vx=p.vx??0,vz=p.vz??0,m=Math.hypot(vx,vz);
          const toward=m>.5&&d>.01?((foe.x-p.x)*vx+(foe.z-p.z)*vz)/(d*m):1;
          if(m>.5&&toward<.2&&player.dashCD<=0&&player.energy>=22&&d<7)dashPressed=true;
        }
      }else if(d<(reference.origin==='fire'?18:reference.origin==='ice'?5:6)&&slot.cooldown<=0&&player.mana>=slot.cost){
        game.selectSlot(reference.origin);primaryPressed=true;
      }else if(d<3.2){
        game.selectSlot('sword');primaryPressed=true;
      }
    }else if(s.mission.stage==='farol'){
      if(s.mission.completed===0&&d<2.5){interactPressed=true;forward=0;}
      else if(s.mission.completed>0&&d<4){game.selectSlot(reference.origin);primaryPressed=true;forward=0;}
    }else if(s.mission.stage==='exit'&&d<2.5){
      interactPressed=true;forward=0;
    }
    const jump=s.warnings.some(w=>w.life<.4&&w.life>.29&&distance(w,p)<w.r);
    const old=p;
    const externalVelocity=ports.currentVelocity(p,{time:s.time});
    const dash=player.movement.dashSpeed>0?player.movement.dashDirection:null;
    p=advanceCharacter(p,{forward,strafe,run:false,jump},-yaw,dt,{
      heightAt:ports.heightAt,canOccupy:ports.canOccupy,speedMultiplier:player.movement.speedMultiplier*ports.movementScale(p,{forward,strafe,yaw:-yaw,grounded:p.grounded!==false}),
      solveMovement:physics?.solveMovement??null,externalVelocity,overrideVelocity:dash?{x:dash.x*player.movement.dashSpeed,z:dash.z*player.movement.dashSpeed}:null
    });
    const displacement=distance(p,old);
    maxDisplacement=Math.max(maxDisplacement,displacement);
    assert.ok(displacement<=(Math.max(7.35,player.movement.dashSpeed)+Math.hypot(externalVelocity.x,externalVelocity.z))*dt+(physics?.solveMovement? .001:1e-7),'movement remains bounded by controller');
    if(!physics){
      assert.ok(ports.canOccupy(p.x,p.z),'actual character never traverses a solid collider');
      assert.ok(p.y+1e-7>=ports.heightAt(p.x,p.z),'character remains on or above native support');
    }else{
      assert.ok(p.x>=map.bounds.minX+.34&&p.x<=map.bounds.maxX-.34&&p.z>=map.bounds.minZ+.34&&p.z<=map.bounds.maxZ-.34,'physical capsule stays in bounds');
      // The actual capsule rests on the sampled 288-resolution physical
      // heightfield, not the center point of the 192-sample render surface.
      assert.ok(p.y+.32>=ports.heightAt(p.x,p.z),'physical feet do not fall through the authored world');
    }
    if(Math.abs(p.x)<=2.05&&Math.abs(p.z-map.legacy.crossing)<.2)crossing=true;
    game.step(dt,{position:p,yaw,pitch,actualSpeed:p.actualSpeed,velocityX:p.vx,velocityZ:p.vz,primaryPressed,interactPressed,secondaryHeld,dashPressed});
    const events=game.drainEvents();
    for(const event of events){
      // The legacy chapter has only melee beasts and the charge/warning guardian.
      // Do not fabricate a ranged enemy to exercise a later-chapter contract.
      if(event.type==='projectile')assert.notEqual(event.kind,'enemy');
      assert.notEqual(event.type,'reflection');
      if(event.type==='phase')phases.push(event.phase);
      if(event.type==='dash')dashes++;
      if(event.type==='farol')lit.push(event.id);
      if(event.type==='death'&&event.id==='player')deaths.push(event);
      if(event.type==='farol'&&event.id>0){
        assert.equal(s.mission.stage,'farol');
        assert.ok(events.some(cast=>cast.type==='cast'&&cast.id===reference.origin&&cast.targetId===event.id),'successful farol came from the selected starter ritual');
        rituals.push(event.id);
      }
    }
  }
  assert.fail(reference.origin+' did not complete within original 180-second game budget: '+JSON.stringify(game.save()));
}

test('All three canonical Selva starts complete native map, real combat, all guardian phases and exit',async()=>{
  const rt=createHeadlessRuntime(),map=buildLegacySelva(rt.app);
  try{
    assert.deepEqual(await map.ready,[]);
    const ports=createLegacyWorldPorts(map);
    for(const reference of fixture.campaign)playSelection(map,ports,reference);
  }finally{map.destroy();rt.dispose();}
});

// Alternate layout has an exact independent geometry oracle, not a captured
// original alternate combat trace. Apply the same semantic completion goals
// and ordinary inputs on the actual alternate native world.
test('Alternate baked Selva seed completes real map and combat with all three origins',async()=>{
  await prepareLegacySelvaSeed(234891);
  const rt=createHeadlessRuntime(),map=buildLegacySelva(rt.app,{seed:234891});
  try{
    assert.deepEqual(await map.ready,[]);
    const ports=createLegacyWorldPorts(map);
    for(const reference of fixture.campaign)playSelection(map,ports,reference,{seed:234891});
  }finally{map.destroy();rt.dispose();}
});

test('Experimental physical solver completes both Selva maps and all three origins',async()=>{
 for(const seed of [234890,234891]){
  await prepareLegacySelvaSeed(seed);
  const rt=createHeadlessRuntime(),map=buildLegacySelva(rt.app,{seed});
  const physics=await createPhysicsWorld({heightAt:map.heightAt,bounds:map.bounds,solids:map.colliders,spawn:map.spawn});
  try{for(const reference of fixture.campaign)playSelection(map,createLegacyWorldPorts(map),reference,{seed,physics});}
  finally{physics.dispose();map.destroy();rt.dispose();}
 }
});
