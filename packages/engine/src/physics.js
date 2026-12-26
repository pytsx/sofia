// Single native Rapier WASM world. PlayCanvas owns display entities;
// Rapier owns contacts, dynamic transforms and character shape motion.
import R from '@dimforge/rapier3d-compat';
let ready;
export function preparePhysics(){return ready??=R.init();}
const finite=(...values)=>values.every(Number.isFinite);
const fixedDt=1/60;
export async function createPhysicsWorld({heightAt,extent=72,resolution=288,bounds,solids,spawn,radius=.38,characterHeight=1.8,maxStep=.42,gravity=16}){
 if(typeof heightAt!=='function'||!Array.isArray(solids)||!bounds||!spawn||!finite(extent,resolution,radius,characterHeight,maxStep,gravity)||
  !Number.isInteger(resolution)||resolution<16||resolution>384||extent<=0||radius<=0||characterHeight<=radius*2||maxStep<0||gravity<=0)
  throw RangeError('Invalid physics scene');
 await preparePhysics();
 const world=new R.World({x:0,y:-gravity,z:0});world.timestep=fixedDt;
 const dynamic=new Map();let controller,body,disposed=false,ticks=0;
 try{
  // Rapier columns are X and rows Z. Preserve authored triangular support
  // including the actual bridge and eight side treads (no flat proxy).
  const side=resolution+1,grid=new Float32Array(side*side);
  for(let i=0;i<side;i++)for(let j=0;j<side;j++){
   const h=heightAt(-extent+2*extent*i/resolution,-extent+2*extent*j/resolution);
   if(!Number.isFinite(h))throw Error('Invalid physical terrain sample');
   grid[i*side+j]=h;
  }
  const field=world.createCollider(R.ColliderDesc.heightfield(resolution,resolution,grid,{x:2*extent,y:1,z:2*extent},R.HeightFieldFlags.FIX_INTERNAL_EDGES));
  // Bounds are actual native walls, not a post-simulation teleport/clamp.
  const {minX,maxX,minZ,maxZ}=bounds;
  if(!finite(minX,maxX,minZ,maxZ)||!(minX<maxX&&minZ<maxZ))throw RangeError('Invalid physical bounds');
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,halfX=(maxX-minX)/2,halfZ=(maxZ-minZ)/2;
  for(const [x,z,hx,hz] of [[minX-.5,cz,.5,halfZ+1],[maxX+.5,cz,.5,halfZ+1],[cx,minZ-.5,halfX+1,.5],[cx,maxZ+.5,halfX+1,.5]])
   world.createCollider(R.ColliderDesc.cuboid(hx,100,hz).setTranslation(x,0,z));
  for(const solid of solids){
   const {x,z,radius:r,height:h}=solid;
   if(!finite(x,z,r,h)||r<=0||h<=0)throw RangeError('Invalid physical solid');
   world.createCollider(R.ColliderDesc.cylinder(h/2,r).setTranslation(x,heightAt(x,z)+h/2,z));
  }
  controller=world.createCharacterController(.015);
  controller.enableAutostep(maxStep,.15,false);controller.enableSnapToGround(.16);
  controller.setMaxSlopeClimbAngle(Math.PI/4);controller.setMinSlopeSlideAngle(Math.PI/4);
  controller.setApplyImpulsesToDynamicBodies(true);controller.setCharacterMass(75);
  const half=characterHeight/2;
  body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x,spawn.y+half,spawn.z));
  const capsule=world.createCollider(R.ColliderDesc.capsule(half-radius,radius),body);
  world.step();
  const reset=next=>{
   if(disposed||!finite(next.x,next.y,next.z)||next.x<minX+radius||next.x>maxX-radius||next.z<minZ+radius||next.z>maxZ-radius)
     throw RangeError('Invalid physical reset');
   const pos={x:next.x,y:next.y+half,z:next.z};body.setTranslation(pos,true);body.setNextKinematicTranslation(pos);world.propagateModifiedBodyPositionsToColliders();
  };
  const sync=()=>{for(const [rb,entity] of dynamic){
   const p=rb.translation(),q=rb.rotation();
   entity.setPosition(p.x,p.y,p.z);entity.setRotation(q.x,q.y,q.z,q.w);
  }};
  const solveMovement=({state,velocity,jump,dt,jumpSpeed,gravity:acceleration})=>{
   if(disposed||Math.abs(dt-fixedDt)>1e-8||!finite(state.x,state.y,state.z,velocity.x,velocity.z,jumpSpeed,acceleration))
     throw RangeError('Physics requires a valid fixed 60Hz step');
   let p=body.translation();
   if(Math.hypot(p.x-state.x,p.y-half-state.y,p.z-state.z)>.002)
    throw Error('Character reset must be explicit before a physical step');
   let vy=state.vy??0;
   if(jump&&(state.grounded??true))vy=jumpSpeed;
   const dy=(vy-acceleration*dt/2)*dt;vy-=acceleration*dt;
   const desired={x:velocity.x*dt,y:dy,z:velocity.z*dt};
   controller.computeColliderMovement(capsule,desired);
   const move=controller.computedMovement();
   body.setNextKinematicTranslation({x:p.x+move.x,y:p.y+move.y,z:p.z+move.z});
   const grounded=controller.computedGrounded()&&dy<=0;
   if(grounded||(dy>0&&move.y<dy-.001))vy=0;
   world.step();ticks++;sync();p=body.translation();
   return {x:p.x,y:p.y-half,z:p.z,vy,grounded};
  };
  // Sphere sweep for third-person camera clearance in the same native
  // collision world, excluding the local player, never a second actor solve.
  const cameraBall=new R.Ball(.15);
  const clampCameraSegment=(start,end,{radius=.15}={})=>{
   const {x,y,z}=start,delta={x:end.x-x,y:end.y-y,z:end.z-z},length=Math.hypot(delta.x,delta.y,delta.z);
   if(disposed||!finite(x,y,z,length,radius)||radius<=0||radius>.5||length>20)throw RangeError('Invalid physical camera segment');
   if(length<1e-8)return {x,y,z};
   const shape=radius===.15?cameraBall:new R.Ball(radius);
   const hit=world.castShape(start,{x:0,y:0,z:0,w:1},delta,shape,0,1,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,capsule,body);
   const fraction=hit?Math.max(0,hit.time_of_impact-.015/length):1;
   return {x:x+delta.x*fraction,y:y+delta.y*fraction,z:z+delta.z*fraction};
  };
  const addDynamicSphere=(entity,{radius:r=.25,mass=1,position}={})=>{
   if(disposed||dynamic.size>=64||!entity?.setPosition||!entity?.setRotation||!position||!finite(position.x,position.y,position.z,r,mass)||r<=0||mass<=0)
     throw RangeError('Invalid or excessive dynamic body');
   const rb=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(position.x,position.y,position.z).setCcdEnabled(true));
   world.createCollider(R.ColliderDesc.ball(r).setMass(mass).setRestitution(.2).setFriction(.6),rb);dynamic.set(rb,entity);sync();
   return {get position(){return rb.translation();},impulse(vector){if(!finite(vector?.x,vector?.y,vector?.z))throw RangeError('Invalid impulse');rb.applyImpulse(vector,true);},
    dispose(){if(dynamic.delete(rb))world.removeRigidBody(rb);}};
  };
  return {solveMovement,reset,clampCameraSegment,addDynamicSphere,
   diagnostics:()=>Object.freeze({backend:'Rapier '+R.version(),ticks,colliders:world.colliders.len(),dynamicBodies:dynamic.size,terrainSamples:grid.length}),
   dispose(){if(disposed)return;disposed=true;dynamic.clear();world.removeCharacterController(controller);world.free();}};
 }catch(error){if(controller)world.removeCharacterController(controller);world.free();throw error;}
}
