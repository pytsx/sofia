import {Entity,Color,StandardMaterial} from '@sofia/engine/playcanvas';
import {instantiateAnimatedCharacter} from '@sofia/engine';

const FILES={'onça':'onca.glb','leão':'leao.glb','loba':'loba.glb','Fome da Loba':'fome-da-loba.glb',sword:'pilgrim-sword.glb',guide:'virgil.glb'};
const degrees=180/Math.PI;
const load=(app,url)=>new Promise((resolve,reject)=>app.assets.loadFromUrl(url,'container',(error,asset)=>error?reject(error):resolve(asset)));

/** Actual source geometry/animation is loaded once; state snapshots own
 * positions, phase, and lifespan. No browser-side game decisions. */
export async function createLegacyVisuals(app,url,{loadAsset=load}={}){
  const assets=new Map(),live=new Map(),effects=new Map(),temporary=[],actorPool=new Map(),effectPool=new Map();
  for(const [kind,file] of Object.entries(FILES))assets.set(kind,await loadAsset(app,url(file)));
  const group=new Entity('Selva — native gameplay visuals');app.root.addChild(group);
  const material=(name,hex)=>{
    const m=new StandardMaterial();m.name=name;m.diffuse=new Color().fromString(hex);
    m.emissive=new Color().fromString(hex);m.emissiveIntensity=2.5;m.useLighting=false;m.update();
    return m;
  };
  const colors={fire:material('Brasa','#ff8e34'),ice:material('Geada','#83dfff'),pull:material('Laço','#7cf1c6'),holy:material('Virgílio','#f0d38d')};
  const createActor=(asset,name,clips)=>{
    const actor=instantiateAnimatedCharacter(app,asset,{
      name,clips:{...clips,run:clips.run??clips.walk},forwardOffset:180,ownsAsset:false
    });
    group.addChild(actor.root);return actor;
  };
  const attachProp=(kind,parent)=>{
    const asset=assets.get(kind),node=asset.resource.instantiateRenderEntity({castShadows:true,receiveShadows:true});
    parent.addChild(node);return node;
  };
  const attachSword=(character,{legacyGrip=false,sharedSocket=false}={})=>{
    if(sharedSocket){const socket=character.visual.findByName('PilgrimSwordSocket');if(!socket)throw Error('Missing original shared sword socket');
      const node=attachProp('sword',socket);node.setLocalPosition(0,0,0);node.setLocalEulerAngles(0,0,0);node.setLocalScale(1,1,1);return node;}
    const hand=character.visual.findByName('hand_r');if(!hand)throw Error('Missing authored right hand rig');
    const node=attachProp('sword',hand);node.setLocalPosition(legacyGrip?-.048:0,legacyGrip?.094:0,legacyGrip?.123:.118);node.setLocalEulerAngles(90,0,0);node.setLocalScale(.88,.88,.88);return node;
  };
  // Exact source costume, hood, face, halo and original staff are embedded
  // in the approved original guide. Never duplicate a second staff prop.
  const guide=createActor(assets.get('guide'),'Virgílio',{idle:'Idle',walk:'Walk',run:'Run',talk:'Talk',cast:'Cast'});
  let talkUntil=0;
  // Native clones share loaded mesh/animation assets. Prewarm one of each
  // authored enemy during loading rather than creating all its components
  // on the first combat frame. Inactive clones are strictly bounded.
  const enemyKinds=['onça','leão','loba','Fome da Loba'];
  const newEnemy=kind=>{
    const asset=assets.get(kind);if(!asset)throw Error('No original native actor asset: '+kind);
    const actor=createActor(asset,kind,{idle:'Idle',walk:'Walk',attack:'Attack'});
    actor.kind=kind;return actor;
  };
  const poolLimit=kind=>kind==='Fome da Loba'?1:2;
  function releaseActor(actor){
    actor.clearAction();actor.setMotion('idle',0);actor.actionUntil=0;actor.gameAction=null;actor.held=false;
    actor.root.enabled=false;actor.root.name='Pooled '+actor.kind;
    const pool=actorPool.get(actor.kind)??[];
    if(pool.length>=poolLimit(actor.kind))actor.dispose();else{pool.push(actor);actorPool.set(actor.kind,pool);}
  }
  for(const kind of enemyKinds)releaseActor(newEnemy(kind));
  function actorFor(e){
    const pool=actorPool.get(e.kind),actor=pool?.pop()??newEnemy(e.kind);
    actor.root.name=e.kind;actor.root.enabled=true;live.set(e.id,actor);return actor;
  }
  const pose=(actor,e,time)=>{
    actor.root.setPosition(e.x,e.y,e.z);actor.root.setEulerAngles(0,-e.yaw*degrees,0);
    const action=e.action,changed=actor.gameAction!==action;
    if(changed){actor.gameAction=action;actor.actionStarted=time;actor.held=false;}
    if(actor===guide){
      if(changed&&action==='cast'){
        actor.setAction('Cast',{speed:1,blend:.06,restart:true});actor.actionUntil=time+.5;
      }else if(time>=(actor.actionUntil??0)){
        actor.clearAction();actor.setMotion(action==='walk'?'walk':time<talkUntil?'talk':'idle',2);
      }
      return;
    }
    // Original authored action is rendered once for an actual strike. A
    // windup pauses at a verified authored early pose to distinguish the
    // warning from the strike; no art timing triggers game damage.
    if(changed&&action==='windup'){
      actor.setAction('Attack',{speed:1,blend:.06,restart:true});actor.actionUntil=0;
    }else if(changed&&['attack','leap'].includes(action)){
      actor.setAction('Attack',{speed:1.25,blend:.035,restart:true});actor.actionUntil=time+.38;
    }else if(action==='windup'){
      if(!actor.held&&time-actor.actionStarted>=.12){
        actor.freezeAnimationAt(Math.min(.12,actor.actionDuration));actor.held=true;
      }
    }else if(time>=(actor.actionUntil??0)||['charge','dead','frozen','stunned'].includes(action)){
      actor.clearAction();actor.setMotion(['walk','charge','leap'].includes(action)?'walk':'idle',action==='charge'?6:3);
    }
    if(e.frozen||action==='dead'||action==='stunned')actor.visual.anim.speed=0;
    actor.visual.setLocalEulerAngles(action==='dead'?Math.min(85,(1.12-(e.fall??0))*80):0,180,0);
  };
  const createEffect=(name,color,type='sphere')=>{
    const pool=effectPool.get(type),node=pool?.pop()??new Entity(name);
    if(!node.render){node.addComponent('render',{type,material:colors[color]??colors.fire,castShadows:false,receiveShadows:false});group.addChild(node);}
    node.name=name;node.render.material=colors[color]??colors.fire;node.enabled=true;return node;
  };
  const releaseEffect=node=>{
    const type=node.render.type,pool=effectPool.get(type)??[];
    if(pool.length>=12){node.destroy();return;}node.enabled=false;pool.push(node);effectPool.set(type,pool);
  };
  function sync(snapshot){
    pose(guide,snapshot.guide,snapshot.time);
    const seen=new Set();
    for(const e of snapshot.enemies){const a=live.get(e.id)??actorFor(e);seen.add(e.id);pose(a,e,snapshot.time);}
    for(const [id,a] of live)if(!seen.has(id)){releaseActor(a);live.delete(id);}
    const wanted=new Set();
    for(const p of snapshot.projectiles){const key='p'+p.id;wanted.add(key);const node=effects.get(key)??createEffect('Dom · '+p.kind,p.kind);effects.set(key,node);node.setPosition(p.x,p.y,p.z);node.setLocalScale(p.heavy?.34:.18,p.heavy?.34:.18,p.heavy?.34:.18);}
    for(const w of snapshot.warnings){const key='w'+w.id;wanted.add(key);const node=effects.get(key)??createEffect('Área de ataque',w.kind,'torus');effects.set(key,node);node.setPosition(w.x,w.y+.11,w.z);node.setLocalScale(w.r*2,.20,w.r*2);}
    for(const [key,node] of effects)if(!wanted.has(key)){releaseEffect(node);effects.delete(key);}
    for(let i=temporary.length-1;i>=0;i--){const t=temporary[i];if(snapshot.time>=t.until||snapshot.time<t.start){releaseEffect(t.node);temporary.splice(i,1);}else {const scale=t.radius*2*Math.max(.1,Math.min(1,(snapshot.time-t.start)/.35));t.node.setLocalScale(scale,.15,scale);}}
  }
  function event(e,time){
    // Visual-only native ring emitted from the actual combat event, never
    // authoritative damage or a change in the original spell rules.
    if(e.type==='dialogue'&&e.speaker==='Virgílio')talkUntil=time+Math.min(5,2+String(e.message).length*.035);
    if(e.type==='nova'&&Number.isFinite(e.radius)&&e.position&&temporary.length<20){
      const node=createEffect('Dom · '+e.id,e.id,'torus');
      node.setPosition(e.position.x,e.position.y+.12,e.position.z);
      temporary.push({node,radius:e.radius,start:time,until:time+.45});
    }
  }
  let disposed=false;
  return {attachSword,sync,event,reset(){talkUntil=0;guide.clearAction();guide.actionUntil=0;guide.gameAction=null;for(const a of live.values())releaseActor(a);live.clear();for(const n of effects.values())releaseEffect(n);effects.clear();for(const t of temporary)releaseEffect(t.node);temporary.length=0;},
    dispose(){if(disposed)return;disposed=true;group.destroy();for(const a of assets.values()){a.unload();app.assets.remove(a);}for(const m of Object.values(colors))m.destroy();},
    diagnostics(){return {enemies:live.size,effects:effects.size};}
  };
}
