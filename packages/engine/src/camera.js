import {Entity,KEY_W,KEY_A,KEY_S,KEY_D,KEY_UP,KEY_DOWN,KEY_LEFT,KEY_RIGHT,KEY_SHIFT,KEY_T,KEY_Z,Vec3} from 'playcanvas';
import {createLockedLookSamples} from './look-input.js';
import {advanceCharacter,responsiveMovement} from './character.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const wrapRadians=value=>((value+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
export const EYE_PITCH_LIMIT=1.49;
/** Direction is independent of locomotion pitch. Forward at yaw 0 is -Z. */
export function eyeDirection(yaw,pitch){
  if(![yaw,pitch].every(Number.isFinite))throw new TypeError('Invalid eye angles');
  pitch=clamp(pitch,-EYE_PITCH_LIMIT,EYE_PITCH_LIMIT);
  const horizontal=Math.cos(pitch);
  return {x:-Math.sin(yaw)*horizontal,y:Math.sin(pitch),z:-Math.cos(yaw)*horizontal};
}

/** Shoulder framing follows the gameplay heading, not a second orbit
 * target. The native camera aims beyond the player along the same ray. */
export function shoulderCameraRig(eye,yaw,pitch,{distance=3.36,zoom=0,side=1,speed=0}={}){
  const direction=eyeDirection(yaw,pitch),right={x:Math.cos(yaw),y:0,z:-Math.sin(yaw)};
  const up={x:right.y*direction.z-right.z*direction.y,y:right.z*direction.x-right.x*direction.z,z:right.x*direction.y-right.y*direction.x};
  const shoulder=Math.cos(pitch)**2,back=distance+clamp(speed-3,0,5)*.16-clamp(zoom,0,1)*1.65;
  const width=.64*shoulder*side,lift=(.59-.37*clamp(zoom,0,1))*shoulder;
  return {
    desired:{x:eye.x-direction.x*back+right.x*width+up.x*lift,y:eye.y-direction.y*back+up.y*lift,z:eye.z-direction.z*back+right.z*width+up.z*lift},
    aim:{x:eye.x+direction.x*10,y:eye.y+direction.y*10,z:eye.z+direction.z*10}
  };
}

/** Sweep a camera segment against the game's existing occupancy/ground seam.
 * The conservative samples stop on the near side of authored obstacles;
 * this is not a general-purpose physics raycast. */
export function clampCameraSegment(start,end,canOccupy=()=>true,heightAt=()=>0,clearance=.15){
  const delta={x:end.x-start.x,y:end.y-start.y,z:end.z-start.z};
  const length=Math.hypot(delta.x,delta.y,delta.z);
  if(!Number.isFinite(length))throw new TypeError('Invalid camera segment');
  const point=t=>({x:start.x+delta.x*t,y:start.y+delta.y*t,z:start.z+delta.z*t});
  const clear=t=>{
    const p=point(t);
    return canOccupy(p.x,p.z)&&p.y>=heightAt(p.x,p.z)+clearance;
  };
  const count=Math.max(1,Math.ceil(length/.08));
  let last=0;
  for(let i=1;i<=count;i++){
    const t=i/count;
    if(!clear(t)){
      let low=last,high=t;
      for(let n=0;n<6;n++){
        const mid=(low+high)/2;
        if(clear(mid))low=mid;else high=mid;
      }
      return point(Math.max(0,low-.02/Math.max(length,.02)));
    }
    last=t;
  }
  return point(1);
}

/** Hide only the local character's current draw-list entries. Native PlayCanvas
 * Layer.removeMeshInstances(..., true) explicitly retains shadow casters.
 * Neither rig visibility nor mesh.visible changes, so the real animation and
 * its shadow keep updating. Disabled accessory meshes are never introduced. */
export function createLocalBodyVisibility(app,visual){
  let records=[];
  let hidden=false;
  function setHidden(next){
    next=Boolean(next);
    if(next===hidden)return;
    hidden=next;
    if(next){
      const visit=node=>{
        if(node.render){
          for(const layerId of node.render.layers){
            const layer=app.scene.layers.getLayerById(layerId);
            if(!layer)continue;
            const meshes=node.render.meshInstances.filter(mesh=>layer.meshInstances.includes(mesh));
            if(meshes.length){
              records.push({layer,render:node.render,node,meshes});
              layer.removeMeshInstances(meshes,true);
            }
          }
        }
        for(const child of node.children)visit(child);
      };
      visit(visual);
    }else{
      for(const {layer,render,node,meshes} of records){
        if(node.enabled&&render.enabled&&render.layers.includes(layer.id)&&app.scene.layers.getLayerById(layer.id)===layer)
          layer.addMeshInstances(meshes.filter(mesh=>render.meshInstances.includes(mesh)),true);
      }
      records=[];
    }
  }
  return {setHidden,get hidden(){return hidden;},dispose(){setHidden(false);}};
}

