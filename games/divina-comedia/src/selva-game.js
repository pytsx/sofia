// Selva Escura chapter rules, independent of a renderer or physics engine.
// Legacy source: Travessia f23870a9, game-specific dons/provas/missao/guardioes.
// Native Sofia supplies the observed player pose, terrain and collision query.
import {REFERENCE_GIFTS,REFERENCE_SLOTS,REFERENCE_STARTERS,REFERENCE_REGIONS,REFERENCE_GUARDIANS,
  REFERENCE_RULES,REFERENCE_WAVES,referenceWavePressure} from './legacy-reference.js'
import {emptySelvaStats,validateSelvaStats,cleanSelvaName,selvaMemory,selvaDialogue,SELVA_RECORDINGS,SELVA_TORCH_LINES,SELVA_STAR_TITLE,SELVA_QUIET_SECONDS} from './selva-narrative.js'
const HZ=60,STEP=REFERENCE_RULES.fixedDt
const C=REFERENCE_RULES.combat,M=REFERENCE_RULES.motion,W=REFERENCE_WAVES
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const angle=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite)
// The original Selva actor separation uses the authored radii and an
// additional .19 m clearance, a .4 proportional correction per fixed tick.
// The caller applies the displacement through the native occupancy port.
export function selvaSpacingOffset(a,b,otherRadius=b.r??.38){
  const dx=a.x-b.x,dz=a.z-b.z,gap=Math.hypot(dx,dz),radius=a.r+otherRadius+.19
  if(gap>=radius||gap<=1e-8)return {x:0,z:0}
  const factor=.4*(radius-gap)/gap
  return {x:dx*factor,z:dz*factor}
}
const point=p=>({x:p.x,y:p.y,z:p.z})
const clone=value=>structuredClone(value)
const starters=REFERENCE_STARTERS
export const selvaGifts=REFERENCE_GIFTS
export const selvaSlots=REFERENCE_SLOTS
const bossName=REFERENCE_REGIONS[0].boss, guardian=REFERENCE_GUARDIANS[bossName]
const profiles={'onça':[56,3.8,11],'leão':[92,2.55,17],'loba':[64,4.1,12],[bossName]:guardian.stats}
const phaseNames=guardian.phases.map(row=>row[0])
const phaseLines=guardian.phases.map(row=>row[1])
const torchLines=SELVA_TORCH_LINES
const isOrigin=id=>starters.includes(id)
const defaultSave=(seed=234890)=>({version:1,chapter:0,seed,origin:null,lit:[],bossDefeated:false,starTaken:false,completed:false,rank:0,memories:0,difficulty:1,stats:emptySelvaStats()})
export function validateSelvaCheckpoint(raw,legacy){
  if(!raw||raw.version!==1||raw.chapter!==0||((raw.seed??234890)!==(legacy?.seed??234890))||!isOrigin(raw.origin)||!Array.isArray(legacy?.items)||legacy.items.length!==3||
    !Array.isArray(raw.lit)||!['bossDefeated','starTaken','completed'].every(k=>typeof raw[k]==='boolean')||
    ![.57,1,1.55].includes(raw.difficulty))return null
  const ids=legacy.items.map((item,i)=>item.id??i)
  if(raw.lit.length>ids.length||raw.lit.some((id,i)=>id!==ids[i])||
    (raw.bossDefeated&&raw.lit.length!==ids.length)||(raw.completed&&!raw.bossDefeated)||
    !Number.isInteger(raw.rank)||raw.rank<1||raw.rank>3)return null
  const earned=Number(raw.lit.length>0)+Number(raw.starTaken)
  if(raw.rank>1+earned||raw.memories!==earned-(raw.rank-1))return null
  const stats=Object.hasOwn(raw,'stats')?validateSelvaStats(raw.stats):emptySelvaStats()
  if(!stats)return null
  return {version:1,chapter:0,seed:legacy.seed??234890,origin:raw.origin,lit:[...raw.lit],bossDefeated:raw.bossDefeated,starTaken:raw.starTaken,
    completed:raw.completed,rank:raw.rank,memories:raw.memories,difficulty:raw.difficulty,stats}
}
function seeded(seed){
  let value=Number(seed)>>>0
  return ()=>{value=(Math.imul(1664525,value)+1013904223)>>>0;return value/4294967296}
}
export const resolveSelvaGuard=({guard,shield,dash,hurt,yaw,position,origin,area=false})=>{
  if(dash>0||hurt>.16)return 'evaded'
  if(area||!shield||!origin||Math.abs(turn(yaw,angle(position,origin)))>=C.guard.cone)return 'hit'
  return guard<C.guard.perfectWindow?'parry':'block'
}

// Hostile shots are not emitted by Chapter 0's canonical beasts/guardian.
// Keep the shared legacy return semantics isolated: only a perfect frontal
// guard can reuse the intercepted shot, from the existing sweep's selected
// contact sample. The return still travels through ordinary scenery/actor tests.
export function reflectSelvaProjectile(projectile,contact,sourceEye,status){
  if(projectile.kind!=='enemy'||status!=='parry'||!finite(contact)||!finite(sourceEye))return null
  const dx=sourceEye.x-contact.x,dy=sourceEye.y-.29-contact.y,dz=sourceEye.z-contact.z
  const speed=23/Math.max(.01,Math.hypot(dx,dy,dz))
  return {...projectile,...point(contact),kind:'ice',source:'player',life:3.5,
    vx:dx*speed,vy:dy*speed,vz:dz*speed}
}

