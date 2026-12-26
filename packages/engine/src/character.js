import {Entity,KEY_W,KEY_A,KEY_S,KEY_D,KEY_UP,KEY_DOWN,KEY_LEFT,KEY_RIGHT,KEY_SHIFT,Vec3} from 'playcanvas';

/** World-space normalized intent relative to the camera's orbit angle. */
export function moveIntent(strafe,forward,yaw){
  if(![strafe,forward,yaw].every(Number.isFinite))throw new TypeError('Invalid movement intent');
  const length=Math.hypot(strafe,forward);
  const scale=length>1?1/length:1;
  strafe*=scale;forward*=scale;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  return {x:strafe*cos-forward*sin,z:-strafe*sin-forward*cos};
}
const approach=(current,target,maxDelta)=>current+Math.sign(target-current)*Math.min(Math.abs(target-current),maxDelta);
const wrapAngle=degrees=>((degrees+180)%360+360)%360-180;
/** Advance a kinematic actor using bounded input; collision authority can be
 * supplied by a game/native physics adapter. This is not a rigidbody solver. */
export function advanceCharacter(state,{strafe,forward,run=false},yaw,dt,{
  walkSpeed=2.3,runSpeed=4.8,acceleration=14,turnSpeed=720,
  heightAt=()=>0,canOccupy=()=>true
}={}){
  if(!Number.isFinite(dt)||dt<0||dt>.1)throw new RangeError('Invalid fixed character step');
  const intent=moveIntent(strafe,forward,yaw),speed=run?runSpeed:walkSpeed;
  const vx=approach(state.vx,intent.x*speed,acceleration*dt);
  const vz=approach(state.vz,intent.z*speed,acceleration*dt);
  let x=state.x,z=state.z;
  if(canOccupy(x+vx*dt,z))x+=vx*dt;
  if(canOccupy(x,z+vz*dt))z+=vz*dt;
  // A stationary/blocked actor does not play a walking cycle.
  const actualSpeed=dt>0?Math.hypot(x-state.x,z-state.z)/dt:0;
  const wantedYaw=Math.hypot(intent.x,intent.z)>.001?
    Math.atan2(-intent.x,-intent.z)*180/Math.PI:state.heading;
  const heading=wrapAngle(state.heading+approach(0,wrapAngle(wantedYaw-state.heading),turnSpeed*dt));
  const y=heightAt(x,z);
  if(!Number.isFinite(y))throw Error('Terrain did not return a finite height');
  return {x,y,z,vx,vz,heading,actualSpeed,motion:actualSpeed<.12?'idle':run&&actualSpeed>walkSpeed+.2?'run':'walk'};
}

/** Asset owns its original skin and authored animation clips. Native
 * PlayCanvas AnimComponent performs blending, not Sofia or game code. */
export async function loadAnimatedCharacter(app,url,options){
  const asset=await new Promise((resolve,reject)=>app.assets.loadFromUrl(url,'container',(error,value)=>error?reject(error):resolve(value)));
  return instantiateAnimatedCharacter(app,asset,options);
}
export function instantiateAnimatedCharacter(app,asset,{
  name='Character',scale=1,forwardOffset=0,clips,hide=[]
}){
  if(!clips?.idle||!clips?.walk||!clips?.run)throw new TypeError('Explicit clip mapping required');
  const root=new Entity(name), visual=asset.resource.instantiateRenderEntity({castShadows:true,receiveShadows:true});
  try{
    visual.setLocalScale(scale,scale,scale);
    visual.setLocalEulerAngles(0,forwardOffset,0);
    root.addChild(visual);app.root.addChild(root);
    for(const node of hide){const entity=visual.findByName(node);if(entity)entity.enabled=false;}
    const tracks=new Map(asset.resource.animations.map(item=>[item.resource.name,item.resource]));
    for(const clip of Object.values(clips))
      if(!tracks.has(clip))throw Error('Required authored animation not found: '+clip);
    visual.addComponent('anim',{activate:true});
    for(const [state,clip] of Object.entries(clips))visual.anim.assignAnimation(state,tracks.get(clip));
    const layer=visual.anim.baseLayer;
    layer.play('idle');
    let active='idle';
    return {
      root,visual,asset,
      get motion(){return active;},
      get animationState(){return layer.activeState;},
      get animationTime(){return layer.activeStateCurrentTime;},
      get clipNames(){return [...tracks.keys()];},
      setMotion(next){
        if(next===active||!Object.hasOwn(clips,next))return;
        layer.transition(next,.18);active=next;
      },
      dispose(){root.destroy();asset.unload();app.assets.remove(asset);}
    };
  }catch(error){root.destroy();asset.unload();app.assets.remove(asset);throw error;}
}

