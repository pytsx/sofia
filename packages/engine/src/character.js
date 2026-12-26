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
export function advanceCharacter(state,{strafe,forward,run=false},yaw,dt,{
  walkSpeed=responsiveMovement.walkSpeed,runSpeed=responsiveMovement.runSpeed,
  acceleration=responsiveMovement.acceleration,braking=responsiveMovement.braking,
  reversal=responsiveMovement.reversal,turnSpeed=responsiveMovement.turnSpeed,
  heightAt=()=>0,canOccupy=()=>true
}={}){
  if(!Number.isFinite(dt)||dt<0||dt>.1)throw new RangeError('Invalid fixed character step');
  if(![walkSpeed,runSpeed,acceleration,braking,reversal,turnSpeed].every(v=>Number.isFinite(v)&&v>0)||
     runSpeed<walkSpeed||runSpeed>20)throw new RangeError('Invalid movement profile');
  const intent=moveIntent(strafe,forward,yaw),speed=run?runSpeed:walkSpeed;
  const targetX=intent.x*speed,targetZ=intent.z*speed;
  const deltaX=targetX-state.vx,deltaZ=targetZ-state.vz,change=Math.hypot(deltaX,deltaZ);
  const rate=Math.hypot(targetX,targetZ)<.001?braking:
    state.vx*targetX+state.vz*targetZ<0?reversal:acceleration;
  const response=change>0?Math.min(1,rate*dt/change):1;
  let vx=state.vx+deltaX*response,vz=state.vz+deltaZ*response;
  let x=state.x,z=state.z;
  // Respect the same world's occupancy even at sprint speed. Short sweeps
  // preserve axis sliding and cannot jump across narrow obstacles in one tick.
  const steps=Math.max(1,Math.ceil(Math.hypot(vx,vz)*dt/.06));
  const substep=dt/steps;
  for(let i=0;i<steps;i++){
    if(canOccupy(x+vx*substep,z))x+=vx*substep;else vx=0;
    if(canOccupy(x,z+vz*substep))z+=vz*substep;else vz=0;
  }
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
  name='Character',scale=1,forwardOffset=0,clips,hide=[],speedByState={},creepThreshold=1.7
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
      setMotion(next,actualSpeed){
        if(next==='walk'&&Object.hasOwn(clips,'creep')&&Number.isFinite(actualSpeed)&&actualSpeed<creepThreshold)next='creep';
        if(!Object.hasOwn(clips,next))return;
        // Match native gait playback to actual displacement, not requested
        // input. A genuine authored jog can serve both logical walk/sprint.
        const nominal=speedByState[next];
        visual.anim.speed=Number.isFinite(nominal)&&nominal>0&&Number.isFinite(actualSpeed)?
          Math.max(.35,Math.min(1.65,actualSpeed/nominal)):1;
        if(next===active)return;
        layer.transition(next,.14);active=next;
      },
      dispose(){root.destroy();asset.unload();app.assets.remove(asset);}
    };
  }catch(error){root.destroy();asset.unload();app.assets.remove(asset);throw error;}
}