/** Interpolate only a validated pair of ground positions. A segment between
 * collision-resolved axis steps can cut a corner; keep a known safe endpoint
 * when the interpolated position is not occupiable. Always sample actual
 * terrain height instead of interpolating unrelated elevation levels. */
export function interpolateGroundedPosition(previous,current,alpha,heightAt,canOccupy=()=>true){
  const t=clamp(alpha,0,1);
  let x=previous.x+(current.x-previous.x)*t,z=previous.z+(current.z-previous.z)*t;
  if(!canOccupy(x,z)){x=current.x;z=current.z;}
  const ground=heightAt(x,z);
  if(!Number.isFinite(ground))throw Error('Invalid ground interpolation');
  const y=previous.grounded===false||current.grounded===false?
    Math.max(ground,previous.y+(current.y-previous.y)*t):ground;
  return {x,y,z};
}

/** Physical solver endpoints already own contact/support height. Rendering
 * must preserve those actual feet positions instead of dropping the actor
 * back onto the terrain heightfield while stepping onto an obstacle. */
export function interpolatePhysicalPosition(previous,current,alpha){
  if(!Number.isFinite(alpha)||![previous?.x,previous?.y,previous?.z,current?.x,current?.y,current?.z].every(Number.isFinite))throw TypeError('Invalid physical interpolation');
  const t=clamp(alpha,0,1);
  if(t===0)return {x:previous.x,y:previous.y,z:previous.z};
  if(t===1)return {x:current.x,y:current.y,z:current.z};
  return {x:previous.x+(current.x-previous.x)*t,y:previous.y+(current.y-previous.y)*t,z:previous.z+(current.z-previous.z)*t};
}

/** Reusable first/third-person camera pair. The first-person default uses
 * native Pointer Lock where available, with drag and keyboard look fallback.
 * A view switch changes only camera presentation, not the kinematic actor. */
