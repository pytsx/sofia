import {Entity,Color,StandardMaterial} from '@sofia/engine/playcanvas';

const FILES={'onça':'onca.glb','leão':'leao.glb','loba':'loba.glb','Fome da Loba':'fome-da-loba.glb',sword:'pilgrim-sword.glb',staff:'virgil-staff.glb'};
const degrees=180/Math.PI;
const load=(app,url)=>new Promise((resolve,reject)=>app.assets.loadFromUrl(url,'container',(error,asset)=>error?reject(error):resolve(asset)));

/** Actual source geometry/animation is loaded once; state snapshots own
 * positions, phase, and lifespan. No browser-side game decisions. */
export async function createLegacyVisuals(app,url,guideAsset,{loadAsset=load}={}){
  const assets=new Map(),live=new Map(),effects=new Map(),temporary=[];
  for(const [kind,file] of Object.entries(FILES))assets.set(kind,await loadAsset(app,url(file)));
  const group=new Entity('Selva — native gameplay visuals');app.root.addChild(group);
  const material=(name,hex)=>{
    const m=new StandardMaterial();m.name=name;m.diffuse=new Color().fromString(hex);
    m.emissive=new Color().fromString(hex);m.emissiveIntensity=2.5;m.useLighting=false;m.update();
    return m;
  };
  const colors={fire:material('Brasa','#ff8e34'),ice:material('Geada','#83dfff'),pull:material('Laço','#7cf1c6'),holy:material('Virgílio','#f0d38d')};
  const createActor=(asset,name,clips)=>{
    const root=new Entity(name),render=asset.resource.instantiateRenderEntity({castShadows:true,receiveShadows:true});
    root.addChild(render);group.addChild(root);
    render.setLocalEulerAngles(0,180,0);
    const tracks=new Map(asset.resource.animations.map(a=>[a.resource.name,a.resource]));
    render.addComponent('anim',{activate:true});
    for(const [slot,clip] of Object.entries(clips)){
      if(!tracks.has(clip))throw Error('Missing authored clip '+clip);
      render.anim.assignAnimation(slot,tracks.get(clip));
    }
    render.anim.baseLayer.play('idle');
    return {root,render,motion:'idle',setMotion(motion){if(motion!==this.motion){this.motion=motion;render.anim.baseLayer.transition(motion,.1);}}};
  };
  const attachProp=(kind,parent)=>{
    const asset=assets.get(kind),node=asset.resource.instantiateRenderEntity({castShadows:true,receiveShadows:true});
    parent.addChild(node);return node;
  };
  const attachSword=character=>{
    const hand=character.visual.findByName('hand_r');if(!hand)throw Error('Missing authored right hand rig');
    const node=attachProp('sword',hand);node.setLocalPosition(0,0,.118);node.setLocalEulerAngles(90,0,0);node.setLocalScale(.88,.88,.88);return node;
  };
  // The legacy guide's exact old head/outfit have not been exported. Use
  // the already licensed native humanoid and actual original staff visibly
  // as an explicit art approximation (not an invisible gameplay actor).
  const guide=createActor(guideAsset,'Virgílio',{idle:'Idle',walk:'Run'});
  const staff=attachProp('staff',guide.render);
  staff.setLocalPosition(.025,.9,-.139);staff.setLocalEulerAngles(0,0,.459*degrees);
  function actorFor(e){
    const asset=assets.get(e.kind);if(!asset)throw Error('No original native actor asset: '+e.kind);
    const actor=createActor(asset,e.kind,{idle:'Idle',walk:'Walk',attack:'Attack'});
    live.set(e.id,actor);return actor;
  }
  const pose=(actor,e)=>{
    actor.root.setPosition(e.x,e.y,e.z);actor.root.setEulerAngles(0,-e.yaw*degrees,0);
    const action=e.action;
    actor.setMotion(['windup','attack','leap','cast'].includes(action)&&actor!==guide?'attack':
      ['walk','charge','leap'].includes(action)?'walk':'idle');
    actor.render.anim.speed=e.frozen||action==='dead'?0:1;
    actor.render.setLocalEulerAngles(action==='dead'?Math.min(85,(1.12-(e.fall??0))*80):0,180,0);
  };
  const createEffect=(name,color,type='sphere')=>{
    const node=new Entity(name);node.addComponent('render',{type,material:colors[color]??colors.fire,castShadows:false,receiveShadows:false});
    group.addChild(node);return node;
  };
  function sync(snapshot){
    pose(guide,snapshot.guide);
    const seen=new Set();
    for(const e of snapshot.enemies){const a=live.get(e.id)??actorFor(e);seen.add(e.id);pose(a,e);}
    for(const [id,a] of live)if(!seen.has(id)){a.root.destroy();live.delete(id);}
    const wanted=new Set();
    for(const p of snapshot.projectiles){const key='p'+p.id;wanted.add(key);const node=effects.get(key)??createEffect('Dom · '+p.kind,p.kind);effects.set(key,node);node.setPosition(p.x,p.y,p.z);node.setLocalScale(p.heavy?.34:.18,p.heavy?.34:.18,p.heavy?.34:.18);}
    for(const w of snapshot.warnings){const key='w'+w.id;wanted.add(key);const node=effects.get(key)??createEffect('Área de ataque',w.kind,'torus');effects.set(key,node);node.setPosition(w.x,w.y+.11,w.z);node.setLocalScale(w.r*2,.20,w.r*2);}
    for(const [key,node] of effects)if(!wanted.has(key)){node.destroy();effects.delete(key);}
    for(let i=temporary.length-1;i>=0;i--){const t=temporary[i];if(snapshot.time>=t.until||snapshot.time<t.start){t.node.destroy();temporary.splice(i,1);}else {const scale=t.radius*2*Math.max(.1,Math.min(1,(snapshot.time-t.start)/.35));t.node.setLocalScale(scale,.15,scale);}}
  }
  function event(e,time){
    // Visual-only native ring emitted from the actual combat event, never
    // authoritative damage or a change in the original spell rules.
    if(e.type==='nova'&&Number.isFinite(e.radius)&&e.position&&temporary.length<20){
      const node=createEffect('Dom · '+e.id,e.id,'torus');
      node.setPosition(e.position.x,e.position.y+.12,e.position.z);
      temporary.push({node,radius:e.radius,start:time,until:time+.45});
    }
  }
  let disposed=false;
  return {attachSword,sync,event,reset(){for(const a of live.values())a.root.destroy();live.clear();for(const n of effects.values())n.destroy();effects.clear();for(const t of temporary)t.node.destroy();temporary.length=0;},
    dispose(){if(disposed)return;disposed=true;group.destroy();for(const a of assets.values()){a.unload();app.assets.remove(a);}for(const m of Object.values(colors))m.destroy();},
    diagnostics(){return {enemies:live.size,effects:effects.size};}
  };
}
