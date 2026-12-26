import {Entity,Vec3,Color,LAYERID_WORLD} from '@sofia/engine/playcanvas';
import {createVfxResources,validPoint} from '@sofia/engine/vfx';
const TAU=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
// Original spell palette/scale language from Travessia f23870a9 magia.js.
export const SELVA_VFX=Object.freeze({
 fire:Object.freeze({color:'#ff7723',inner:'#fff2ae',light:'#ff8a3d',radius:.045}),
 ice:Object.freeze({color:'#79dfff',inner:'#e4fbff',light:'#9ddfff',radius:.045}),
 pull:Object.freeze({color:'#79efc6',inner:'#e2fff1',light:'#8eeed2',radius:.045}),
 sword:Object.freeze({color:'#f4cf8a',inner:'#fff4cf',light:'#f6d598',radius:.05}),
 enemy:Object.freeze({color:'#ff4050',inner:'#ffc7ad',light:'#ff6258',radius:.05})
});
const gift=id=>Object.hasOwn(SELVA_VFX,id)?SELVA_VFX[id]:SELVA_VFX.enemy;
const at=(entity,p)=>entity.setPosition(p.x,p.y,p.z);
const center=(p,dy=0)=>({x:p.x,y:p.y+dy,z:p.z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
/** Pose-derived left palm. Follows the genuine rig's hand and middle finger joint when available. */
export function nativePalmPosition(hand,camera){
 const p=hand?.getPosition?.();if(!validPoint(p))return null;const finger=hand.findByName?.('middle_01_l')?.getPosition?.(),up=camera?.up;
 const base=validPoint(finger)?new Vec3().lerp(p,finger,.62):new Vec3(p.x,p.y,p.z);
 if(validPoint(up))base.addScaled(up,.035);else base.y+=.035;return base;
}
/** Real snapshot/event driven presentation only, no mutation of gameplay or native game lights. */
export function createSelvaVfx(app,{worldPalm,viewPalm,viewLayerId,worldCamera,viewCamera,lowQuality=false,sceneryTorches=[]}={}){
 if(!worldPalm||!viewPalm||!Number.isInteger(viewLayerId))throw new TypeError('Exact native world/view palms and layer required');
 const kit=createVfxResources(app,{name:'Selva native magic and flames'}),root=kit.root,limits={impacts:lowQuality?3:6,projectiles:lowQuality?5:10,flames:lowQuality?4:8,cues:lowQuality?2:4,tethers:lowQuality?2:3};
 let disposed=false,lastTime=0,castTime=-Infinity,castPower=0,castKind='fire',impactCursor=0;
 function palm(name,layers,camera,bone){
  const parent=new Entity(name);root.addChild(parent);parent.enabled=false;
  const core=kit.meshEntity(name+' core','core',SELVA_VFX.fire.inner,{parent,layers}),shard=kit.meshEntity(name+' frost crystal','shard',SELVA_VFX.ice.inner,{parent,layers}),halo=kit.meshEntity(name+' soft halo','plane',SELVA_VFX.fire.color,{parent,layers,kind:'halo'});
  const rings=Array.from({length:3},(_,i)=>kit.meshEntity(name+' orbit '+i,'ring',SELVA_VFX.fire.color,{parent,layers}));
  // Native particles trail with the rig; integrated headless tests still see actual authored mesh orbits.
  const sparks=kit.emitter(name+' sparks',{parent,layers,count:lowQuality?12:24,lifetime:.65,color:SELVA_VFX.fire.color,localSpace:true,velocity:[0,.17,0],spread:.025,scale:.018});
  const point=new Entity(name+' local light');point.addComponent('light',{type:'omni',color:new Color(1,.45,.14),intensity:.7,range:layers[0]===viewLayerId ? .36 : 2,castShadows:false,layers});root.addChild(point);point.enabled=false;
  return {parent,core,shard,halo,rings,sparks,point,camera,bone,kind:null};
 }
 const world=palm('Brasa — world palm',[LAYERID_WORLD],worldCamera,worldPalm),view=palm('Brasa — viewmodel palm',[viewLayerId],viewCamera,viewPalm);
 function updatePalm(p,on,lightOn,id,charge,time){
  const position=nativePalmPosition(p.bone,p.camera),valid=!!position;p.parent.enabled=on&&valid;p.point.enabled=lightOn&&valid;if(!valid)return;
  if(!on&&!lightOn)return;at(p.parent,position);at(p.point,position);const profile=gift(id);
  if(id!==p.kind){p.kind=id;p.core.setColor(profile.inner);p.halo.setColor(profile.color);for(const ring of p.rings)ring.setColor(profile.color);p.sparks.setColor(profile.color);p.point.light.color=new Color().fromString(profile.light);}
  p.point.light.intensity=(p===view ? .5 : .8)*(1+charge*1.1);p.point.light.range=p===view ? .36 : 2+charge*.75;
  p.sparks.setEnabled(on);if(!on)return;
  const r=profile.radius*(1+charge*.75),flicker=.92+.08*Math.sin(time*14);p.core.entity.enabled=id!=='ice';p.shard.entity.enabled=id==='ice';p.core.setScale(r*.28*flicker);p.core.setOpacity(.9);p.shard.setScale(r*.38,r*.95,r*.38);p.shard.entity.setLocalEulerAngles(45,time*160,30);p.shard.setOpacity(.9);p.halo.setScale(r*3.6,1,r*3.6);p.halo.setOpacity(.68);p.halo.face(p.camera);
  for(let i=0;i<3;i++){const ring=p.rings[i],size=r*(1+i*.19);ring.setScale(size);ring.entity.setLocalEulerAngles(45+i*38+time*(50+i*12),time*(72-i*9)+i*60,i*83-time*40);ring.setOpacity(.68+charge*.22);}
 }
 function impactSlot(i){const node=new Entity('Combat radiance '+i);root.addChild(node);node.enabled=false;const halo=kit.meshEntity('Impact halo','plane',SELVA_VFX.fire.color,{parent:node,kind:'halo'}),ring=kit.meshEntity('Impact ring','circle',SELVA_VFX.fire.color,{parent:node}),particles=kit.emitter('Impact sparks',{parent:node,loop:false,count:lowQuality?12:28,localSpace:false,lifetime:.42,velocity:[0,1.4,0],spread:.12,scale:.073,stretch:.08});return {node,halo,ring,particles,start:0,until:0,size:1};}
 const impacts=Array.from({length:limits.impacts},(_,i)=>impactSlot(i));
 const projectileSlots=Array.from({length:limits.projectiles},(_,i)=>{const halo=kit.meshEntity('Projectile soft trail '+i,'plane',SELVA_VFX.fire.color,{kind:'halo'});halo.entity.enabled=false;return {halo,id:null,kind:null};});
 function flameSlot(i){const node=new Entity('Torch flame '+i);root.addChild(node);node.enabled=false;const outer=kit.meshEntity('Flame warm body','plane','#ff6419',{parent:node,kind:'flame'}),inner=kit.meshEntity('Flame hot core','plane','#ffdb71',{parent:node,kind:'flame'});const sparks=kit.emitter('Torch embers',{parent:node,localSpace:true,count:lowQuality?8:16,lifetime:1.3,velocity:[0,.75,0],spread:.12,scale:.055,color:'#ff913b'});return {node,outer,inner,sparks,id:null};}
 const flames=Array.from({length:limits.flames},(_,i)=>flameSlot(i));
 const cues=Array.from({length:limits.cues},(_,i)=>{const node=new Entity('Native attack tell '+i);root.addChild(node);node.enabled=false;const ring=kit.meshEntity('Enemy windup arc','ring',SELVA_VFX.enemy.color,{parent:node}),halo=kit.meshEntity('Enemy charge glow','plane',SELVA_VFX.enemy.color,{parent:node,kind:'halo'});return {node,ring,halo};});
 const tethers=Array.from({length:limits.tethers},(_,i)=>{const beam=kit.meshEntity('Laço — bound target '+i,'beam',SELVA_VFX.pull.color);beam.entity.enabled=false;return {beam,targetId:null,until:0,start:0};});

 function burst(position,id,time,size=.5){if(!validPoint(position)||!Number.isFinite(time))return;const effect=impacts.find(e=>!e.node.enabled)??impacts[impactCursor++%limits.impacts],profile=gift(id);effect.start=time;effect.until=time+.55;effect.size=Math.max(.12,Math.min(2.8,size));at(effect.node,position);effect.node.enabled=true;effect.halo.setColor(profile.color);effect.ring.setColor(profile.inner);effect.particles.setColor(profile.color);effect.particles.burst();}
 function event(e,snapshot){if(disposed||!e||!snapshot||!Number.isFinite(snapshot.time))return;const time=snapshot.time;
  if(e.type==='cast'&&['fire','ice','pull'].includes(e.id)){castTime=time;castPower=e.heavy?1.6:1;castKind=e.id;}
  else if(e.type==='damage'&&validPoint(e.position)&&e.id!=='player'&&e.amount>0)burst(center(e.position,.55),e.kind==='espada'?'sword':e.kind,time,Math.min(1,Math.max(.3,e.amount*.012)));
  else if(e.type==='nova'&&validPoint(e.position))burst(center(e.position,.28),e.id,time,Math.min(2.8,(e.radius??1)*.32));
  else if(e.type==='farol'&&validPoint(e.position))burst(center(e.position,1.6),'fire',time,.7);
  else if(e.type==='tether'&&validPoint(e.position)&&e.targetId!=null){burst(center(e.position,.5),'pull',time,.65);const slot=tethers.find(t=>t.targetId===e.targetId)||tethers.find(t=>!t.beam.entity.enabled)||tethers.reduce((a,b)=>a.until<=b.until?a:b);slot.targetId=e.targetId;slot.start=time;slot.until=time+.44;slot.beam.entity.enabled=true;}

 }
 function syncProjectiles(snapshot,camera){const eye=camera?.getPosition?.(),items=(snapshot.projectiles??[]).filter(validPoint).slice();if(validPoint(eye))items.sort((a,b)=>distance(a,eye)-distance(b,eye));const selected=items.slice(0,limits.projectiles);for(let i=0;i<projectileSlots.length;i++){const slot=projectileSlots[i],p=selected[i];slot.halo.entity.enabled=!!p;if(!p){slot.id=null;continue;}if(slot.kind!==p.kind){slot.kind=p.kind;slot.halo.setColor(gift(p.kind).color);}slot.id=p.id;at(slot.halo.entity,p);const size=p.heavy?1.08:.55;slot.halo.setScale(size,1,size);slot.halo.setOpacity(.7);slot.halo.face(camera);}}
 function syncFlames(snapshot,camera,time){const eye=camera?.getPosition?.(),list=[];
  for(const t of snapshot.torches??[])if(t.lit&&validPoint(t))list.push({id:'farol:'+t.id,position:center(t,1.46),size:1});
  for(let i=0;i<Math.min(sceneryTorches.length,64);i++){const v=sceneryTorches[i],position=v?.position??v;if(validPoint(position))list.push({id:'torch:'+i,position,size:.8});}
  if(validPoint(eye))list.sort((a,b)=>distance(a.position,eye)-distance(b.position,eye));const selected=list.filter(x=>!validPoint(eye)||distance(x.position,eye)<42).slice(0,limits.flames);
  for(let i=0;i<flames.length;i++){const slot=flames[i],v=selected[i];slot.node.enabled=!!v;if(!v){slot.id=null;slot.sparks.setEnabled(false);continue;}const changed=slot.id!==v.id;slot.id=v.id;at(slot.node,v.position);const s=v.size,phase=time*9+i*2.37,k=.92+.12*Math.sin(phase)+.08*Math.sin(phase*2.7);slot.outer.entity.setLocalPosition(.025*Math.sin(phase),.30*s,0);slot.outer.setScale(.34*s*k,1,.88*s*k);slot.outer.setOpacity(.83);slot.outer.face(camera);slot.inner.entity.setLocalPosition(.015*Math.sin(phase*1.7),.21*s,0);slot.inner.setScale(.18*s,k,.58*s*k);slot.inner.setOpacity(.9);slot.inner.face(camera);slot.sparks.setEnabled(true);if(changed)slot.sparks.restart();}}
 function syncEnemyCues(snapshot,time){const eye=worldCamera?.getPosition?.(),enemies=(snapshot.enemies??[]).filter(e=>e.hp>0&&e.awake&&validPoint(e)&&['windup','charge','leap'].includes(e.action));if(validPoint(eye))enemies.sort((a,b)=>distance(a,eye)-distance(b,eye));for(let i=0;i<cues.length;i++){const cue=cues[i],hit=enemies[i];cue.node.enabled=!!hit;if(!hit)continue;const size=hit.boss?1.1:.51,p= center(hit,hit.boss?1.65:.92);at(cue.node,p);const k=.75+.25*Math.sin(time*16);cue.ring.setScale(size*(.9+.15*k));cue.ring.entity.setLocalEulerAngles(66,-hit.yaw*180/Math.PI,time*125);cue.ring.setOpacity(hit.action==='windup'?.88:.6);cue.halo.setScale(size*2.6,1,size*2.6);cue.halo.setOpacity(.47+.2*k);cue.halo.face(worldCamera);}}
 function syncTethers(snapshot,time,mode){const a=nativePalmPosition(mode==='first'?viewPalm:worldPalm,mode==='first'?viewCamera:worldCamera);for(const s of tethers){if(!s.beam.entity.enabled)continue;const target=(snapshot.enemies??[]).find(e=>e.id===s.targetId&&validPoint(e));if(!a||!target||time>=s.until){s.beam.entity.enabled=false;s.targetId=null;continue;}const b=center(target,target.boss?1.3:.65),length=distance(a,b);if(length<.04||length>30){s.beam.entity.enabled=false;continue;}at(s.beam.entity,{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});s.beam.entity.lookAt(b.x,b.y,b.z);s.beam.entity.rotateLocal(90,0,0);s.beam.setScale(.014,length,.014);s.beam.setOpacity(.9*(1-clamp((time-s.start)/.44)));}}
 function update(dt,snapshot,{view:mode='first'}={}){
  if(disposed||!snapshot||!Number.isFinite(snapshot.time))return;const time=snapshot.time;if(time<lastTime)reset();lastTime=time;
  const p=snapshot.player??{},id=p.activeSlot,magic=['fire','ice','pull'].includes(id),alive=snapshot.mode==='play'&&p.hp>0;const age=time-castTime,pulse=age>=0&&age<.45?Math.sin(Math.PI*age/.45)*castPower:0,charge=clamp(p.charge)+Math.max(0,pulse),visualId=age>=0&&age<.45?castKind:id;
  updatePalm(world,alive&&magic&&mode!=='first',alive&&magic,visualId,charge,time);updatePalm(view,alive&&magic&&mode==='first',alive&&magic&&mode==='first',visualId,charge,time);
  syncProjectiles(snapshot,worldCamera);syncFlames(snapshot,worldCamera,time);syncEnemyCues(snapshot,time);syncTethers(snapshot,time,mode);
  for(const e of impacts){if(!e.node.enabled)continue;if(time>=e.until){e.node.enabled=false;e.particles.setEnabled(false);continue;}const t=clamp((time-e.start)/(e.until-e.start)),size=e.size*(.28+1.2*t);e.halo.setScale(size*2,1,size*2);e.halo.setOpacity((1-t)*.85);e.halo.face(worldCamera);e.ring.setScale(size);e.ring.setOpacity((1-t)*.75);e.ring.entity.setLocalEulerAngles(75,30+time*180,0);}
 }
 function reset(){lastTime=0;castTime=-Infinity;castPower=0;for(const p of [world,view]){p.parent.enabled=false;p.point.enabled=false;p.sparks.setEnabled(false);}for(const e of impacts){e.node.enabled=false;e.particles.setEnabled(false);}for(const s of projectileSlots)s.halo.entity.enabled=false;for(const f of flames){f.node.enabled=false;f.sparks.setEnabled(false);}for(const c of cues)c.node.enabled=false;for(const t of tethers){t.beam.entity.enabled=false;t.targetId=null;}}
 return {update,event,handleEvents(events,snapshot){for(const e of events)event(e,snapshot);},reset,dispose(){if(disposed)return;disposed=true;kit.dispose();},diagnostics(){return {nativeParticles:kit.nativeParticles,worldPalm:world.parent.enabled,viewPalm:view.parent.enabled,impacts:impacts.filter(e=>e.node.enabled).length,projectiles:projectileSlots.filter(s=>s.halo.entity.enabled).length,flames:flames.filter(f=>f.node.enabled).length,cues:cues.filter(c=>c.node.enabled).length,tethers:tethers.filter(t=>t.beam.entity.enabled).length,limits:{...limits}};}};
}