/** Standard third-person follow/orbit camera, with no game-specific scene
 * knowledge. Input travels through PlayCanvas Keyboard and pointer events. */
export function attachThirdPerson(runtime,canvas,character,{
  spawn, heightAt, canOccupy, focusHeight=1.35, distance=4.8, walkSpeed=2.3, runSpeed=4.8
}){
  const app=runtime.app, keyboard=app.keyboard;
  if(!keyboard)throw Error('Third-person input requires a browser runtime');
  let yaw=0,pitch=.32,zoom=distance;
  let state={...spawn,vx:0,vz:0,heading:0,actualSpeed:0,motion:'idle'};
  character.root.setPosition(state.x,state.y,state.z);
  const camera=new Entity('Sofia third-person camera');
  camera.addComponent('camera',{fov:52,nearClip:.12,farClip:180});
  app.root.addChild(camera);
  const target=new Vec3(),desired=new Vec3(),position=new Vec3();
  let activePointer=null,lastX=0,lastY=0,first=true;
  const down=event=>{
    if(activePointer!==null||event.button!==0)return;
    activePointer=event.pointerId;lastX=event.clientX;lastY=event.clientY;
    canvas.setPointerCapture(event.pointerId);canvas.focus({preventScroll:true});
  };
  const move=event=>{
    if(event.pointerId!==activePointer)return;
    yaw-=(event.clientX-lastX)*.005;
    pitch=Math.max(.08,Math.min(.9,pitch+(event.clientY-lastY)*.004));
    lastX=event.clientX;lastY=event.clientY;
  };
  const up=event=>{
    if(activePointer!==event.pointerId)return;
    activePointer=null;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  };
  const wheel=event=>{
    event.preventDefault();
    zoom=Math.max(3.2,Math.min(8,zoom+Math.sign(event.deltaY)*.3));
  };
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',up);
  canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('lostpointercapture',up);
  canvas.addEventListener('wheel',wheel,{passive:false});
  const pressed=(...keys)=>keys.some(key=>keyboard.isPressed(key));
  const fixed=runtime.onFixed(dt=>{
    state=advanceCharacter(state,{
      strafe:Number(pressed(KEY_D,KEY_RIGHT))-Number(pressed(KEY_A,KEY_LEFT)),
      forward:Number(pressed(KEY_W,KEY_UP))-Number(pressed(KEY_S,KEY_DOWN)),
      run:pressed(KEY_SHIFT)
    },yaw,dt,{heightAt,canOccupy,walkSpeed,runSpeed});
    character.root.setPosition(state.x,state.y,state.z);
    character.root.setEulerAngles(0,state.heading,0);
    character.setMotion(state.motion);
  });
  const updateCamera=dt=>{
    target.set(state.x,state.y+focusHeight,state.z);
    const horizontal=Math.cos(pitch)*zoom;
    desired.set(target.x+Math.sin(yaw)*horizontal,target.y+Math.sin(pitch)*zoom,target.z+Math.cos(yaw)*horizontal);
    // Keep camera above terrain; native rendering is independent of locomotion.
    if(heightAt)desired.y=Math.max(desired.y,heightAt(desired.x,desired.z)+.45);
    if(first){position.copy(desired);first=false;}
    else position.lerp(position,desired,1-Math.exp(-14*Math.max(0,dt)));
    camera.setPosition(position);camera.lookAt(target);
  };
  updateCamera(0);
  const frame=runtime.onFrame(updateCamera);
  let disposed=false;
  const dispose=()=>{
    if(disposed)return;disposed=true;
    fixed();frame();camera.destroy();
    canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);
    canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);
    canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('wheel',wheel);
  };
  runtime.defer(dispose);
  return {camera,get state(){return {...state};},get heading(){return yaw;},dispose};
}
