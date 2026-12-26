import {Entity} from 'playcanvas';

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
// Divina's intended traversal pace; the engine applies vector acceleration
// rather than per-axis acceleration so diagonals don't accelerate faster.
export const responsiveMovement=Object.freeze({
  walkSpeed:4.75,runSpeed:7.35,acceleration:42,braking:60,reversal:68,turnSpeed:1080
});
/** Advance a kinematic actor using bounded input; collision authority can be
 * supplied by a game/native physics adapter. This is not a rigidbody solver. */
export function advanceCharacter(state,{strafe,forward,run=false,jump=false},yaw,dt,{
  walkSpeed=responsiveMovement.walkSpeed,runSpeed=responsiveMovement.runSpeed,
  acceleration=responsiveMovement.acceleration,braking=responsiveMovement.braking,
  reversal=responsiveMovement.reversal,turnSpeed=responsiveMovement.turnSpeed,
  heightAt=()=>0,canOccupy=()=>true,speedMultiplier=1,overrideVelocity=null,externalVelocity=null,solveMovement=null,jumpSpeed=5.9,gravity=16
}={}){
  if(!Number.isFinite(dt)||dt<0||dt>.1)throw new RangeError('Invalid fixed character step');
  if(![walkSpeed,runSpeed,acceleration,braking,reversal,turnSpeed].every(v=>Number.isFinite(v)&&v>0)||
     runSpeed<walkSpeed||runSpeed>20||!Number.isFinite(speedMultiplier)||speedMultiplier<0||speedMultiplier>1.5||
     ![jumpSpeed,gravity].every(v=>Number.isFinite(v)&&v>0))throw new RangeError('Invalid movement profile');
  const intent=moveIntent(strafe,forward,yaw),speed=(run?runSpeed:walkSpeed)*speedMultiplier;
  const targetX=intent.x*speed,targetZ=intent.z*speed;
  const deltaX=targetX-state.vx,deltaZ=targetZ-state.vz,change=Math.hypot(deltaX,deltaZ);
  const rate=Math.hypot(targetX,targetZ)<.001?braking:
    state.vx*targetX+state.vz*targetZ<0?reversal:acceleration;
  const response=change>0?Math.min(1,rate*dt/change):1;
  let vx=state.vx+deltaX*response,vz=state.vz+deltaZ*response;
  let x=state.x,z=state.z;
  // Respect the same world's occupancy even at sprint speed. Short sweeps
  // preserve axis sliding and cannot jump across narrow obstacles in one tick.
  let moveX=vx,moveZ=vz;
  if(overrideVelocity!==null){
    if(![overrideVelocity.x,overrideVelocity.z].every(Number.isFinite)||Math.hypot(overrideVelocity.x,overrideVelocity.z)>30)
      throw new RangeError('Invalid dash velocity');
    moveX=overrideVelocity.x;moveZ=overrideVelocity.z;
  }
  // Independent world current enters the same bounded collision sweep;
  // it does not change the actor's input/dash inertia or next-tick velocity.
  if(externalVelocity!==null){
    if(![externalVelocity.x,externalVelocity.z].every(Number.isFinite)||Math.hypot(externalVelocity.x,externalVelocity.z)>2)
      throw new RangeError('Invalid external velocity');
    moveX+=externalVelocity.x;moveZ+=externalVelocity.z;
  }
  if(solveMovement!==null){
    if(typeof solveMovement!=='function')throw TypeError('Invalid physical movement solver');
    const next=solveMovement({state,velocity:{x:moveX,z:moveZ},jump,dt,jumpSpeed,gravity});
    if(!next||![next.x,next.y,next.z,next.vy].every(Number.isFinite)||typeof next.grounded!=='boolean')
      throw Error('Physical solver returned an invalid state');
    const actualSpeed=dt>0?Math.hypot(next.x-state.x,next.z-state.z)/dt:0;
    const wantedYaw=Math.hypot(intent.x,intent.z)>.001?Math.atan2(-intent.x,-intent.z)*180/Math.PI:state.heading;
    const heading=wrapAngle(state.heading+approach(0,wrapAngle(wantedYaw-state.heading),turnSpeed*dt));
    return {x:next.x,y:next.y,z:next.z,vx,vz,vy:next.vy,grounded:next.grounded,heading,actualSpeed,
      motion:actualSpeed<.12?'idle':(run||overrideVelocity)&&actualSpeed>walkSpeed+.2?'run':'walk'};
  }
  const steps=Math.max(1,Math.ceil(Math.hypot(moveX,moveZ)*dt/.06));
  const substep=dt/steps;
  for(let i=0;i<steps;i++){
    if(canOccupy(x+moveX*substep,z))x+=moveX*substep;else{moveX=0;vx=0;}
    if(canOccupy(x,z+moveZ*substep))z+=moveZ*substep;else{moveZ=0;vz=0;}
  }
  // A stationary/blocked actor does not play a walking cycle.
  const actualSpeed=dt>0?Math.hypot(x-state.x,z-state.z)/dt:0;
  const wantedYaw=Math.hypot(intent.x,intent.z)>.001?
    Math.atan2(-intent.x,-intent.z)*180/Math.PI:state.heading;
  const heading=wrapAngle(state.heading+approach(0,wrapAngle(wantedYaw-state.heading),turnSpeed*dt));
  const ground=heightAt(x,z);
  if(!Number.isFinite(ground))throw Error('Terrain did not return a finite height');
  let grounded=state.grounded??true,vy=state.vy??0,y=ground;
  if(jump&&grounded){grounded=false;vy=jumpSpeed;}
  if(!grounded){
    const oldY=Number.isFinite(state.y)?state.y:heightAt(state.x,state.z);
    y=oldY+vy*dt-gravity*dt*dt/2;vy-=gravity*dt;
    if(y<=ground){y=ground;vy=0;grounded=true;}
  }
  return {x,y,z,vx,vz,vy,grounded,heading,actualSpeed,motion:actualSpeed<.12?'idle':(run||overrideVelocity)&&actualSpeed>walkSpeed+.2?'run':'walk'};
}

