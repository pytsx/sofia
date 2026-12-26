import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,instantiateAnimatedCharacter,attachSharedRigPose,createLocalBodyVisibility,attachFirstPersonViewmodel} from '@sofia/engine';
import {Asset,Texture,Entity,Mat4} from '@sofia/engine/playcanvas';
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';
import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';

const base=new URL('../public/assets/characters/',import.meta.url);
const clips={idle:'Idle',walk:'Walk',run:'Run'};
async function load(app,file,manifestFile,expectedHash){
  const bytes=await readFile(new URL(file,base));
  if(expectedHash)assert.equal(createHash('sha256').update(bytes).digest('hex'),expectedHash);
  else if(manifestFile){
    const manifest=JSON.parse(await readFile(new URL(manifestFile,base),'utf8'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
  }
  const options={image:{processAsync(_image,callback){
    // Headless texture decoding only; original native joints, hierarchy,
    // inverse-bind matrices, skins, model and animation remain real.
    const asset=new Asset('headless-image','texture');
    asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});
    asset.loaded=true;app.assets.add(asset);callback(null,asset);
  }}};
  const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const parsed=await new Promise((res,rej)=>GlbParser.parse(file,'',input,app.graphicsDevice,app.assets,options,[],(err,data)=>err?rej(err):res(data)));
  const asset=new Asset(file,'container');app.assets.add(asset);asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;
  return {asset,parsed};
}
async function loadSharedEye(app){
  const manifest=JSON.parse(await readFile(new URL('legacy-player-body-manifest.json',base),'utf8'));
  const {file,sha256}=manifest.arms;
  assert.match(file,/^legacy-player-(?:world-)?arms\.glb$/);assert.match(sha256,/^[a-f0-9]{64}$/);
  assert.equal(manifest.armsSHA256,sha256);
  return load(app,file,null,sha256);
}
const vectorSame=(a,b)=>assert.deepEqual(a.toArray(),b.toArray());
const matrixSame=(a,b)=>{for(let i=0;i<16;i++)assert.ok(Math.abs(a.data[i]-b.data[i])<1e-4,'Shared local sword socket matrix');};
function allJoints(character){
 const map=new Map();
 const visit=n=>{
   for(const m of n.render?.meshInstances??[])for(const bone of m.skinInstance?.bones??[])map.set(bone.name,bone);
   for(const child of n.children)visit(child);
 };
 visit(character.visual);return map;
}
function verifyPose(a,b){
 assert.equal(a.size,65);assert.equal(b.size,65);
 for(const [name,source] of a){const target=b.get(name);assert.ok(target,name);vectorSame(source.getLocalPosition(),target.getLocalPosition());vectorSame(source.getLocalRotation(),target.getLocalRotation());vectorSame(source.getLocalScale(),target.getLocalScale());}
}

