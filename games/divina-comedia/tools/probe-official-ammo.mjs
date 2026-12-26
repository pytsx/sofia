// Reproduce only the official PlayCanvas 2.25.0 Bullet KCC experiment.
// Supply original tag assets; no Ammo dependency or vendor payload in Sofia.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import * as pc from '@sofia/engine/playcanvas';
const [glueFile,wasmFile]=process.argv.slice(2).map(p=>resolve(p));
function checked(file,want){
 const bytes=readFileSync(file),sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 if(sha!==want)throw Error('Official PlayCanvas tag artifact hash mismatch');return bytes;
}
checked(glueFile,'5cd170fa41af5163b78beb38d019c1b5431cce37');
const wasmBinary=checked(wasmFile,'19e92694b8f6718039a3524265138258c952ec09');
const A=await createRequire(import.meta.url)(glueFile)({wasmBinary});globalThis.Ammo=A;
for(const level of [.1,.2,.3,.36,.4])for(const ghostSweep of [true,false]){
 const canvas={width:1,height:1},o=new pc.AppOptions();o.graphicsDevice=new pc.NullGraphicsDevice(canvas);
 o.componentSystems=[pc.CollisionComponentSystem,pc.RigidBodyComponentSystem];o.soundManager=new pc.SoundManager();
 const app=new pc.AppBase(canvas);app.init(o);const sys=app.systems.rigidbody;sys.onLibraryLoaded();
 sys.gravity.set(0,-16,0);sys.timeScale=0;sys.fixedTimeStep=1/60;sys.maxSubSteps=1;const w=sys.dynamicsWorld;
 function box(x,y,z,hx,hy,hz){const e=new pc.Entity();app.root.addChild(e);e.setPosition(x,y,z);e.addComponent('collision',{type:'box',halfExtents:new pc.Vec3(hx,hy,hz)});e.addComponent('rigidbody',{type:'static'});}
 box(0,-.5,0,15,.5,15);box(0,level/2,-3,2,level/2,.5);
 const cb=new A.btGhostPairCallback();w.getPairCache().setInternalGhostPairCallback(cb);
 const shape=new A.btCapsuleShape(.38,1.8-.76),ghost=new A.btPairCachingGhostObject(),t=new A.btTransform(),v=new A.btVector3(0,.95,0);t.setIdentity();t.setOrigin(v);ghost.setWorldTransform(t);ghost.setCollisionShape(shape);ghost.setCollisionFlags(16);w.addCollisionObject(ghost,128,1|2|4);
 const k=new A.btKinematicCharacterController(ghost,shape,.42,1);k.setGravity(16);k.setJumpSpeed(5.9);k.setMaxSlope(Math.PI/4);k.setUseGhostSweepTest(ghostSweep);w.addAction(k);
 const dir=new A.btVector3(0,0,-4.75/60);
 try{let maxY=0;for(let i=0;i<100;i++){k.setWalkDirection(dir);sys.step(1/60);maxY=Math.max(maxY,ghost.getWorldTransform().getOrigin().y());}
  const z=ghost.getWorldTransform().getOrigin().z();console.log(JSON.stringify({step:level,ghostSweep,z,maxY,crossed:z<-4}));}
 finally{w.removeAction(k);w.removeCollisionObject(ghost);for(const a of [k,ghost,shape,t,v,dir])A.destroy(a);app.destroy();A.destroy(cb);}
}
