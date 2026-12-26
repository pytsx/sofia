import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createSelvaGame,selvaGifts,selvaSlots,resolveSelvaGuard,reflectSelvaProjectile,validateSelvaCheckpoint} from '../src/selva-game.js'
import {REFERENCE_GIFTS,REFERENCE_SLOTS,REFERENCE_RULES} from '../src/legacy-reference.js'

const ref=JSON.parse(readFileSync(new URL('./fixtures/travessia-f23870a9-reference.json',import.meta.url),'utf8'))
const map=ref.maps.find(m=>m.chapter===0&&m.seed===234890)
const flat=p=>({...p,y:0})
// Exact authored landmark X/Z and IDs, an explicitly planar test surface.
// Native PlayCanvas movement/terrain are outside these game-rule tests.
const legacy={...map,items:map.items.map(flat),start:flat(map.start),exit:flat(map.exit),star:flat(map.star)}
const dt=REFERENCE_RULES.fixedDt
const at=(o,d=5)=>({position:{x:o.x,y:o.y,z:o.z+d},yaw:0,pitch:-.03})
const arena=(options={})=>createSelvaGame({legacy,heightAt:()=>0,canOccupy:(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=56,canSee:()=>true,...options})
const step=(game,n,input={})=>{for(let i=0;i<n;i++)game.step(dt,input)}
const press=(game,input)=>game.step(dt,input)
function first(game,origin,difficulty=1){
  assert.ok(game.chooseGift(origin,{difficulty}))
  press(game,{...at(legacy.items[0],0),interactPressed:true})
  assert.deepEqual(game.save().lit,[0])
}
function torches(game,origin,{star=true}={}){
  first(game,origin)
  if(star){
    assert.ok(game.improveGift(origin))
    press(game,{...at(legacy.star,0),interactPressed:true})
    assert.ok(game.improveGift(origin));assert.equal(game.save().rank,3)
  }
  assert.ok(game.selectSlot(origin))
  press(game,{...at(legacy.items[1]),primaryPressed:true})
  assert.deepEqual(game.save().lit,[0,1])
  step(game,Math.ceil((selvaGifts[origin].ranks[game.save().rank-1].cooldown+.03)*60),at(legacy.items[2]))
  press(game,{...at(legacy.items[2]),primaryPressed:true})
  assert.deepEqual(game.save().lit,[0,1,2])
}

test('canonical starter slots, first interaction, blocked future gifts and exact checkpoint memory rules',()=>{
  assert.equal(selvaGifts,REFERENCE_GIFTS)
  assert.equal(selvaSlots,REFERENCE_SLOTS)
  for(const origin of ['fire','ice','pull']){
    const game=arena({canSpawn:()=>false})
    assert.equal(game.snapshot().mode,'choose')
    assert.equal(game.chooseGift('ward'),false)
    assert.ok(game.chooseGift(origin,{difficulty:.57}))
    assert.equal(game.chooseGift(origin),false)
    assert.deepEqual(game.snapshot().slots.filter(s=>s.available).map(s=>s.id),['sword',origin])
    assert.equal(game.snapshot().player.activeSlot,'sword')
    assert.equal(game.selectSlot('ward'),false)
    assert.ok(game.cycleSlot(1))
    assert.equal(game.snapshot().player.activeSlot,origin)
    assert.ok(game.cycleSlot(1))
    assert.equal(game.snapshot().player.activeSlot,'sword')
    press(game,{...at(legacy.items[1],0),interactPressed:true})
    assert.deepEqual(game.save().lit,[],'Out-of-order landmark never advances mission')
    press(game,{...at(legacy.items[0],0),interactPressed:true})
    assert.deepEqual(game.save().lit,[0]);assert.equal(game.save().memories,1)
    assert.ok(game.improveGift(origin));assert.equal(game.save().rank,2);assert.equal(game.save().memories,0)
    assert.equal(game.improveGift(origin),false)
    press(game,{...at(legacy.star,0),interactPressed:true})
    assert.equal(game.snapshot().player.max,104)
    assert.ok(game.improveGift(origin));assert.equal(game.save().rank,3)
    const saved=game.save()
    assert.deepEqual(validateSelvaCheckpoint(saved,legacy),saved)
    for(const changed of [{lit:[1]},{bossDefeated:true},{completed:true},{memories:9},{rank:4},{difficulty:.72}])
      assert.equal(validateSelvaCheckpoint({...saved,...changed},legacy),null)
    const restored=arena({initial:saved,canSpawn:()=>false})
    assert.deepEqual(restored.save(),saved)
    assert.equal(restored.snapshot().player.hp,104)
    assert.deepEqual(restored.snapshot().enemies,[])
    press(restored,{...at(legacy.items[0],0),interactPressed:true})
    assert.equal(restored.save().memories,0,'Persisted rewards are not duplicated')
  }
})

test('right click charge is 0.85 s, cancellation/slot switch costs nothing, one heavy cast per held press',()=>{
  const game=arena({canSpawn:()=>false})
  game.chooseGift('fire');game.selectSlot(2);game.drainEvents()
  step(game,49,{secondaryHeld:true})
  assert.ok(game.snapshot().player.charge>0)
  assert.equal(game.snapshot().projectiles.length,0)
  press(game,{secondaryHeld:false})
  assert.equal(game.snapshot().player.charge,0)
  assert.equal(game.snapshot().player.mana,100)
  step(game,25,{secondaryHeld:true})
  press(game,{slot:1,secondaryHeld:true});press(game,{slot:2,secondaryHeld:true})
  step(game,52,{secondaryHeld:true})
  assert.equal(game.snapshot().player.mana,100)
  assert.equal(game.drainEvents().filter(e=>e.type==='cast').length,0)
  press(game,{secondaryHeld:false})
  step(game,51,{secondaryHeld:true})
  const cast=game.drainEvents().find(e=>e.type==='cast')
  assert.equal(cast.id,'fire');assert.equal(cast.heavy,true)
  assert.ok(game.snapshot().player.mana>=80&&game.snapshot().player.mana<81)
  assert.ok(game.snapshot().slots.find(s=>s.id==='fire').cooldown>.63)
  step(game,90,{secondaryHeld:true})
  assert.equal(game.drainEvents().filter(e=>e.type==='cast').length,0)
})

test('primary gift uses exact costs, fails closed when pulled target/visibility absent and cooldown is active',()=>{
  const fire=arena({canSpawn:()=>false});fire.chooseGift('fire');fire.selectSlot('fire')
  press(fire,{primaryPressed:true})
  assert.equal(fire.snapshot().player.mana,88)
  assert.equal(fire.snapshot().projectiles.length,1)
  assert.equal(fire.snapshot().slots.find(s=>s.id==='fire').cooldown,.4)
  press(fire,{primaryPressed:true})
  assert.equal(fire.drainEvents().filter(e=>e.type==='cast').length,1)
  const ice=arena({canSpawn:()=>false});ice.chooseGift('ice');ice.selectSlot('ice')
  press(ice,{primaryPressed:true})
  assert.equal(ice.snapshot().player.mana,71)
  assert.ok(ice.drainEvents().some(e=>e.type==='nova'&&e.radius===7))
  const pull=arena({canSpawn:()=>false});pull.chooseGift('pull');pull.selectSlot('pull')
  press(pull,{primaryPressed:true})
  assert.equal(pull.snapshot().player.mana,100)
  assert.equal(pull.snapshot().slots.find(s=>s.id==='pull').cooldown,0)
  const blocked=arena({canSpawn:()=>false,canSee:()=>false});blocked.chooseGift('pull')
  press(blocked,{...at(legacy.items[0],0),interactPressed:true})
  assert.deepEqual(blocked.save().lit,[])
})

test('pause freezes time, waves are bounded, spawn port respected, directional guard and dash policy',()=>{
  const game=arena();game.chooseGift('fire')
  step(game,120,{position:legacy.start})
  assert.equal(game.snapshot().enemies.length,0)
  game.pause(true);const before=game.snapshot()
  step(game,600,{position:legacy.start})
  assert.deepEqual(game.snapshot(),before)
  game.pause(false);step(game,65,{position:legacy.start})
  assert.ok(game.snapshot().enemies.length>0)
  assert.ok(game.snapshot().enemies.length<=2)
  assert.equal(game.snapshot().enemies[0].kind,'onça')
  assert.equal(game.snapshot().enemies[0].max,56)
  press(game,{dashPressed:true})
  assert.equal(game.snapshot().player.movement.dashSpeed,23)
  assert.ok(game.snapshot().player.energy<79)
  assert.ok(game.snapshot().player.dashCD>.7)
  step(game,13)
  assert.equal(game.snapshot().player.movement.dashSpeed,0)
  const denied=arena({canSpawn:()=>false});denied.chooseGift('fire');step(denied,600)
  assert.deepEqual(denied.snapshot().enemies,[])
  const p={x:0,y:0,z:0},front={x:0,y:0,z:-1},back={x:0,y:0,z:1}
  const guard={guard:.1,shield:true,dash:0,hurt:0,yaw:0,position:p}
  assert.equal(resolveSelvaGuard({...guard,origin:front}),'parry')
  assert.equal(resolveSelvaGuard({...guard,origin:front,guard:.5}),'block')
  assert.equal(resolveSelvaGuard({...guard,origin:back}),'hit')
  assert.equal(resolveSelvaGuard({...guard,origin:front,area:true}),'hit')
  assert.equal(resolveSelvaGuard({...guard,origin:back,dash:.1}),'evaded')
})

// Travessia f23870a9 jogo.js:668–692, 761–782: a frontal perfect
// guard (<.33 s) reuses an intercepted enemy shot with its existing damage,
// converts it to ice, and retargets the source at 23 m/s for 3.5 seconds.
// This is an isolated return contract, NOT a playable hostile-shot scenario:
// the original Selva uses no arauto and Fome da Loba has its Guardian spec.
test('latent hostile projectile return requires perfect frontal guard and starts at resolved contact',()=>{
  const position={x:0,y:0,z:0},source={x:0,y:1.1,z:-5}
  const guard={guard:.32,shield:true,dash:0,hurt:0,yaw:0,position,origin:source}
  const shot={id:7,kind:'enemy',source:3,damage:13,life:.8,x:0,y:1.2,z:-.9,vx:0,vy:0,vz:9}
  const contact={x:0,y:1.2,z:-.75}
  const returned=reflectSelvaProjectile(shot,contact,source,resolveSelvaGuard(guard))
  assert.equal(returned.id,shot.id)
  assert.equal(returned.damage,shot.damage)
  assert.equal(returned.kind,'ice')
  assert.equal(returned.source,'player')
  assert.equal(returned.life,3.5)
  assert.deepEqual({x:returned.x,y:returned.y,z:returned.z},contact)
  assert.ok(Math.abs(Math.hypot(returned.vx,returned.vy,returned.vz)-23)<1e-9)
  assert.ok(returned.vz<0&&returned.vy<0)
  assert.equal(shot.kind,'enemy');assert.equal(shot.z,-.9)
  for(const change of [{guard:.33},{origin:{...source,z:5}},{area:true},{dash:.1},{hurt:.17},{shield:false}]){
    assert.equal(reflectSelvaProjectile(shot,contact,source,resolveSelvaGuard({...guard,...change})),null)
  }
  assert.equal(reflectSelvaProjectile({...shot,kind:'holy'},contact,source,'parry'),null)
  assert.equal(reflectSelvaProjectile(shot,contact,null,'parry'),null)
})

test('actual melee anticipation produces frontal glacial parry; rear exposure takes damage',()=>{
  function encounter(front){
    const game=arena();game.chooseGift('fire');step(game,183,{position:legacy.start})
    let firstWind=-1
    for(let i=0;i<240;i++){
      const e=game.snapshot().enemies.find(e=>e.hp>0)
      assert.ok(e)
      if(e.action==='windup'&&firstWind<0)firstWind=i
      const position={x:e.x,y:0,z:e.z+1.6},yaw=front?0:Math.PI
      press(game,{position,yaw,secondaryHeld:firstWind>=0&&i-firstWind>=20})
      const events=game.drainEvents()
      if(events.some(e=>e.type==='block'||(e.type==='damage'&&e.id==='player')))return {state:game.snapshot(),events}
    }
    assert.fail('Expected actual enemy melee outcome')
  }
  const front=encounter(true),back=encounter(false)
  assert.equal(front.state.player.hp,100)
  assert.ok(front.state.enemies[0].frozen&&front.events.some(e=>e.type==='parry'))
  assert.equal(front.state.stats.parries,1,'perfect frontal guard is counted once')
  assert.equal(back.state.stats.parries,0,'rear damage is not counted as a parry')
  assert.equal(back.state.player.hp,89)
  assert.equal(back.state.enemies[0].frozen,false)
})

test('Laço stuns/pulls the actual enemy and sword return exposes a 1.6 multiplier',()=>{
  const game=arena();game.chooseGift('pull');step(game,183,{position:legacy.start})
  const enemy=game.snapshot().enemies[0],position={x:enemy.x,y:0,z:enemy.z+4}
  game.selectSlot('pull')
  press(game,{position,yaw:0,pitch:-.2,primaryPressed:true})
  const pulled=game.snapshot().enemies.find(e=>e.id===enemy.id)
  assert.ok(pulled.hp<enemy.hp&&pulled.stun>0)
  step(game,12,{position,yaw:0})
  game.selectSlot('sword')
  press(game,{position,yaw:0,primaryPressed:true})
  const events=game.drainEvents()
  assert.ok(events.some(e=>e.type==='toast'&&e.message.includes('Corte de retorno')))
  assert.ok(events.some(e=>e.type==='damage'&&e.id===enemy.id&&e.kind==='sword'))
  // Boss health avoids clipping the measured combo damage at a weak mob's HP.
  const bossGame=arena()
  torches(bossGame,'pull',{star:false})
  step(bossGame,130,{position:legacy.start,yaw:0,pitch:0})
  const b=bossGame.snapshot().enemies.find(e=>e.boss)
  const pose={position:{x:b.x,y:0,z:b.z+2},yaw:0,pitch:0}
  bossGame.selectSlot('pull');press(bossGame,{...pose,primaryPressed:true})
  bossGame.selectSlot('sword');press(bossGame,{...pose,primaryPressed:true})
  const comboEvents=bossGame.drainEvents()
  assert.ok(comboEvents.some(e=>e.type==='cast'&&e.id==='pull'&&e.targetId===3))
  const hit=comboEvents.find(e=>e.type==='damage'&&e.id===3&&e.kind==='sword')
  assert.ok(hit)
  assert.ok(Math.abs(hit.amount-34*1.6)<1e-8,'Exact rank-one return-cut multiplier')
})

test('all three starter routes match canonical Selva stage transitions, wolf phases, avoidance and exit',()=>{
  for(const origin of ['fire','ice','pull']){
    function replay(){
      const game=arena()
      torches(game,origin)
      assert.equal(game.snapshot().mission.stage,'boss')
      const guardian=game.snapshot().enemies.find(e=>e.boss)
      assert.equal(guardian.id,3);assert.equal(guardian.max,570)
      assert.equal(game.snapshot().exit.unlocked,false)
      const phases=[],events=[]
      game.selectSlot('sword')
      for(let i=0;i<3600&&game.snapshot().mode==='play'&&!game.snapshot().mission.finished;i++){
        const state=game.snapshot(),b=state.enemies.find(e=>e.boss)
        assert.ok(b)
        if(phases.at(-1)!==b.phase)phases.push(b.phase)
        const a=i*.07,d=b.action==='windup'||b.action==='charge'?5:2.7
        const position={x:Math.max(-53,Math.min(53,b.x+Math.sin(a)*d)),y:0,z:Math.max(-53,Math.min(53,b.z+Math.cos(a)*d))}
        press(game,{position,yaw:Math.atan2(b.x-position.x,position.z-b.z),pitch:-.03,
          secondaryHeld:b.action==='windup'||b.action==='charge',primaryHeld:true})
        events.push(...game.drainEvents().filter(e=>['phase','evaded','death','attack'].includes(e.type)))
      }
      assert.deepEqual(phases,[1,2,3])
      assert.ok(events.some(e=>e.type==='evaded'&&e.id===3),'Bote avoided and exposure observed')
      assert.ok(game.snapshot().mission.finished&&game.snapshot().exit.unlocked)
      assert.deepEqual(game.snapshot().enemies,[],'Victory cleans all remaining waves')
      assert.deepEqual(game.snapshot().projectiles,[])
      assert.deepEqual(game.snapshot().warnings,[])
      press(game,{...at(legacy.exit,0),interactPressed:true})
      const actual=game.save()
      assert.equal(actual.stats.kills,events.filter(e=>e.type==='death'&&e.attribution==='player').length)
      assert.equal(actual.stats.assists,events.filter(e=>e.type==='death'&&e.attribution==='guide').length)
      assert.ok(actual.stats.kills+actual.stats.assists>=1,'actual mandatory guardian counted with source attribution')
      assert.equal(actual.stats.deaths,0)
      assert.equal(game.snapshot().mode,'complete')
      const expected=ref.campaign.find(c=>c.origin===origin).checkpoints.find(c=>c.label==='exit')
      assert.deepEqual(actual.lit,expected.mission.taken)
      assert.equal(actual.bossDefeated,expected.mission.dead.includes(3))
      assert.equal(actual.completed,expected.mode==='outro')
      return {actual,phases,events}
    }
    assert.deepEqual(replay(),replay(),'Same inputs yield identical events and outcome')
  }
})

test('defeat comes from actual enemy attacks; restart preserves checkpoint, not transient damage',()=>{
  const game=arena();game.chooseGift('ice',{difficulty:1.55})
  for(let i=0;i<1800&&game.snapshot().mode==='play';i++){
    const m=game.snapshot().enemies.find(e=>e.hp>0)
    press(game,{position:m?{x:m.x,y:0,z:m.z+1.3}:legacy.start,yaw:Math.PI})
  }
  assert.equal(game.snapshot().mode,'dead')
  assert.equal(game.snapshot().player.hp,0)
  assert.ok(game.drainEvents().some(e=>e.type==='death'&&e.id==='player'))
  const save=game.save();assert.equal(save.stats.deaths,1);game.restart()
  assert.equal(game.snapshot().mode,'play')
  assert.equal(game.snapshot().player.hp,100)
  assert.deepEqual(game.snapshot().enemies,[])
  assert.deepEqual(game.save(),save)
})

test('Geada affects actual enemy and rejected target visibility never spends Laço mana',()=>{
  const ice=arena();ice.chooseGift('ice');step(ice,183,{position:legacy.start})
  const enemy=ice.snapshot().enemies[0],position={x:enemy.x,y:0,z:enemy.z+3}
  ice.selectSlot('ice');press(ice,{position,primaryPressed:true})
  const frozen=ice.snapshot().enemies.find(e=>e.id===enemy.id)
  assert.equal(frozen.hp,enemy.hp-34)
  assert.ok(frozen.frozen)
  let clear=true
  const pull=arena({canSee:()=>clear});pull.chooseGift('pull');step(pull,183,{position:legacy.start})
  const target=pull.snapshot().enemies[0];pull.selectSlot('pull');clear=false
  press(pull,{position:{x:target.x,y:0,z:target.z+4},yaw:0,pitch:-.2,primaryPressed:true})
  assert.equal(pull.snapshot().player.mana,100)
  assert.equal(pull.snapshot().slots.find(slot=>slot.id==='pull').cooldown,0)
})

test('half-frame input does not lose an interaction; non-playing movement is disabled',()=>{
  const a=arena({canSpawn:()=>false}),b=arena({canSpawn:()=>false})
  for(const game of [a,b]){
    assert.equal(game.snapshot().player.movement.allowSprint,false)
    assert.equal(game.snapshot().player.movement.speedMultiplier,0)
    game.chooseGift('fire')
  }
  const input={...at(legacy.items[0],0),interactPressed:true}
  a.step(dt,input);b.step(dt/2,input);b.step(dt/2,at(legacy.items[0],0))
  assert.deepEqual(a.save(),b.save())
  assert.deepEqual(a.snapshot(),b.snapshot())
  a.pause(true)
  assert.equal(a.snapshot().player.movement.dashSpeed,0)
  assert.equal(a.snapshot().player.movement.speedMultiplier,0)
})