/** Asset owns its original skin and authored animation clips. Native
 * PlayCanvas AnimComponent performs blending, not Sofia or game code. */
export async function loadAnimatedCharacter(app,url,options){
  const asset=await new Promise((resolve,reject)=>app.assets.loadFromUrl(url,'container',(error,value)=>error?reject(error):resolve(value)));
  return instantiateAnimatedCharacter(app,asset,options);
}
export function instantiateAnimatedCharacter(app,asset,{
  name='Character',scale=1,forwardOffset=0,clips,hide=[],speedByState={},creepThreshold=1.7,ownsAsset=true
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
    let active='idle',requested='idle',requestedSpeed=0,action=null;
    const assignedActions=new Set();
    const applyMotion=blend=>{
      const nominal=speedByState[requested];
      visual.anim.speed=Number.isFinite(nominal)&&nominal>0&&Number.isFinite(requestedSpeed)?
        Math.max(.35,Math.min(1.65,requestedSpeed/nominal)):1;
      if(requested!==active){layer.transition(requested,blend);active=requested;}
    };
    const releaseAsset=()=>{if(ownsAsset){asset.unload();app.assets.remove(asset);}};
    let disposed=false;
    return {
      root,visual,asset,
      get motion(){return active;},
      get animationState(){return layer.activeState;},
      get animationTime(){return layer.activeStateCurrentTime;},
      get clipNames(){return [...tracks.keys()];},
      clipDuration(name){const track=tracks.get(name);if(!track)throw RangeError('Unknown authored clip');return track.duration;},
      setMotion(next,actualSpeed){
        if(next==='walk'&&Object.hasOwn(clips,'creep')&&Number.isFinite(actualSpeed)&&actualSpeed<creepThreshold)next='creep';
        if(!Object.hasOwn(clips,next))return;
        requested=next;requestedSpeed=actualSpeed;
        // Controller continues reporting actual movement while native action
        // holds the layer. Restore latest locomotion on release.
        if(!action)applyMotion(.14);
      },
      setAction(clip,{speed=1,blend=.08,loop=false,restart=false}={}){
        if(!tracks.has(clip)||!Number.isFinite(speed)||speed<0||speed>8||
           !Number.isFinite(blend)||blend<0||blend>.5)throw new RangeError('Invalid authored action');
        const state='action:'+clip+':'+(loop?'loop':'once');
        if(!assignedActions.has(state)){layer.assignAnimation(state,tracks.get(clip),1,loop);assignedActions.add(state);}
        visual.anim.speed=speed;
        if(active===state&&!restart)return;
        action=state;active=state;
        layer.transition(state,blend,0);
      },
      clearAction(blend=.12){
        if(!action)return;
        action=null;applyMotion(blend);
      },
      get action(){return action;},
      get actionDuration(){return layer.activeStateDuration;},
      freezeAnimationAt(seconds){
        if(!action||!Number.isFinite(seconds)||seconds<0||seconds>layer.activeStateDuration)
          throw new RangeError('Invalid authored action sample time');
        layer.activeStateCurrentTime=seconds;visual.anim.speed=0;
      },
      dispose(){if(!disposed){disposed=true;root.destroy();releaseAsset();}}

    };
  }catch(error){root.destroy();if(ownsAsset){asset.unload();app.assets.remove(asset);}throw error;}
}