export function attachCharacterCamera(runtime,canvas,character,{
  spawn,heightAt=()=>0,canOccupy=()=>true,eyeHeight=1.64,focusHeight=1.35,distance=4.8,
  walkSpeed=responsiveMovement.walkSpeed,runSpeed=responsiveMovement.runSpeed,initialView='first',
  lockInThird=false,scrollZoom=true,allowJump=false,movementPolicy=()=>({}),physics=null,sharedFacing=false
}){
  if(!['first','third'].includes(initialView))throw new TypeError('Invalid view mode');
  if(physics!==null&&(typeof physics?.solveMovement!=='function'||typeof physics?.reset!=='function'))throw TypeError('Invalid physical controller');
  const cameraClamp=(start,end)=>physics?.clampCameraSegment?physics.clampCameraSegment(start,end,{radius:.15}):clampCameraSegment(start,end,canOccupy,heightAt);
  const app=runtime.app,keyboard=app.keyboard,doc=canvas.ownerDocument;
  if(!keyboard)throw Error('Character camera requires a browser runtime');
  let view=initialView,yaw=0,eyePitch=-.04,orbitPitch=.32,zoom=distance;
  let state={...spawn,vx:0,vz:0,vy:0,grounded:true,heading:0,actualSpeed:0,motion:'idle'},previousState=state;
  let inputEnabled=true,jumpQueued=false,dashDirection=null,aimZoom=0;
  let input={strafe:0,forward:0,run:false,walk:false,aim:false};
  character.root.setPosition(state.x,state.y,state.z);
  const camera=new Entity('Sofia character camera');
  camera.addComponent('camera',{fov:70,nearClip:.07,farClip:180});
  app.root.addChild(camera);
  const body=createLocalBodyVisibility(app,character.visual);
  const target=new Vec3(),desired=new Vec3(),position=new Vec3();
  let activePointer=null,lastX=0,lastY=0,dragged=false,first=true,disposed=false;
  const isLocked=()=>doc.pointerLockElement===canvas;
  const look=(dx,dy)=>{
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
    const sensitivity=lockInThird ? .0023*(input.aim ? .46 : 1) : .0024;
    yaw=wrapRadians(yaw-dx*sensitivity);
    if(view==='first'||lockInThird)eyePitch=clamp(eyePitch-dy*sensitivity,-EYE_PITCH_LIMIT,EYE_PITCH_LIMIT);
    else orbitPitch=clamp(orbitPitch+dy*.004,.08,.9);
  };
  const releaseCapture=()=>{
    const pointer=activePointer;activePointer=null;
    if(pointer!==null&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  };
  const unlock=()=>{if(isLocked())doc.exitPointerLock?.();};
  const setView=next=>{
    if(!['first','third'].includes(next)||next===view)return;
    releaseCapture();
    if(next==='third'&&!lockInThird)unlock();
    view=next;first=true;
    body.setHidden(view==='first');
    camera.camera.fov=lockInThird?73:view==='first'?70:52;
    camera.camera.nearClip=view==='first'?.07:.12;
    updateCamera(0);
  };
  const requestLock=()=>{
    if(!inputEnabled||view!=='first'&&!lockInThird||isLocked()||typeof canvas.requestPointerLock!=='function')return;
    // Actual user gesture only. Try raw motion; unsupported browsers keep
    // normal pointer lock or the existing keyboard/drag fallback.
    const fallback=()=>{try{canvas.requestPointerLock()?.catch(()=>{});}catch{}};
    try{canvas.requestPointerLock({unadjustedMovement:true})?.catch(error=>{
      if(error?.name==='NotSupportedError'||error instanceof TypeError)fallback();
    });}catch(error){if(error?.name==='NotSupportedError'||error instanceof TypeError)fallback();}
  };
  const down=event=>{
    if(!inputEnabled||activePointer!==null||event.button!==0||isLocked())return;
    activePointer=event.pointerId;lastX=event.clientX;lastY=event.clientY;dragged=false;
    canvas.setPointerCapture(event.pointerId);canvas.focus({preventScroll:true});
  };
  const move=event=>{
    if(!inputEnabled||event.pointerId!==activePointer||isLocked())return;
    const dx=event.clientX-lastX,dy=event.clientY-lastY;
    if(Math.abs(dx)+Math.abs(dy)>0){dragged=true;look(dx,dy);}
    lastX=event.clientX;lastY=event.clientY;
  };
  const up=event=>{
    if(activePointer!==event.pointerId)return;
    const shouldLock=event.type==='pointerup'&&!dragged&&event.button===0;
    releaseCapture();
    if(shouldLock)requestLock();
  };
  const lookSamples=createLockedLookSamples({width:()=>doc.defaultView?.innerWidth??canvas.clientWidth,height:()=>doc.defaultView?.innerHeight??canvas.clientHeight});
  const resetLook=()=>lookSamples.reset();
  const collectLook=event=>{if(inputEnabled&&isLocked())lookSamples.collect(event);};
  const lockedMove=event=>{
    if(!inputEnabled||!isLocked()||view!=='first'&&!lockInThird){resetLook();return;}
    for(const {dx,dy} of lookSamples.consume(event))look(dx,dy);
  };
  const lockChange=()=>{resetLook();if(isLocked())releaseCapture();};
  const wheel=event=>{
    if(!inputEnabled||view!=='third'||!scrollZoom)return;
    event.preventDefault();zoom=clamp(zoom+Math.sign(event.deltaY)*.3,3.2,8);
  };
  const keyDown=event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.repeat)return;
    if(!inputEnabled)return;
    if(event.code==='Space'&&allowJump){event.preventDefault();jumpQueued=true;}
    else if(event.code==='KeyV'){event.preventDefault();setView(view==='first'?'third':'first');}
    else if(event.code==='Escape'){releaseCapture();unlock();}
  };
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',up);
  canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('lostpointercapture',up);
  canvas.addEventListener('wheel',wheel,{passive:false});
  canvas.addEventListener('keydown',keyDown);
  doc.addEventListener('pointermove',collectLook);doc.addEventListener('mousemove',lockedMove);doc.addEventListener('visibilitychange',resetLook);doc.defaultView?.addEventListener('blur',resetLook);
  doc.addEventListener('pointerlockchange',lockChange);
  const pressed=(...keys)=>keys.some(key=>keyboard.isPressed(key));
  const fixed=runtime.onFixed(dt=>{
    const focused=inputEnabled&&(doc.activeElement===canvas||isLocked());
    const firstView=view==='first';
    if(focused&&(firstView||lockInThird)){
      yaw=wrapRadians(yaw+(Number(pressed(KEY_LEFT))-Number(pressed(KEY_RIGHT)))*1.7*dt);
      eyePitch=clamp(eyePitch+(Number(pressed(KEY_UP))-Number(pressed(KEY_DOWN)))*1.4*dt,-EYE_PITCH_LIMIT,EYE_PITCH_LIMIT);
    }
    input={
      strafe:focused?Number(pressed(KEY_D,...(!firstView&&!lockInThird?[KEY_RIGHT]:[])))-Number(pressed(KEY_A,...(!firstView&&!lockInThird?[KEY_LEFT]:[]))):0,
      forward:focused?Number(pressed(KEY_W,...(!firstView&&!lockInThird?[KEY_UP]:[])))-Number(pressed(KEY_S,...(!firstView&&!lockInThird?[KEY_DOWN]:[]))):0,
      run:focused&&pressed(KEY_SHIFT),walk:focused&&pressed(KEY_T),aim:focused&&pressed(KEY_Z)
    };
    if(!inputEnabled)return;
    const policy=movementPolicy(input)??{};
    const dashSpeed=focused&&Number.isFinite(policy.dashSpeed)?Math.max(0,Math.min(30,policy.dashSpeed)):0;
    if(dashSpeed&&!dashDirection){
      const magnitude=Math.hypot(state.vx,state.vz);
      const d=policy.dashDirection,dl=Math.hypot(d?.x??0,d?.z??0);
      dashDirection=Number.isFinite(dl)&&dl>.001?{x:d.x/dl,z:d.z/dl}:magnitude>.5?{x:state.vx/magnitude,z:state.vz/magnitude}:{x:-Math.sin(yaw),z:-Math.cos(yaw)};
    }
    if(!dashSpeed)dashDirection=null;
    previousState=state;
    state=advanceCharacter(state,{
      ...input,run:input.run&&policy.allowSprint!==false,jump:focused&&jumpQueued
    },yaw,dt,{heightAt,canOccupy,walkSpeed,runSpeed,
      speedMultiplier:Number.isFinite(policy.speedMultiplier)?policy.speedMultiplier:1,
      overrideVelocity:dashDirection?{x:dashDirection.x*dashSpeed,z:dashDirection.z*dashSpeed}:null,
      externalVelocity:policy.externalVelocity,solveMovement:physics?.solveMovement??null});
    jumpQueued=false;
    character.root.setPosition(state.x,state.y,state.z);
    // First-person body follows the view, not the strafing/backwards direction.
    // Native authored walking clips remain used, and view-independent rig pose
    // is maintained for the actual shadow.
    character.root.setEulerAngles(0,(firstView||sharedFacing)?yaw*180/Math.PI:state.heading,0);
    character.setMotion(state.motion,state.actualSpeed);
  });
  function updateCamera(dt,alpha=1){
    // Interpolate only between two consecutive validated fixed positions,
    // sampling actual terrain height. Smooth on high refresh-rate displays;
    // simulation remains fixed-tick and no movement is extrapolated.
    const {x,y,z}=physics?interpolatePhysicalPosition(previousState,state,alpha):interpolateGroundedPosition(previousState,state,alpha,heightAt,canOccupy);
    character.root.setPosition(x,y,z);
    if(sharedFacing)character.root.setEulerAngles(0,yaw*180/Math.PI,0);
    if(lockInThird){
      aimZoom+=(Number(input.aim)-aimZoom)*(1-Math.exp(-15*Math.max(0,dt)));
      const pace=Math.max(0,state.actualSpeed-5)*1.4;
      const nextFov=73-aimZoom*16+(dashDirection?9:pace);
      camera.camera.fov+=(nextFov-camera.camera.fov)*(1-Math.exp(-10*Math.max(0,dt)));
    }
    if(view==='first'){
      body.setHidden(true);
      target.set(x,y+eyeHeight,z);
      const direction=eyeDirection(yaw,eyePitch);
      camera.setPosition(target);
      camera.lookAt(target.x+direction.x,target.y+direction.y,target.z+direction.z);
      position.copy(target);first=false;
      return;
    }
    if(lockInThird){
      target.set(x,y+eyeHeight,z);
      const rig=shoulderCameraRig(target,yaw,eyePitch,{zoom:aimZoom,speed:state.actualSpeed});
      const safe=cameraClamp(target,rig.desired);
      desired.set(safe.x,safe.y,safe.z);
      if(first){position.copy(desired);first=false;}
      else position.lerp(position,desired,1-Math.exp(-14*Math.max(0,dt)));
      const safeSmooth=cameraClamp(target,position);
      position.set(safeSmooth.x,safeSmooth.y,safeSmooth.z);
      body.setHidden(position.distance(target)<.8);
      camera.setPosition(position);camera.lookAt(rig.aim.x,rig.aim.y,rig.aim.z);return;
    }
    target.set(x,y+focusHeight,z);
    const horizontal=Math.cos(orbitPitch)*zoom;
    desired.set(target.x+Math.sin(yaw)*horizontal,target.y+Math.sin(orbitPitch)*zoom,target.z+Math.cos(yaw)*horizontal);
    desired.y=Math.max(desired.y,heightAt(desired.x,desired.z)+.45);
    const safe=cameraClamp(target,desired);
    desired.set(safe.x,safe.y,safe.z);
    if(first){position.copy(desired);first=false;}
    else position.lerp(position,desired,1-Math.exp(-14*Math.max(0,dt)));
    // Recheck the smoothed point: interpolation must not put the camera
    // behind a newly encountered tree/wall.
    const safeSmooth=cameraClamp(target,position);
    position.set(safeSmooth.x,safeSmooth.y,safeSmooth.z);
    // If an obstacle makes orbit too close, keep body shadow-only rather
    // than clip through the character. Restore as soon as distance permits.
    body.setHidden(position.distance(target)<.8);
    camera.setPosition(position);
    if(position.distance(target)>.001)camera.lookAt(target);
    else{
      const direction=eyeDirection(yaw,0);
      camera.lookAt(position.x+direction.x,position.y+direction.y,position.z+direction.z);
    }
  }
  camera.camera.fov=lockInThird?73:view==='first'?70:52;camera.camera.nearClip=view==='first'?.07:.12;
  updateCamera(0);
  const frame=runtime.onFrame((dt,clock)=>updateCamera(dt,clock.alpha));
  const setInputEnabled=next=>{
    inputEnabled=Boolean(next);
    if(!inputEnabled){
      releaseCapture();unlock();resetLook();jumpQueued=false;dashDirection=null;
      input={strafe:0,forward:0,run:false,walk:false,aim:false};
      state={...state,vx:0,vz:0,actualSpeed:0,motion:'idle'};previousState=state;
      character.setMotion('idle',0);
    }
  };
  const resetPosition=(next,heading=0)=>{
    if(![next.x,next.z,heading].every(Number.isFinite))throw new TypeError('Invalid checkpoint position');
    const y=heightAt(next.x,next.z);
    if(!Number.isFinite(y)||!canOccupy(next.x,next.z))throw Error('Checkpoint is not occupiable');
    physics?.reset({x:next.x,y,z:next.z});
    state={x:next.x,y,z:next.z,vx:0,vz:0,vy:0,grounded:true,heading:heading*180/Math.PI,actualSpeed:0,motion:'idle'};
    previousState=state;yaw=wrapRadians(heading);eyePitch=-.04;jumpQueued=false;dashDirection=null;first=true;
    character.root.setPosition(state.x,state.y,state.z);character.setMotion('idle',0);updateCamera(0);
  };
  const dispose=()=>{
    if(disposed)return;disposed=true;releaseCapture();unlock();
    fixed();frame();body.dispose();camera.destroy();
    canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);
    canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);
    canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('wheel',wheel);
    canvas.removeEventListener('keydown',keyDown);doc.removeEventListener('pointermove',collectLook);doc.removeEventListener('mousemove',lockedMove);doc.removeEventListener('visibilitychange',resetLook);doc.defaultView?.removeEventListener('blur',resetLook);
    doc.removeEventListener('pointerlockchange',lockChange);
  };
  runtime.defer(dispose);
  return {camera,setView,setInputEnabled,resetPosition,get input(){return {...input};},get view(){return view;},get locked(){return isLocked();},get state(){return {...state};},
    get heading(){return yaw;},get pitch(){return view==='first'||lockInThird?eyePitch:orbitPitch;},get bodyHidden(){return body.hidden;},dispose};
}

/** Preserve the original public third-person entry point for other games. */
export const attachThirdPerson=(runtime,canvas,character,options)=>attachCharacterCamera(runtime,canvas,character,{...options,initialView:'third'});