test('original full body and eye mesh share one native evaluated pose across camera swap and action without timeline or physical-root reset',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const world=await load(app,'legacy-player-body.glb','legacy-player-body-manifest.json');
  const eye=await loadSharedEye(app);
  const master=instantiateAnimatedCharacter(app,world.asset,{name:'World Pilgrim',forwardOffset:180,clips});
  const follower=instantiateAnimatedCharacter(app,eye.asset,{name:'Eye Pilgrim',forwardOffset:180,clips});
  const pose=attachSharedRigPose(runtime,master,follower);
  const masterJoints=allJoints(master),followerJoints=allJoints(follower);
  assert.equal(pose.jointCount,65);assert.equal(master.visual.anim.enabled,true);assert.equal(follower.visual.anim.enabled,false);
  // Both real sword grips use the exact original socket, independently of
  // the distinct camera/actor transform. No hand-root proxy or teleport.
  const modelSocket=master.visual.findByName('PilgrimSwordSocket');assert.ok(modelSocket);
  const eyeSocket=follower.visual.findByName('PilgrimSwordSocket');assert.ok(eyeSocket,'Original derived eye grip socket');
  assert.equal(modelSocket.parent.name,'hand_r');assert.equal(eyeSocket.parent.name,'hand_r');
  assert.ok(Math.abs(eyeSocket.getLocalPosition().x+.048)<1e-6);
  assert.ok(Math.abs(eyeSocket.getLocalPosition().y-.094)<1e-6);
  assert.ok(Math.abs(eyeSocket.getLocalPosition().z-.123)<1e-6);
  const socketLocal=entity=>entity.getLocalTransform();
  const camera=new Entity('Camera');camera.addComponent('camera',{fov:73});app.root.addChild(camera);
  master.root.setPosition(13,2,-17);camera.setPosition(13,3.67,-17);
  const rootBefore=master.root.getPosition().clone();
  const visibility=createLocalBodyVisibility(app,master.visual);
  const viewmodel=attachFirstPersonViewmodel(runtime,camera,follower);
  runtime.defer(visibility.dispose);
  const tick=(n,view)=>{for(let i=0;i<n;i++){
    app.update([1/60,1/120,1/40][i%3]);
    // Verify automatic frame order before any manual synchronization.
    verifyPose(masterJoints,followerJoints);
    viewmodel.update({view,actualSpeed:0,yaw:0,dt:1/60});
    // A view change occurs between native output frames. The same pose is
    // available immediately on enabling; the next frame advances master.
    verifyPose(masterJoints,followerJoints);
    vectorSame(master.root.getPosition(),rootBefore);
    matrixSame(socketLocal(modelSocket),socketLocal(eyeSocket));
    if(view==='first'){
      const relative=(rig,socket)=>new Mat4().copy(rig.visual.getWorldTransform()).invert().mul(socket.getWorldTransform());
      matrixSame(relative(master,modelSocket),relative(follower,eyeSocket));
    }
  }};
  runtime.start();
  visibility.setHidden(true);tick(30,'first');
  const expectPose=(joint,[x,y,z,w])=>{
    const q=masterJoints.get(joint).getLocalRotation();
    const dot=(q.x*x+q.y*y+q.z*z+q.w*w)/Math.hypot(q.x,q.y,q.z,q.w)/Math.hypot(x,y,z,w);
    assert.ok(Math.acos(Math.min(1,Math.abs(dot)))*360/Math.PI<.1,joint+' previously approved idle digit');
  };
  expectPose('index_02_l',[0,.00005,-.00053,.9999999]);
  expectPose('thumb_02_l',[.2193905,.0238001,-.0053,.9753324]);
  expectPose('index_02_r',[0,-.00005,.00053,.9999999]);
  const leftIdle=masterJoints.get('index_02_l').getLocalRotation().clone();
  tick(75,'third');tick(115,'first');vectorSame(masterJoints.get('index_02_l').getLocalRotation(),leftIdle);
  master.setAction('SwordIdle',{loop:true,blend:.12});tick(30,'first');
  expectPose('index_02_l',[0,.00005,-.00053,.9999999]);
  expectPose('index_02_r',[.5627427,.0002569,.0004663,.826632]); // original right sword grip
  master.clearAction();
  master.setMotion('walk',4.75);tick(30,'first');
  const gaitTime=master.animationTime;assert.ok(gaitTime>0&&pose.normalizedTime>=0&&pose.normalizedTime<1);
  const gaitPhase=pose.normalizedTime;visibility.setHidden(false);viewmodel.setVisible(false);
  assert.equal(pose.animationTime,gaitTime);assert.equal(pose.normalizedTime,gaitPhase);
  tick(15,'third');assert.notEqual(pose.normalizedTime,gaitPhase);
  master.setAction('SwordSlash',{speed:1,loop:false,restart:true,blend:.04});
  tick(5,'third');const actionTime=pose.animationTime,phase=pose.normalizedTime;
  assert.ok(actionTime>0&&phase>0&&phase<1);
  visibility.setHidden(true);viewmodel.setVisible(true);pose.sync();verifyPose(masterJoints,followerJoints);
  assert.equal(pose.animationTime,actionTime);assert.equal(pose.normalizedTime,phase);
  tick(5,'first');assert.ok(pose.animationTime>actionTime);assert.match(pose.animationState,/SwordSlash/);
  master.setAction('SwordBlock',{speed:1,loop:false,restart:true,blend:.04});tick(8,'first');
  master.freezeAnimationAt(master.clipDuration('SwordBlock')*.5);tick(6,'third');
  const held=pose.animationTime;tick(8,'first');assert.equal(pose.animationTime,held);
  master.clearAction();tick(10,'first');assert.equal(pose.animationState,'walk');
  master.setAction('Guard',{speed:1,loop:false,restart:true,blend:.04});master.freezeAnimationAt(master.clipDuration('Guard')*.65);tick(6,'third');
  assert.ok(Math.abs(pose.normalizedTime-.65)<.001);
  master.setAction('CastSweep',{speed:1,loop:false,restart:true,blend:.04});tick(6,'third');const castTime=pose.animationTime;
  tick(6,'first');assert.ok(pose.animationTime>castTime);assert.match(pose.animationState,/CastSweep/);
  assert.equal(follower.visual.anim.enabled,false);
  master.dispose();
 }finally{runtime.dispose();}
});