export function createSelvaGame({legacy,heightAt,canOccupy,canSee,canSpawn=canOccupy,initial,playerName='Dante'}={}){
  if(!legacy||!Array.isArray(legacy.items)||legacy.items.length!==3||typeof heightAt!=='function'||typeof canOccupy!=='function'||typeof canSpawn!=='function')
    throw TypeError('Selva requires its three canonical landmarks and native surface/collision ports')
  const grounded=(p)=>({x:p.x,y:Number.isFinite(p.y)?p.y:heightAt(p.x,p.z),z:p.z})
  const torches=legacy.items.map((o,i)=>({...grounded(o),id:o.id??i}))
  if(torches.some(o=>!finite(o))||new Set(torches.map(o=>o.id)).size!==3)throw TypeError('Invalid farol layout')
  const start=grounded(legacy.start??{x:0,z:43}),exit=grounded(legacy.exit??{x:0,z:-43})
  const star=legacy.star?grounded(legacy.star):null
  const spawns=Array.isArray(legacy.spawns)?legacy.spawns:[]
  const bossSpawn=spawns.find(row=>row[0]===bossName)
  if(!finite(start)||!finite(exit)||!bossSpawn)throw TypeError('Invalid canonical Selva layout')
  const bossId=spawns.indexOf(bossSpawn)
  const see=canSee??((a,b)=>{
    const length=dist(a,b),count=Math.max(1,Math.ceil(length/.4))
    for(let i=1;i<count;i++)if(!canOccupy(a.x+(b.x-a.x)*i/count,a.z+(b.z-a.z)*i/count,.07))return false
    return true
  })
  let progress=validateSelvaCheckpoint(initial,legacy)??defaultSave(legacy.seed??234890)
  const name=cleanSelvaName(playerName)
  let mode,ticks,remainder,player,guide,enemies,projectiles,warnings,cooldowns,events,rng,serial,shotSerial,waveDelay,chargeSpent,secondarySlot,pending,quiet,activeDialogue
  const time=()=>ticks/HZ
  const emit=(type,data={})=>{if(events.length>=256)events.shift();events.push({type,...clone(data)})}
  const toast=message=>emit('toast',{message})
  const context=()=>({name,origin:progress.origin,starTaken:progress.starTaken,stats:progress.stats})
  const stat=key=>{progress.stats[key]=Math.min(Number.MAX_SAFE_INTEGER,progress.stats[key]+1)}
  // Match source quiet windows; authored farol/guardian/stellar beats force
  // their lines, whereas reactive hints cannot spam or interrupt them.
  const dialogue=(message,speaker='Virgílio',force=false)=>{
    if(!force&&quiet>0)return false
    quiet=force?SELVA_QUIET_SECONDS.forced:SELVA_QUIET_SECONDS.normal
    emit('dialogue',{speaker,message})
    return true
  }
  const sayRecording=id=>{const cue=SELVA_RECORDINGS[id];return dialogue(cue.line,cue.who)}
  const sayMemory=(topic,force=false)=>dialogue(selvaMemory(context(),topic),'Virgílio',force)
  const save=()=>clone(progress)
  const persist=()=>emit('save',{progress:save()})
  const currentTorch=()=>torches.find(t=>!progress.lit.includes(t.id))
  const alive=()=>enemies.filter(e=>e.hp>0)
  const boss=()=>alive().find(e=>e.boss)
  const rank=id=>id===progress.origin?progress.rank:0
  const spec=id=>selvaGifts[id]?.ranks?.[rank(id)-1]
  const remaining=id=>Math.max(0,(cooldowns[id]??0)-time())
  const unlock=id=>id==='sword'||rank(id)>0
  function resetVisit(){
    mode=progress.completed?'complete':progress.origin?'play':'choose'
    ticks=0;remainder=0;rng=seeded((legacy.seed??234890)^W.seedXor);serial=0;shotSerial=0;waveDelay=W.initialDelay
    chargeSpent=false;secondarySlot=null;pending={};quiet=0;activeDialogue=null
    cooldowns={};events=[];enemies=[];projectiles=[];warnings=[]
    const max=C.initialHP+(progress.starTaken?C.starHP:0)
    player={position:point(start),yaw:0,pitch:-.04,hp:max,max,mana:C.initialMana,energy:C.initialEnergy,activeSlot:'sword',
      charge:0,guard:0,shield:false,dash:0,dashCD:0,dashDirection:{x:0,z:-1},wait:0,swing:0,combo:0,
      cast:0,hurt:0,actualSpeed:0,aim:false,walk:false,run:false}
    guide={id:'guide',kind:'Virgílio',x:start.x-1.45,z:start.z-3.2,y:heightAt(start.x-1.45,start.z-3.2),
      yaw:0,hp:100,max:100,action:'idle',heal:4,wait:1}
    if(progress.bossDefeated)waveDelay=Infinity
  }
  resetVisit()
  function chooseGift(id,{difficulty=1}={}){
    if(mode!=='choose'||!isOrigin(id)||![.57,1,1.55].includes(difficulty))return false
    progress.origin=id;progress.rank=1;progress.difficulty=difficulty;mode='play'
    persist();return true
  }
  function selectSlot(id){
    if(typeof id==='number'||/^\d$/.test(id))id=selvaSlots[Number(id)-1]
    if(mode!=='play'||!unlock(id)||!selvaSlots.includes(id))return false
    if(player.activeSlot!==id){
      player.activeSlot=id;player.charge=player.guard=player.swing=player.cast=0;player.shield=false
      // A held right click must be released before charging a new slot.
      if(secondarySlot!==null)chargeSpent=true
      emit('slot',{id})
    }
    return true
  }
  function cycleSlot(direction){
    if(!Number.isFinite(direction)||!direction)return false
    const start=selvaSlots.indexOf(player.activeSlot)
    for(let n=1;n<=selvaSlots.length;n++){
      const id=selvaSlots[(start+n*Math.sign(direction)+selvaSlots.length)%selvaSlots.length]
      if(unlock(id))return selectSlot(id)
    }
    return false
  }
  function improveGift(id=progress.origin){
    if(mode!=='play'&&mode!=='paused'||!rank(id)||progress.rank>=3||progress.memories<1)return false
    progress.rank++;progress.memories--;persist();toast(selvaGifts[id].name+' · nível '+progress.rank);return true
  }
  function pause(value=true){
    if(value&&mode==='play'){mode='paused';player.charge=0;player.shield=false;player.guard=0;chargeSpent=true;pending={};return true}
    if(!value&&mode==='paused'){mode='play';return true}
    return false
  }
  function answer(id){
    if(mode!=='talk'||!activeDialogue?.answers.some(option=>option.id===id))return false
    activeDialogue=selvaDialogue(context(),id)
    emit('dialogue',{speaker:activeDialogue.who,message:activeDialogue.line})
    return true
  }
  function endDialogue(){
    if(mode!=='talk')return false
    mode='play';activeDialogue=null;quiet=SELVA_QUIET_SECONDS.conversationEnd;pending={}
    return true
  }
  function restart(){resetVisit();emit('restart',{progress:save()})}
  function reset(){progress=defaultSave(legacy.seed??234890);resetVisit();persist()}
  function target(){return currentTorch()??boss()??(!progress.bossDefeated?grounded({x:bossSpawn[1],z:bossSpawn[2]}):exit)}
  function finishTorch(o){
    if(o!==currentTorch()||progress.lit.includes(o.id))return false
    progress.lit.push(o.id)
    if(progress.lit.length===1)progress.memories++
    player.hp=Math.min(player.max,player.hp+20);player.mana=100
    emit('farol',{id:o.id,position:point(o)});dialogue(torchLines[progress.lit.length-1],'Virgílio',true);persist()
    waveDelay=Math.min(waveDelay,W.advanceDelay)
    if(!currentTorch())ensureBoss()
    return true
  }
  function nearby(){
    const p=player.position
    const candidates=[]
    const o=currentTorch()
    if(o&&dist(p,o)<2.9&&Math.abs(p.y-o.y)<2.6&&see(p,o))candidates.push({kind:'farol',id:o.id,label:progress.lit.length?'Use '+selvaGifts[progress.origin]?.name:'Acender o farol',point:o})
    if(star&&!progress.starTaken&&dist(p,star)<2.9&&Math.abs(p.y-star.y)<2.6&&see(p,star))candidates.push({kind:'star',label:'Resgatar estrela',point:star})
    if(dist(p,exit)<3.15&&Math.abs(p.y-exit.y)<2.6&&see(p,exit))candidates.push({kind:'exit',label:progress.bossDefeated?'Descer ao Aqueronte':'Passagem fechada',point:exit})
    if(dist(p,guide)<2.9&&Math.abs(turn(player.yaw,angle(p,guide)))<1.45)candidates.push({kind:'guide',label:'Falar com Virgílio',point:guide})
    return candidates.sort((a,b)=>Number(b.kind==='farol')-Number(a.kind==='farol')||dist(p,a.point)-dist(p,b.point))[0]??null
  }
  function interact(){
    const action=nearby()
    if(!action)return false
    if(action.kind==='farol'){
      if(progress.lit.length===0)return finishTorch(currentTorch())
      toast('Aponte para o farol e use '+selvaGifts[progress.origin].name);return false
    }
    if(action.kind==='star'){
      progress.starTaken=true;progress.memories++;player.max+=C.starHP;player.hp=player.max;player.mana=100
      emit('star',{position:point(star)});sayMemory('star',true);toast(SELVA_STAR_TITLE+'  ·  Vida máxima +4 · +1 memória [U]');persist();return true
    }
    if(action.kind==='exit'){
      if(!progress.bossDefeated){toast('Acenda os três faróis e supere a Fome da Loba.');return false}
      progress.completed=true;mode='complete';emit('complete');persist();return true
    }
    mode='talk';player.charge=player.guard=0;player.shield=false;chargeSpent=true;pending={}
    activeDialogue=selvaDialogue(context());emit('dialogue',{speaker:activeDialogue.who,message:activeDialogue.line});return true
  }
  function makeEnemy(kind,x,z,id){
    const [max,speed,damage]=profiles[kind],isBoss=kind===bossName
    const e={id,kind,x,z,y:heightAt(x,z),yaw:angle({x,z},player.position),hp:max,max,speed,damage,r:isBoss?.85:.43,
      boss:isBoss,phase:1,awake:true,action:'idle',wait:isBoss?.8:1.35,wind:0,attackType:null,
      nextPower:time()+1+(id%4)*.28,stun:0,frozenUntil:0,boundUntil:0,pulling:0,
      exposed:0,cast:null,run:null,fall:0,memoryUntil:time()+4,lastSeen:point(player.position),started:false}
    enemies.push(e);emit('spawn',{id,kind,position:point(e)})
    return e
  }
  function spot(isBoss){
    const p=player.position,toward=isBoss?player.yaw:angle(p,target())
    for(let i=0;i<36;i++){
      const a=toward+(rng()-.5)*(i<12?2.1:2*Math.PI),distance=(isBoss?11:9)+rng()*5
      const x=p.x+Math.sin(a)*distance,z=p.z-Math.cos(a)*distance,q={x,z,y:heightAt(x,z)}
      if(!finite(q)||Math.max(Math.abs(x),Math.abs(z))>(legacy.limit??56)-2||!canSpawn(x,z,1.2)||
        (isBoss&&!see(p,q))||dist(q,guide)<3||alive().some(e=>dist(q,e)<2.6)||
        torches.some(o=>dist(q,o)<2.5)||dist(q,exit)<4||
        Math.abs(heightAt(x-1,z)-heightAt(x+1,z))>1.4||Math.abs(heightAt(x,z-1)-heightAt(x,z+1))>1.4)continue
      return q
    }
    return null
  }
  function ensureBoss(){
    if(currentTorch()||progress.bossDefeated||boss())return
    let q=spot(true)
    if(!q){const [,x,z]=bossSpawn;if(canSpawn(x,z,.85))q=grounded({x,z})}
    if(q&&finite(q)){
      const e=makeEnemy(bossName,q.x,q.z,bossId);e.nextPower=time()+.8
      emit('phase',{id:e.id,phase:1,title:phaseNames[0]});dialogue(phaseLines[0],'Virgílio',true)
    }
  }
  function waves(dt){
    if(progress.bossDefeated)return
    ensureBoss()
    enemies=enemies.filter(e=>{const keep=e.hp>0?e.boss||dist(e,player.position)<=W.despawnDistance:e.fall>0;if(!keep)emit('despawn',{id:e.id});return keep})
    const pressure=referenceWavePressure(progress.lit.length,4),count=Math.min(pressure.wave,pressure.cap-enemies.length)
    waveDelay-=dt
    if(waveDelay>0)return
    if(count<=0){waveDelay=W.retryDelay;return}
    let spawned=0
    const types=REFERENCE_REGIONS[0].threats
    for(let j=0;j<count;j++){
      const q=spot(false)
      if(!q)break
      makeEnemy(types[serial%types.length],q.x,q.z,100+serial++);spawned++
    }
    waveDelay=spawned?pressure.interval:1
  }
  function move(e,dx,dz){
    const length=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(length/.25)),r=e.r??.4
    const oldX=e.x,oldZ=e.z
    for(let i=0;i<n;i++){
      const x=e.x+dx/n,z=e.z+dz/n
      if(!canOccupy(x,z,r))break
      const y=heightAt(x,z)
      if(!Number.isFinite(y))break
      e.x=x;e.z=z;e.y=y
    }
    return Math.hypot(e.x-oldX,e.z-oldZ)
  }
  function walk(e,goal,speed,dt){
    const d=dist(e,goal)
    if(d<.01)return
    e.yaw=angle(e,goal)
    const length=Math.min(d,speed*dt),f=length/d
    let moved=move(e,(goal.x-e.x)*f,(goal.z-e.z)*f)
    // Bounded local steering only; no legacy movement solver or teleport.
    // Try a deterministic side-step if the native occupancy query blocks it.
    if(moved<1e-5&&d>.5){
      const base=e.yaw,side=typeof e.id==='number'&&e.id%2?1:-1
      for(const offset of [side*Math.PI/4, -side*Math.PI/4, side*Math.PI/2, -side*Math.PI/2]){
        const h=base+offset
        moved=move(e,Math.sin(h)*length,-Math.cos(h)*length)
        if(moved>1e-5){e.yaw=h;break}
      }
    }
    e.action=moved>1e-5?'walk':'idle'
  }
  function separate(e){
    for(const other of [player.position,...enemies]){
      if(other===e||other.hp<=0)continue
      const offset=selvaSpacingOffset(e,other,other===player.position ? .38 : other.r)
      if(offset.x||offset.z)move(e,offset.x,offset.z)
    }
  }
  const eye=e=>e===player?player.position.y+M.eyeHeight:e.y+(e.boss?1.85:e.kind==='Virgílio'?1.65:.8)
  function aimed(o,range,cone=.21,vertical=true){
    const p=player.position,d=dist(p,o)
    return d<range&&Math.abs(turn(player.yaw,angle(p,o)))<cone+(o.r??.6)/Math.max(.3,d)&&
      (!vertical||Math.abs(player.pitch-Math.atan2((o.hp!=null?eye(o):o.y+1.5)-eye(player),Math.max(.3,d)))<.22+1/Math.max(.3,d))&&see(p,o)
  }
  function chooseTarget(range,cone=.21){
    return alive().filter(e=>aimed(e,range,cone)).sort((a,b)=>dist(a,player.position)-dist(b,player.position)||a.id-b.id)[0]??null
  }
  function hurt(source,amount,area=false,origin=source){
    if(mode!=='play')return 'evaded'
    const status=resolveSelvaGuard({guard:player.guard,shield:player.shield,dash:player.dash,hurt:player.hurt,
      yaw:player.yaw,position:player.position,origin,area})
    if(status==='evaded')return status
    if(status==='block'||status==='parry'){
      if(source?.hp>0&&source.frozenUntil<=time()){
        const seconds=source.boss?C.guard.freezeBoss:status==='parry'?C.guard.freezePerfect:C.guard.freezeNormal
        source.frozenUntil=time()+seconds;source.stun=seconds;source.action='frozen';source.wind=0;source.attackType=null;source.cast=null;source.run=null
      }
      if(status==='parry'){
        player.energy=player.mana=100;stat('parries');sayRecording('v12');emit('parry',{id:source?.id??null});toast('Aparo perfeito')
      }else player.energy=Math.max(0,player.energy-C.guard.ordinaryEnergyCost)
      emit('block',{id:source?.id??null,perfect:status==='parry'});return status
    }
    const before=player.hp;player.hp=Math.max(0,player.hp-amount*progress.difficulty);player.hurt=.4
    emit('damage',{id:'player',amount:before-player.hp,position:point(player.position)})
    if(!player.hp){mode='dead';player.shield=false;player.charge=0;stat('deaths');emit('death',{id:'player',kind:'Viajante'});persist()}
    return status
  }
  function damage(e,amount,kind){
    if(!e||e.hp<=0)return
    if(kind==='sword'){
      player.mana=Math.min(100,player.mana+7)
      if(e.boundUntil>time()){e.boundUntil=0;amount*=rank('pull')===3?2:1.6;toast('Laço + espada · Corte de retorno')}
    }
    const before=e.hp
    e.awake=true;e.memoryUntil=time()+(e.boss?8:4);e.lastSeen=point(player.position)
    if(e.boss){
      if(e.exposed>time())amount*=1.45
      const floor=e.max*(3-e.phase)/3
      e.hp=Math.max(floor,e.hp-amount)
      if(floor>0&&e.hp===floor){
        e.phase++;e.speed*=1.13;e.stun=1;e.frozenUntil=e.boundUntil=0;e.wind=0;e.cast=e.run=null
        e.exposed=0;e.nextPower=time()+1;warnings=warnings.filter(w=>w.from!==e.id)
        emit('phase',{id:e.id,phase:e.phase,title:phaseNames[e.phase-1]});dialogue(phaseLines[e.phase-1],'Virgílio',true)
      }
    }else e.hp=Math.max(0,e.hp-amount)
    emit('damage',{id:e.id,amount:before-e.hp,position:point(e),kind})
    if(!e.hp){
      e.action='dead';e.fall=1.12;e.wind=0;e.cast=e.run=null;
      const ally=kind==='holy';stat(ally?'assists':'kills');emit('death',{id:e.id,kind:e.kind,attribution:ally?'guide':'player'})
      player.energy=100;player.hp=Math.min(player.max,player.hp+9)
      if(e.boss){
        progress.bossDefeated=true
        for(const other of enemies)if(other!==e&&other.hp>0)emit('despawn',{id:other.id})
        enemies=[];projectiles=[];warnings=[];waveDelay=Infinity
        toast('Passagem aberta · Descer ao Aqueronte');persist()
      }else{
        if(!ally&&progress.stats.kills%(alive().length?4:5)===0)sayMemory('count')
        persist()
      }
    }
  }
  function shoot(from,to,kind,amount,heavy=false,level=1){
    if(projectiles.length>=64)return
    const p=from===player?player.position:from
    const yaw=to?angle(p,to):from.yaw
    const pitch=to?Math.atan2(eye(to)-.29-(eye(from)-.1),Math.max(.05,dist(p,to))):from.pitch
    const speed=kind==='enemy'?9:23
    const b={id:shotSerial++,x:p.x,y:eye(from)-.1,z:p.z,kind,damage:amount,heavy,rank:level,source:from===player?'player':from.id,
      vx:speed*Math.sin(yaw)*Math.cos(pitch),vy:speed*Math.sin(pitch),vz:-speed*Math.cos(yaw)*Math.cos(pitch),life:3.5}
    projectiles.push(b);emit('projectile',{id:b.id,kind,position:point(b)})
  }
  function sword(){
    if(player.wait>0||player.shield)return false
    player.combo=player.swing>-.48?(player.combo+1)%3:0
    player.swing=C.sword.wind;player.wait=player.combo===2?C.sword.finisherCooldown:C.sword.cooldown
    stat('blades');emit('attack',{id:'player',action:'sword',combo:player.combo})
    for(const e of alive())if(dist(player.position,e)<C.sword.range+e.r&&Math.abs(turn(player.yaw,angle(player.position,e)))<C.sword.cone&&see(player.position,e))damage(e,player.combo===2?C.sword.comboDamage:C.sword.damage,'sword')
    return true
  }
  function cast(id,heavy=false){
    if(player.activeSlot!==id||!spec(id)||remaining(id)>0||(id==='fire'&&player.wait>0))return false
    const base=spec(id),cost=heavy?Math.ceil(base.cost*C.chargeMultiplier):base.cost,cooldown=base.cooldown*(heavy?C.chargeMultiplier:1)
    if(player.mana<cost)return false
    const r={...base,damage:base.damage*(heavy?1.65:1),radius:(base.radius??0)+(heavy?4:0)}
    const o=currentTorch()
    const ritual=o&&progress.lit.length>0&&id===progress.origin&&
      (id==='ice'?dist(player.position,o)<=r.radius&&see(player.position,o):aimed(o,id==='fire'?24:r.range,.23))
    let targets=[],aimedEnemy=null
    if(!ritual&&id==='pull'){
      targets=heavy?alive().filter(e=>dist(e,player.position)<r.range&&see(player.position,e)):[chooseTarget(r.range)].filter(Boolean)
      if(!targets.length)return false
    }
    if(id==='fire'&&!ritual)aimedEnemy=chooseTarget(38,.135)
    player.mana=Math.max(0,player.mana-cost);cooldowns[id]=time()+cooldown;player.cast=heavy?.64:id==='fire'?.33:.46
    if(id==='fire')player.wait=cooldown
    stat('spells');emit('cast',{id,heavy,position:point(player.position),targetId:ritual?o.id:(aimedEnemy??targets[0])?.id??null})
    if(ritual){finishTorch(o);return true}
    if(id==='fire')shoot(player,aimedEnemy,'fire',r.damage,heavy,rank(id))
    if(id==='ice'){
      emit('nova',{id:'ice',position:point(player.position),radius:r.radius})
      for(const e of alive())if(dist(player.position,e)<r.radius&&see(player.position,e)){
        const seconds=e.boss?1.4:rank(id)===3?4:2.7
        e.frozenUntil=time()+seconds;e.stun=e.boss?.75:seconds;e.wind=0;e.cast=e.run=null
        damage(e,r.damage,'ice')
      }
    }
    if(id==='pull')for(const e of targets){
      e.boundUntil=time()+2;e.stun=e.boss?.45:1.15;e.wind=0;e.cast=e.run=null
      if(!e.boss)e.pulling=.32
      emit('tether',{id:'pull',targetId:e.id,position:point(e)});damage(e,r.damage,'pull')
    }
    return true
  }
  function updateProjectiles(dt){
    const kept=[]
    for(const b of projectiles){
      if(progress.bossDefeated||b.life<=0)continue
      const from=point(b),end={x:b.x+b.vx*dt,y:b.y+b.vy*dt,z:b.z+b.vz*dt}
      b.life-=dt
      if(!finite(end)||!canOccupy(end.x,end.z,.09)||!see(from,end)||end.y<heightAt(end.x,end.z))continue
      // Swept segment/actor intersection prevents passing a target between
      // fixed ticks; collision/terrain ports remain the authority on scenery.
      const candidates=b.kind==='enemy'?[player]:alive()
      let hit=null,fraction=Infinity
      const dx=end.x-from.x,dz=end.z-from.z,d2=dx*dx+dz*dz
      for(const e of candidates){
        const p=e===player?player.position:e,t=d2?clamp(((p.x-from.x)*dx+(p.z-from.z)*dz)/d2,0,1):0
        const y=from.y+(end.y-from.y)*t
        if(Math.hypot(p.x-from.x-dx*t,p.z-from.z-dz*t)>(e.r??.38)+.36||y< p.y-.15||y>eye(e)+(e.boss?1.9:.62)||!see(from,p))continue
        if(t<fraction){hit=e;fraction=t}
      }
      if(!hit){Object.assign(b,end);if(b.life>0)kept.push(b);continue}
      if(hit===player){
        const source=alive().find(e=>e.id===b.source)
        const contact={x:from.x+dx*fraction,y:from.y+(end.y-from.y)*fraction,z:from.z+dz*fraction}
        const status=hurt(source,b.damage,false,source)
        const returned=reflectSelvaProjectile(b,contact,source?{x:source.x,y:eye(source),z:source.z}:null,status)
        if(returned){
          kept.push(returned);emit('reflection',{id:b.id})
        }
      }else{
        const rupture=b.kind==='fire'&&hit.frozenUntil>time()
        if(rupture){hit.frozenUntil=0;toast('Geada + Brasa · Ruptura')}
        damage(hit,b.damage*(rupture?1.85:1),b.kind)
        if(b.kind==='fire'&&(b.heavy||b.rank===3)){
          emit('nova',{id:'fire',position:point(hit),radius:b.heavy?5:3.5})
          for(const e of alive())if(e!==hit&&dist(e,hit)<(b.heavy?5:3.5)&&see(e,hit))damage(e,b.heavy?38:20,'fire')
        }
      }
    }
    projectiles=progress.bossDefeated?[]:kept
  }
  function warn(e,position,radius,life){
    if(warnings.length>=24)return
    warnings.push({id:shotSerial++,from:e.id,...point(position),r:radius,life,kind:'fire'})
  }
  function bossAction(e,dt){
    const p=player.position,d=dist(e,p)
    if(e.run){
      const run=e.run,step=Math.min(dt,run.left)
      move(e,run.dx*step*18,run.dz*step*18);run.left-=dt;e.action='charge'
      if(!run.hit&&dist(e,p)<1.75&&see(e,p)){run.hit=true;hurt(e,16)}
      if(run.left<=0){
        e.run=null
        if(!run.hit){e.exposed=time()+1.7;e.stun=Math.max(e.stun,.7);e.action='stunned';toast('Bote evitado');emit('evaded',{id:e.id})}
      }
      return true
    }
    if(e.cast){
      e.action='windup'
      if(time()>=e.cast.at){
        const c=e.cast;e.cast=null;e.run={...c,left:Math.min(dist(e,c)+1,5+e.phase*3)/18,hit:false}
        emit('attack',{id:e.id,action:'charge'})
      }
      return true
    }
    if(time()>=e.nextPower&&d<18&&see(e,p)){
      e.yaw=angle(e,p);const dx=Math.sin(e.yaw),dz=-Math.cos(e.yaw)
      e.cast={at:time()+1.35,dx,dz,x:p.x,z:p.z};e.nextPower=time()+5.7-e.phase*.55
      e.wind=0;e.wait=1.8;e.action='windup'
      for(let i=0;i<=e.phase;i++){
        const x=p.x-dx*i*1.8,z=p.z-dz*i*1.8
        warn(e,{x,y:heightAt(x,z),z},1.04,1.35+(e.phase===3?.45:0))
      }
      emit('attack',{id:e.id,action:'windup'});return true
    }
    return false
  }
  function ai(dt){
    const p=player.position
    guide.heal-=dt;guide.wait-=dt
    const target=alive().filter(e=>e.awake&&dist(e,guide)<12&&see(guide,e)).sort((a,b)=>dist(a,guide)-dist(b,guide)||a.id-b.id)[0]
    if(dist(guide,p)>3.4){const side={x:p.x-1.85*Math.cos(player.yaw)-1.3*Math.sin(player.yaw),z:p.z-1.85*Math.sin(player.yaw)+1.3*Math.cos(player.yaw)}
      walk(guide,side,Math.min(6.5,1.9+dist(guide,p)*.58),dt)}
    else guide.action='idle'
    if(guide.heal<=0&&player.hp<player.max*.44&&dist(guide,p)<6){
      guide.heal=20;player.hp=Math.min(player.max,player.hp+26);guide.action='cast';sayRecording('v13')
    }else if(target&&guide.wait<=0&&time()>4){guide.wait=3.4;guide.yaw=angle(guide,target);guide.action='cast';shoot(guide,target,'holy',14)}
    for(const e of enemies){
      if(e.hp<=0){e.fall-=dt;continue}
      e.wait-=dt;e.stun-=dt
      if(e.pulling>0){
        e.pulling-=dt;const d=dist(e,p)
        if(d>1.85&&see(e,p)){const f=Math.min(d-1.85,dt*75)/d;move(e,(p.x-e.x)*f,(p.z-e.z)*f)}
        else e.pulling=0
      }
      if(e.stun>0){
        // Travessia cancels a lunge on stun. Never resume an already
        // interrupted attack after Geada, Laço or glacial guard expires.
        e.leap=0;e.attackType=null
        e.action=e.frozenUntil>time()?'frozen':'stunned';continue
      }
      const d=dist(e,p),clear=d<18&&see(e,p),visible=clear&&d<(e.boss?18:12)
      if(visible){e.awake=true;e.lastSeen=point(p);e.memoryUntil=time()+(e.boss?8:4)}
      else if(time()>e.memoryUntil&&!e.boss&&!e.wind){e.awake=false;e.action='idle';continue}
      if(e.boss&&bossAction(e,dt))continue
      if(e.leap>0){
        e.leap-=dt;walk(e,e.mark,17,dt);e.action='leap'
        if(e.leap<=0&&dist(e,p)<2.2&&see(e,p))hurt(e,e.damage*1.12)
        continue
      }
      if(e.wind>0){
        e.wind-=dt;e.action='windup'
        if(e.wind<=0){
          const reach=e.boss?3.15:1.89;e.wait=e.boss?1.12:1.36;e.action='attack'
          if(e.attackType==='leap'&&clear){e.leap=.32}
          else if(d<reach+.57&&clear)hurt(e,e.damage)
          e.attackType=null;emit('attack',{id:e.id,action:e.leap>0?'leap':'attack'})
        }
        separate(e);continue
      }
      if(!e.awake){e.action='idle';continue}
      if(clear&&e.wait<=0&&!e.boss&&time()>=e.nextPower&&d>=2&&d<=7){
        e.nextPower=time()+5;e.wind=.8;e.attackType='leap';e.mark=point(p);e.yaw=angle(e,p);e.action='windup'
        emit('attack',{id:e.id,action:'windup'});separate(e);continue
      }
      const reach=e.boss?3.15:1.89
      if(clear&&d<reach&&e.wait<=0){
        e.wind=e.boss?.78:.52;e.yaw=angle(e,p);e.action='windup';e.attackType='melee'
        if(turn(player.yaw,angle(p,e))<-1.02)sayRecording('v11')
        emit('attack',{id:e.id,action:'windup'});separate(e);continue
      }
      if(!clear||d>reach*.88){
        let goal=visible?p:e.lastSeen
        // Original Selva flank: alternating sides, only clear pursuit at
        // 3–11 m. Native occupancy/side-step still validates every move.
        if(goal&&!e.boss&&clear&&d>3&&d<11){
          const dir=angle(e,goal),side=e.id%2?2:-2
          goal={x:goal.x+Math.cos(dir)*side,z:goal.z+Math.sin(dir)*side}
        }
        if(goal)walk(e,goal,e.speed,dt)
      }else e.action='idle'
      separate(e)
    }
    warnings=warnings.filter(w=>{
      const e=alive().find(enemy=>enemy.id===w.from)
      if(!e)return false
      w.life-=dt;if(w.life>0)return true
      emit('nova',{id:'fire',position:point(w),radius:w.r})
      if(dist(w,p)<w.r&&p.y-heightAt(p.x,p.z)<.92)hurt(e,13,true,w)
      return false
    })
  }
  function tick(input){
    if(mode!=='play')return
    ticks++;quiet-=STEP
    if((ticks-1)*STEP<SELVA_QUIET_SECONDS.arrival&&ticks*STEP>=SELVA_QUIET_SECONDS.arrival)sayMemory('arrival')
    if(finite(input.position))player.position=point(input.position)
    if(Number.isFinite(input.yaw))player.yaw=input.yaw
    if(Number.isFinite(input.pitch))player.pitch=clamp(input.pitch,-Math.PI/2,Math.PI/2)
    player.actualSpeed=Number.isFinite(input.actualSpeed)?Math.max(0,input.actualSpeed):0;player.aim=!!input.aim;player.walk=!!input.walk;player.run=!!input.run
    for(const k of ['wait','swing','cast','dash','dashCD','hurt'])player[k]-=STEP
    if(input.slot!=null)selectSlot(input.slot)
    if(input.cycle)cycleSlot(input.cycle)
    const held=!!input.secondaryHeld
    if(!held){player.charge=0;chargeSpent=false;secondarySlot=null}
    else if(secondarySlot===null)secondarySlot=player.activeSlot
    const block=player.activeSlot==='sword'&&held&&player.energy>3&&player.swing<=0
    player.shield=block;player.guard=block?player.guard+STEP:0
    if(held&&player.activeSlot!=='sword'&&secondarySlot===player.activeSlot&&!chargeSpent){
      const r=spec(player.activeSlot)
      if(r&&remaining(player.activeSlot)<=0&&player.mana>=Math.ceil(r.cost*C.chargeMultiplier)&&player.wait<=0){
        player.charge=Math.min(1,player.charge+STEP/C.chargeSeconds)
        if(player.charge>=1-1e-8){player.charge=0;chargeSpent=true;cast(player.activeSlot,true)}
      }else player.charge=0
    }else if(held&&player.activeSlot!=='sword')player.charge=0
    if(input.dashPressed&&player.dashCD<=0&&player.energy>=M.dashEnergy){
      player.dash=M.dashSeconds;player.dashCD=M.dashCooldown;player.energy-=M.dashEnergy
      // The native controller supplies observed world-space velocity.
      // Copy the original directional dodge: lateral/backward movement
      // takes precedence over camera direction above .5 m/s.
      const vx=input.velocityX,vz=input.velocityZ,speed=Math.hypot(vx,vz)
      player.dashDirection=Number.isFinite(speed)&&speed>.5
        ?{x:vx/speed,z:vz/speed}:{x:Math.sin(player.yaw),z:-Math.cos(player.yaw)}
      emit('dash',{direction:player.dashDirection})
    }
    if(input.interactPressed)interact()
    if(mode!=='play')return
    const sprint=player.run&&player.actualSpeed>.05&&player.energy>1.5&&!block&&!player.aim&&!player.walk
    player.energy=clamp(player.energy+STEP*(sprint?C.energySprint:block?C.energyGuard:C.energyIdle),0,100)
    player.mana=Math.min(100,player.mana+STEP*C.manaRegen)
    if(!held&&(input.primaryPressed||input.primaryHeld)&&!player.charge){
      if(player.activeSlot==='sword')sword()
      else cast(player.activeSlot)
    }
    waves(STEP);ai(STEP);updateProjectiles(STEP)
  }
  function step(dt,input={}){
    if(!Number.isFinite(dt)||dt<0||dt>.25)throw RangeError('Invalid game step')
    if(mode!=='play')return
    for(const key of ['primaryPressed','interactPressed','dashPressed'])if(input[key])pending[key]=true
    for(const key of ['slot','cycle'])if(input[key]!=null)pending[key]=input[key]
    remainder+=dt
    while(remainder+1e-9>=STEP&&mode==='play'){
      remainder=Math.max(0,remainder-STEP)
      tick({...input,...pending});pending={}
      input={...input,primaryPressed:false,interactPressed:false,dashPressed:false,slot:undefined,cycle:undefined}
    }
  }
  function snapshot(){
    const t=target(),near=nearby(),completed=progress.lit.length+Number(progress.bossDefeated)
    const stage=currentTorch()?'farol':progress.bossDefeated?'exit':'boss'
    const focused=mode==='play'?chooseTarget(20,.051):null
    const title=stage==='farol'?(progress.lit.length===0?'Acenda o primeiro farol · E':
      'Aponte para o farol e use '+(selvaGifts[progress.origin]?.name??'seu dom')+' · '+(selvaGifts[progress.origin]?.key??'')+' + clique'):
      stage==='boss'?'Supere a Fome da Loba':'Descer ao Aqueronte'
    const active=mode==='play'
    const pressure=progress.bossDefeated?null:{...referenceWavePressure(progress.lit.length,4),count:enemies.length,delay:Math.max(0,waveDelay)}
    const movement={allowSprint:active&&player.energy>1.5&&!player.shield&&!player.aim&&!player.walk,
      speedMultiplier:active?(player.shield?M.guardSpeed/M.walkSpeed:1)*(player.aim?M.aimMultiplier:player.walk?M.slowMultiplier:1):0,
      dashSpeed:active&&player.dash>0?M.dashSpeed:0,dashDirection:clone(player.dashDirection)}
    return clone({mode,time:time(),origin:progress.origin,memories:progress.memories,stats:progress.stats,dialogue:activeDialogue,
      player:{position:player.position,yaw:player.yaw,pitch:player.pitch,hp:player.hp,max:player.max,mana:player.mana,energy:player.energy,
        activeSlot:player.activeSlot,charge:player.charge,guard:player.guard,shield:player.shield,dash:Math.max(0,player.dash),
        dashCD:Math.max(0,player.dashCD),movement},
      slots:selvaSlots.map((id,i)=>({id,key:String(i+1),name:id==='sword'?'Espada':selvaGifts[id].name,available:unlock(id),
        rank:id==='sword'?1:rank(id),cooldown:id==='sword'?Math.max(0,player.wait):remaining(id),cost:spec(id)?.cost??0,
        alt:selvaGifts[id]?.alt??'Guarda glacial',color:selvaGifts[id]?.color??'#fafafa'})),
      mission:{stage,pressure,title:'Etapa '+Math.min(completed+1,4)+'/4 · '+title,completed,total:4,target:point(t),nearby:near?{kind:near.kind,id:near.id??null,label:near.label}:null,
        distance:dist(player.position,t),finished:progress.bossDefeated},
      torches:torches.map(o=>({...o,lit:progress.lit.includes(o.id)})),
      enemies:enemies.map(e=>({id:e.id,kind:e.kind,x:e.x,y:e.y,z:e.z,yaw:e.yaw,hp:e.hp,max:e.max,boss:e.boss,
        phase:e.phase,phaseTitle:e.boss?phaseNames[e.phase-1]:null,phaseHint:e.boss?phaseLines[e.phase-1]:null,awake:e.awake,action:e.action,frozen:e.frozenUntil>time(),stun:Math.max(0,e.stun),exposed:e.exposed>time(),fall:Math.max(0,e.fall)})),
      focusedEnemy:focused&&!focused.boss?{id:focused.id,kind:focused.kind,hp:focused.hp,max:focused.max}:null,
      guide:{id:guide.id,kind:guide.kind,x:guide.x,y:guide.y,z:guide.z,yaw:guide.yaw,action:guide.action},
      projectiles:projectiles.map(b=>({id:b.id,kind:b.kind,x:b.x,y:b.y,z:b.z,heavy:b.heavy})),
      warnings:warnings.map(w=>({...w})),star:star?{...star,taken:progress.starTaken}:null,exit:{...exit,unlocked:progress.bossDefeated}})
  }
  return {chooseGift,selectSlot,cycleSlot,improveGift,pause,answer,endDialogue,restart,reset,step,snapshot,save,
    drainEvents(){const result=events;events=[];return result}}
}