test('shared rig rejects a different skeleton instead of approximating or retargeting bones',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const eye=await loadSharedEye(app);
  const different=await load(app,'humanoid.glb');
  const master=instantiateAnimatedCharacter(app,different.asset,{clips}),follower=instantiateAnimatedCharacter(app,eye.asset,{clips});
  assert.throws(()=>attachSharedRigPose(runtime,master,follower),/joint count mismatch/);
  assert.equal(follower.visual.anim.enabled,true);
  master.dispose();follower.dispose();
 }finally{runtime.dispose();}
});


test('shared rig rejects a same-count rig with altered inverse bind before disabling the follower animator',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const world=await load(app,'legacy-player-body.glb','legacy-player-body-manifest.json');
  const eye=await loadSharedEye(app);
  const master=instantiateAnimatedCharacter(app,world.asset,{clips}),follower=instantiateAnimatedCharacter(app,eye.asset,{clips});
  let followerSkin=null;
  const visit=node=>{
    for(const mesh of node.render?.meshInstances??[])if(mesh.skinInstance)followerSkin??=mesh.skinInstance.skin;
    for(const child of node.children)visit(child);
  };visit(follower.visual);assert.ok(followerSkin);
  // Deliberately corrupt only this isolated test fixture's inverse bind.
  // Fifty or sixty matching names alone cannot authorize retargeting.
  followerSkin.inverseBindPose[0].data[12]+=.03;
  assert.throws(()=>attachSharedRigPose(runtime,master,follower),/bind\/hierarchy mismatch/);
  assert.equal(follower.visual.anim.enabled,true);
  master.dispose();follower.dispose();
 }finally{runtime.dispose();}
});

test('shared world master preserves original upper/forearm lengths and bounded measured joint bends during every native clip',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const world=await load(app,'legacy-player-body.glb','legacy-player-body-manifest.json');
  const master=instantiateAnimatedCharacter(app,world.asset,{clips});runtime.start();
  const angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,a.dot(b)/(a.length()*b.length()))))*180/Math.PI;
  const point=(name,side)=>master.visual.findByName(name+'_'+side).getPosition().clone();
  const extrema={elbow:[180,0],wrist:[180,0]};
  for(const required of ['SwordIdle','SwordWalk','SwordRun','SwordSlash','SwordBlock'])assert.ok(master.clipNames.includes(required),required+' source clip');
  master.setAction('SwordIdle',{blend:0,loop:false,restart:true});app.update(1/60);
  const grip=[];
  for(const finger of ['index','middle','ring','pinky','thumb'])for(const joint of ['01','02','03']){
   const node=master.visual.findByName(finger+'_'+joint+'_r');assert.ok(node);grip.push([node,node.getLocalRotation().clone()]);
  }
  for(const clip of master.clipNames){
   master.setAction(clip,{speed:1,loop:false,blend:0,restart:true});
   for(let i=0;i<=Math.ceil(master.clipDuration(clip)*60);i++){
    app.update(1/60);
    if(clip.startsWith('Sword'))for(const [joint,expected] of grip){
      const q=joint.getLocalRotation(),dot=(q.x*expected.x+q.y*expected.y+q.z*expected.z+q.w*expected.w)/Math.hypot(q.x,q.y,q.z,q.w)/Math.hypot(expected.x,expected.y,expected.z,expected.w);
      assert.ok(Math.acos(Math.min(1,Math.abs(dot)))*360/Math.PI<.1,clip+' original closed right-hand grip '+joint.name);
    }
    for(const side of ['l','r']){
     const a=point('upperarm',side),b=point('lowerarm',side),c=point('hand',side),d=point('middle_01',side);
     const upper=a.sub(b),forearm=c.clone().sub(b),palm=d.sub(c);
     assert.ok(Math.abs(upper.length()-.25112)<.001,clip+' upper-arm length');
     assert.ok(Math.abs(forearm.length()-.24359)<.001,clip+' forearm length');
     const elbow=angle(upper,forearm),wrist=angle(forearm,palm);
     // Bounded observed original rig bend (not an anatomical solver).
     assert.ok(elbow>45&&elbow<175,clip+' elbow angular extreme '+elbow);
     assert.ok(wrist<68,clip+' wrist angular extreme '+wrist);
     for(const [name,v] of Object.entries({elbow,wrist})){
      extrema[name][0]=Math.min(extrema[name][0],v);extrema[name][1]=Math.max(extrema[name][1],v);
     }
    }
   }
  }
  console.log('Native shared world master authored elbow/wrist extrema (°)',extrema);
  master.dispose();
 }finally{runtime.dispose();}
});

test('actual shared Selva presenter drives one source action, real grip and calibrated animated-eye framing across V',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const world=await load(app,'legacy-player-body.glb','legacy-player-body-manifest.json'),eye=await loadSharedEye(app);
  const body=instantiateAnimatedCharacter(app,world.asset,{forwardOffset:180,clips}),arms=instantiateAnimatedCharacter(app,eye.asset,{forwardOffset:180,clips});
  const {createCombatAnimationPresenter}=await import('../src/combat-animation.js');
  const {Vec3}=await import('@sofia/engine/playcanvas');
  const worldCamera=new Entity('Player eye');worldCamera.addComponent('camera');app.root.addChild(worldCamera);worldCamera.setPosition(2,4,6);worldCamera.setEulerAngles(-32,57,0);
  const eyeSocket=arms.visual.findByName('PilgrimEyeSocket');assert.ok(eyeSocket);assert.equal(eyeSocket.parent.name,'Head');
  const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms,{framing:'fixed',eyeAnchor:eyeSocket,eyeOffset:{x:0,y:-.025,z:-.10},fov:54,cameraPitch:-14.6});
  const pose=attachSharedRigPose(runtime,body,arms),combat=createCombatAnimationPresenter(body,arms,{legacyArms:true,sharedPose:true});
  const p={activeSlot:'sword',shield:false,charge:0},snapshot={mode:'play',player:p},source=allJoints(body),follower=allJoints(arms);
  let speed=0,view='first';
  runtime.onFixed(dt=>{body.setMotion(speed>.12?'walk':'idle',speed);combat.update(snapshot,dt,speed);});
  runtime.onFrame(dt=>viewmodel.update({view,actualSpeed:speed,yaw:0,dt,poseOffset:combat.poseOffset}));
  runtime.start();const tick=n=>{for(let i=0;i<n;i++){app.update(1/60);verifyPose(source,follower);}};
  tick(12);assert.match(body.animationState,/SwordIdle/);assert.equal(arms.visual.anim.enabled,false);
  const target=worldCamera.getWorldTransform().transformPoint(new Vec3(0,-.025,-.10));
  assert.ok(eyeSocket.getPosition().distance(target)<1e-5);
  speed=1.25;tick(12);assert.match(body.animationState,/SwordWalk/);
  speed=4.75;tick(12);assert.match(body.animationState,/SwordRun/);
  combat.event({type:'attack',id:'player',action:'sword',combo:0});tick(4);assert.match(body.animationState,/SwordSlash/);
  const phase=pose.normalizedTime;view='third';viewmodel.setVisible(false);tick(4);assert.ok(pose.normalizedTime>phase);assert.match(body.animationState,/SwordSlash/);
  view='first';viewmodel.setVisible(true);tick(3);assert.match(body.animationState,/SwordSlash/);assert.ok(eyeSocket.getPosition().distance(target)<1e-5);
  combat.event({type:'slot'});p.activeSlot='ice';speed=0;combat.event({type:'cast',id:'ice',heavy:false});tick(6);assert.match(body.animationState,/CastReach/,'no different body cast workaround in shared mode');
  tick(30);p.charge=.6;tick(5);assert.match(body.animationState,/Guard/);assert.ok(Math.abs(pose.normalizedTime-.6)<.002);
 }finally{runtime.dispose();}
});
