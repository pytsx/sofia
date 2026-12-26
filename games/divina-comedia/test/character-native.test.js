import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,instantiateAnimatedCharacter,createLocalBodyVisibility,attachFirstPersonViewmodel} from '@sofia/engine';
import {Asset,Texture,LAYERID_WORLD,Entity,ASPECT_MANUAL} from '@sofia/engine/playcanvas';
// Native parser used in headless tests only; browser uses public registry.
import {GlbParser} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js';
import {GlbContainerResource} from 'playcanvas/build/playcanvas/src/framework/parsers/glb-container-resource.js';

const bodyHash='87cba330e9aae0841ee4886ee68955c7fe5a486df1b0686fab000353434485c3';
const armsHash='5c6a1d266195b85c8e8930cd6a17cd3ebc70113e5a3d1f7f28cf9556a5d8148e';
async function nativeContainer(app,file,expected,{skinned=true}={}){
  const bytes=await readFile(new URL('../public/assets/characters/'+file,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected);
  // NullGraphicsDevice cannot decode browser images. Supply native 1×1
  // textures ONLY here; original mesh, joints, skin and animation are parsed.
  const options={image:{processAsync(_image,callback){
    const asset=new Asset('headless-image','texture');
    asset.resource=new Texture(app.graphicsDevice,{width:1,height:1});
    asset.loaded=true;app.assets.add(asset);callback(null,asset);
  }}};
  const input=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const parsed=await new Promise((resolve,reject)=>GlbParser.parse(file,'',input,app.graphicsDevice,app.assets,options,[],(error,data)=>error?reject(error):resolve(data)));
  if(skinned){assert.ok(parsed.animations.length>=3);assert.ok(parsed.skins.length>0);}
  const asset=new Asset(file,'container');app.assets.add(asset);
  asset.resource=new GlbContainerResource(parsed,asset,app.assets,GlbParser.createDefaultMaterial());asset.loaded=true;
  return asset;
}
const clipMap={idle:'Idle',creep:'Walk',walk:'Run',run:'Run'};
const speedByState={creep:1.04,walk:6.02,run:6.02};

test('authored human GLB uses native proportional skin, exact clips and velocity-matched gait',async()=>{
  const runtime=createHeadlessRuntime();
  const {app}=runtime;
  let character;
  try{
    character=instantiateAnimatedCharacter(app,await nativeContainer(app,'humanoid.glb',bodyHash),{
      name:'Viajante',scale:1,forwardOffset:180,clips:clipMap,speedByState
    });
    runtime.start();
    const layer=app.scene.layers.getLayerById(LAYERID_WORLD);
    const originalDraw=layer.meshInstances.slice(),originalShadows=layer.shadowCasters.slice();
    assert.ok(originalDraw.length>0&&originalShadows.length>0);
    const visibility=createLocalBodyVisibility(app,character.visual);
    visibility.setHidden(true);
    assert.equal(layer.meshInstances.length,0,'First person does not draw a local body mesh');
    assert.deepEqual(layer.shadowCasters,originalShadows,'Real native body shadows remain');
    const snapshot=()=>{
      const values=[];
      const visit=node=>{const q=node.getLocalRotation();values.push(q.x,q.y,q.z,q.w);for(const child of node.children)visit(child);};
      visit(character.visual);return values;
    };
    for(let i=0;i<12;i++)app.update(1/60);
    assert.equal(character.animationState,'idle');
    const idle=snapshot();
    character.setMotion('walk',4.75);
    for(let i=0;i<30;i++)app.update(1/60);
    assert.equal(character.animationState,'walk');assert.ok(character.animationTime>0);
    assert.ok(Math.abs(character.visual.anim.speed-4.75/6.02)<1e-6);
    assert.ok(snapshot().some((v,i)=>Math.abs(v-idle[i])>.01),'Actual native joint pose must change');
    character.setMotion('run',7.35);
    for(let i=0;i<30;i++)app.update(1/60);
    assert.equal(character.animationState,'run');assert.ok(Math.abs(character.visual.anim.speed-7.35/6.02)<1e-6);
    visibility.setHidden(false);
    assert.deepEqual(new Set(layer.meshInstances),new Set(originalDraw));
    assert.deepEqual(new Set(layer.shadowCasters),new Set(originalShadows));
    visibility.dispose();
  }finally{character?.dispose();runtime.dispose();}
});

test('real Guard arm rig projects both anatomical hands and isolates overlay draw/shadow lists',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const worldCamera=new Entity('World camera');worldCamera.addComponent('camera',{fov:70});app.root.addChild(worldCamera);
    worldCamera.setPosition(0,1.64,0);
    const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{
      name:'Native arms',scale:1,forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}
    });
    const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms);
    const world=app.scene.layers.getLayerById(LAYERID_WORLD);
    const layer=viewmodel.layer;
    assert.ok(layer.meshInstances.length>0,'Actual GLB arm meshes belong to the overlay');
    assert.equal(world.meshInstances.length,0,'No duplicated arms in world render');
    assert.equal(world.shadowCasters.length,0,'No duplicated world body shadows');
    assert.equal(layer.shadowCasters.length,0,'First-person arms do not cast a second shadow');
    assert.equal(viewmodel.camera.camera.clearColorBuffer,false);
    assert.equal(viewmodel.camera.camera.clearDepthBuffer,true);
    assert.ok(viewmodel.camera.camera.priority>worldCamera.camera.priority);
    assert.deepEqual(viewmodel.camera.camera.layers,[layer.id]);
    runtime.start();
    for(let i=0;i<30;i++)app.update(1/60);
    const camera=viewmodel.camera.camera;
    camera.aspectRatioMode=ASPECT_MANUAL;camera.aspectRatio=1280/720;
    camera.onAppPrerender();
    const hands=['hand_l','hand_r'].map(name=>{
      const joint=arms.visual.findByName(name);assert.ok(joint,'Original hand joint '+name);
      const position=joint.getPosition(),screen=camera.worldToScreen(position,undefined,1280,720);
      return {x:screen.x/1280,y:screen.y/720};
    });
    console.log('Native guard hand projection:',hands);
    assert.ok(hands[0].x>.04&&hands[0].x<.48&&hands[1].x>.52&&hands[1].x<.96);
    assert.ok(hands.every(p=>p.y>.52&&p.y<.98),'Both guard hands must be inside lower screen');
    viewmodel.update({view:'third',actualSpeed:0,yaw:0,dt:1/60});
    assert.equal(viewmodel.visible,false);assert.equal(viewmodel.camera.camera.enabled,false);
    assert.equal(viewmodel.camera.enabled,true,'Hidden rig entity stays enabled');
    arms.setAction('SwordSlash',{restart:true});app.update(1/60);
    const hiddenStart=arms.animationTime;
    for(let i=0;i<12;i++)app.update(1/60);
    assert.ok(arms.animationTime>hiddenStart+.1,'Native action keeps advancing out of view');
    const hiddenPhase=arms.animationTime;
    viewmodel.update({view:'first',actualSpeed:4.75,yaw:.4,dt:1/60});
    assert.equal(viewmodel.visible,true);assert.equal(viewmodel.camera.camera.enabled,true);
    assert.equal(arms.animationTime,hiddenPhase,'Camera switch does not reset native clip');
    assert.ok(arms.root.getLocalPosition().length()>1);
  }finally{runtime.dispose();}
});

test('native authored combat interrupts gait, uses both same rig poses, holds an authored block, and recovers',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const body=instantiateAnimatedCharacter(app,await nativeContainer(app,'humanoid.glb',bodyHash),{clips:clipMap,speedByState});
    const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}});
    const {createCombatAnimationPresenter}=await import('../src/combat-animation.js');
    const combat=createCombatAnimationPresenter(body,arms);
    const state={mode:'play',player:{activeSlot:'sword',shield:false}};
    const tick=n=>{for(let i=0;i<n;i++){body.setMotion('walk',4.75);combat.update(state,1/60,4.75);app.update(1/60);}};
    const hand=c=>c.visual.findByName('hand_r').getLocalRotation().clone();
    runtime.start();tick(20);
    const original=hand(arms);
    combat.event({type:'attack',id:'player',action:'sword',combo:0});
    tick(10);
    assert.match(body.animationState,/SwordSlash/);assert.match(arms.animationState,/SwordSlash/);
    assert.ok(!hand(arms).equals(original));
    assert.ok(body.animationTime>0&&arms.animationTime>0);
    tick(16);
    assert.equal(body.animationState,'walk');assert.match(arms.animationState,/SwordIdle/);
    state.player.shield=true;tick(30);
    assert.match(arms.animationState,/SwordBlock/);assert.equal(arms.visual.anim.speed,0);
    const frozen=hand(arms);tick(20);assert.ok(hand(arms).equals(frozen));
    state.player.shield=false;tick(12);assert.equal(body.animationState,'walk');
    state.player.activeSlot='fire';combat.event({type:'slot'});combat.event({type:'cast',id:'fire',heavy:false});
    tick(8);assert.match(arms.animationState,/CastSweep/);
    tick(14);assert.match(arms.animationState,/action:Idle/);
    combat.event({type:'cast',id:'ice',heavy:true});tick(8);
    assert.match(body.animationState,/CastReach/);
    state.mode='paused';tick(1);assert.equal(body.animationState,'walk');
    body.dispose();arms.dispose();
  }finally{runtime.dispose();}
});

test('shared native prefab clones do not unload owner asset on discard or failed clone',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const asset=await nativeContainer(app,'humanoid.glb',bodyHash);
    const clone=instantiateAnimatedCharacter(app,asset,{clips:clipMap,ownsAsset:false});
    const clone2=instantiateAnimatedCharacter(app,asset,{clips:clipMap,ownsAsset:false});
    clone.dispose();assert.equal(app.assets.get(asset.id),asset);assert.ok(asset.resource);
    assert.throws(()=>instantiateAnimatedCharacter(app,asset,{clips:{idle:'bad',walk:'Walk',run:'Run'},ownsAsset:false}),/not found/);
    assert.equal(app.assets.get(asset.id),asset);assert.ok(asset.resource);
    runtime.start();clone2.setMotion('run',7.35);for(let i=0;i<12;i++)app.update(1/60);
    assert.equal(clone2.animationState,'run');clone2.dispose();assert.ok(asset.resource);
    asset.unload();app.assets.remove(asset);
  }finally{runtime.dispose();}
});

test('native combat viewmodel has meaningful projected hand motion without modifying joints',async()=>{
  const runtime=createHeadlessRuntime(),{app}=runtime;
  try{
    const worldCamera=new Entity('Combat camera');worldCamera.addComponent('camera',{fov:70});app.root.addChild(worldCamera);
    worldCamera.setPosition(0,1.67,0);
    const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}});
    const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms);
    const camera=viewmodel.camera.camera;camera.aspectRatioMode=ASPECT_MANUAL;camera.aspectRatio=1280/720;
    runtime.start();
    const captures={};
    for(const [clip,duration] of [['Idle',2.5],['SwordIdle',1.6666666],['SwordSlash',1.5333333],['SwordBlock',1.2],['CastReach',.9333333],['CastSweep',.8]]){
      const poseOffset=clip.startsWith('Sword')?{x:0,y:.30,z:-.42}:clip==='Idle'?{x:0,y:.32,z:-.42}:undefined;
      for(let j=0;j<30;j++)viewmodel.update({view:'first',actualSpeed:0,yaw:0,dt:1/60,poseOffset});
      arms.setAction(clip,{blend:0,speed:1,restart:true});
      const samples=[];
      for(let i=0;i<Math.floor(duration*60);i++){
        app.update(1/60);camera.onAppPrerender();
        if(i%6===0)samples.push(['hand_l','hand_r'].map(name=>{
          const p=camera.worldToScreen(arms.visual.findByName(name).getPosition(),undefined,1280,720);
          return [Math.round(p.x/12.8),Math.round(p.y/7.2),Math.round(p.z*100)/100];
        }));
      }
      captures[clip]=samples;
    }
    console.log('Native combat projected frames containing a hand:',Object.fromEntries(Object.entries(captures).map(([clip,samples])=>[clip,[samples.filter(frame=>frame.some(([x,y,z])=>x>0&&x<100&&y>0&&y<100&&z>0)).length,samples.length]])));
    for(const [clip,samples] of Object.entries(captures)){
      assert.ok(samples.some(frame=>frame.some(([x,y,z])=>x>0&&x<100&&y>0&&y<100&&z>0)),clip+' shows at least one real hand');
      if(!['SwordIdle','Idle'].includes(clip))assert.ok(samples.some((frame,i)=>i>0&&frame.some((p,h)=>Math.hypot(p[0]-samples[0][h][0],p[1]-samples[0][h][1])>10)),clip+' real motion');
    }
  }finally{runtime.dispose();}
});

test('original 65-bone Pilgrim eye rig has authentic open-handed poses and original metalwork, native clip durations and exact sword socket',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const asset=await nativeContainer(app,'legacy-player-arms.glb','a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb');
  const body=instantiateAnimatedCharacter(app,await nativeContainer(app,'humanoid.glb',bodyHash),{clips:clipMap,speedByState});
  const arms=instantiateAnimatedCharacter(app,asset,{forwardOffset:180,clips:{idle:'Idle',walk:'Walk',run:'Run'}});
  const propAsset=await nativeContainer(app,'legacy/pilgrim-sword.glb','d6112f520793b5e8e42cd2917e701bbabfc8b633d91ee70867ac91148164c0b0',{skinned:false});
  const prop=propAsset.resource.instantiateRenderEntity({castShadows:false});
  const hand=arms.visual.findByName('hand_r');assert.ok(hand);hand.addChild(prop);prop.setLocalPosition(-.048,.094,.123);prop.setLocalEulerAngles(90,0,0);prop.setLocalScale(.88,.88,.88);
  const worldCamera=new Entity('Original eye camera');worldCamera.addComponent('camera',{fov:70});app.root.addChild(worldCamera);
  worldCamera.setPosition(0,1.67,0);
  const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms);
  const camera=viewmodel.camera.camera;camera.aspectRatioMode=ASPECT_MANUAL;camera.aspectRatio=1280/720;
  const {createCombatAnimationPresenter}=await import('../src/combat-animation.js');
  const combat=createCombatAnimationPresenter(body,arms,{legacyArms:true});
  assert.ok(Math.abs(arms.clipDuration('SwordSlash')-.4)<1e-6);
  assert.ok(body.clipDuration('SwordSlash')>1.5);
  const state={mode:'play',player:{activeSlot:'fire',shield:false,charge:0}};
  const inside=()=>{camera.onAppPrerender();return ['hand_l','hand_r'].some(name=>{const p=camera.worldToScreen(arms.visual.findByName(name).getPosition(),undefined,1280,720);return p.x>0&&p.x<1280&&p.y>0&&p.y<720&&p.z>0;});};
  const tick=(n,speed=0)=>{let visible=0;for(let i=0;i<n;i++){body.setMotion(speed?'walk':'idle',speed);combat.update(state,1/60,speed);viewmodel.update({view:'first',actualSpeed:speed,yaw:0,dt:1/60,poseOffset:combat.poseOffset});app.update(1/60);if(inside())visible++;}return visible;};
  runtime.start();prop.enabled=false;assert.ok(tick(45)>35);
  assert.match(arms.animationState,/action:Idle/);
  assert.ok(tick(20,7.35)>5);assert.match(arms.animationState,/action:Run/);assert.deepEqual(combat.poseOffset,{x:0,y:-.22,z:.21});
  tick(15);
  worldCamera.setEulerAngles(-40,65,0);camera.fov=56;
  state.player.charge=.65;tick(4);assert.match(arms.animationState,/Guard/);assert.equal(arms.visual.anim.speed,0);
  state.player.charge=0;combat.event({type:'cast',id:'fire'});assert.ok(tick(14)>5);assert.match(arms.animationState,/CastSweep/);
  tick(12);assert.match(arms.animationState,/Idle/);
  worldCamera.setEulerAngles(40,-50,0);camera.fov=68;
  state.player.activeSlot='sword';combat.event({type:'slot'});prop.enabled=true;tick(20);
  const old=prop.getPosition().clone();combat.event({type:'attack',id:'player',action:'sword',combo:0});
  assert.ok(tick(12)>3);assert.match(arms.animationState,/SwordSlash/);assert.ok(prop.getPosition().distance(old)>.04);
  assert.ok(Math.abs(arms.visual.anim.speed-1)<1e-6);assert.ok(body.visual.anim.speed>3);
  tick(16);assert.match(arms.animationState,/SwordIdle/);
  state.player.shield=true;assert.ok(tick(35)>10);assert.match(arms.animationState,/SwordBlock/);assert.equal(arms.visual.anim.speed,0);
  state.player.shield=false;tick(15);assert.match(arms.animationState,/SwordIdle/);
  body.dispose();runtime.dispose();propAsset.unload();
 }finally{runtime.dispose();}
});


test('original eye rig keeps upper and forearm lengths through all authored native clip samples and angular extrema',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const asset=await nativeContainer(app,'legacy-player-arms.glb','a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb');
  const arms=instantiateAnimatedCharacter(app,asset,{clips:{idle:'Idle',walk:'Walk',run:'Run'}});
  runtime.start();
  const point=(name,side)=>arms.visual.findByName(name+'_'+side).getPosition().clone();
  const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.dot(b)/(a.length()*b.length()))))*180/Math.PI;
  const limits={elbow:[180,0],wrist:[180,0]};
  for(const clip of arms.clipNames){
    arms.setAction(clip,{speed:1,blend:0,restart:true});
    const frames=Math.ceil(arms.clipDuration(clip)*60);
    for(let i=0;i<=frames;i++){
      app.update(1/60);
      for(const side of ['l','r']){
       const a=point('upperarm',side),b=point('lowerarm',side),c=point('hand',side),d=point('middle_01',side);
       const upper=a.sub(b),lower=c.clone().sub(b),palm=d.sub(c);
       assert.ok(Math.abs(upper.length()-.2511)<.001,clip+' original upper-arm length');
       assert.ok(Math.abs(lower.length()-.2436)<.001,clip+' original forearm length');
       const elbow=angle(upper,lower),wrist=angle(lower,palm);
       assert.ok(elbow>45&&elbow<175,clip+' unexpected elbow hyperextension');
       assert.ok(wrist<68,clip+' unexpected wrist bend');
       limits.elbow=[Math.min(limits.elbow[0],elbow),Math.max(limits.elbow[1],elbow)];
       limits.wrist=[Math.min(limits.wrist[0],wrist),Math.max(limits.wrist[1],wrist)];
      }
    }
  }
  console.log('Native authored joint extrema (degrees)',limits);
  arms.dispose();
 }finally{runtime.dispose();}
});

test('stationary Pilgrim finger curves stay stable across native loop boundaries without freezing breathing',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const asset=await nativeContainer(app,'legacy-player-arms.glb','a91a58c4350369e397fba6ee0de68068074afa6ff4c58227952bceb223f431eb');
  const arms=instantiateAnimatedCharacter(app,asset,{clips:{idle:'Idle',walk:'Walk',run:'Run'}});
  const digits=[];
  for(const side of ['l','r'])for(const finger of ['index','middle','ring','pinky','thumb'])for(const joint of ['01','02','03']){
   const node=arms.visual.findByName(finger+'_'+joint+'_'+side);assert.ok(node);digits.push(node);
  }
  const spine=arms.visual.findByName('spine_02');
  const angle=(a,b)=>{
   // Relative unit-quaternion angular distance, insensitive to sign.
   const dot=(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)/Math.hypot(a.x,a.y,a.z,a.w)/Math.hypot(b.x,b.y,b.z,b.w);
   return Math.acos(Math.min(1,Math.abs(dot)))*360/Math.PI;
  };
  runtime.start();const results={};
  for(const clip of ['Idle','SwordIdle']){
   arms.setAction(clip,{loop:true,blend:0,restart:true});
   for(let i=0;i<20;i++)app.update(1/60);
   // Exact dominant rotations from the previous authentic open-hand release.
   // A stable closed fist would pass velocity limits but regress the approved
   // look. Test the open index, curved thumb and original right sword grip.
   const expectPose=(joint,[x,y,z,w])=>assert.ok(angle(arms.visual.findByName(joint).getLocalRotation(),{x,y,z,w})<.1,clip+' previous '+joint+' pose');
   expectPose('index_02_l',[0,.00005,-.00053,.9999999]);
   expectPose('thumb_02_l',[.2193905,.0238001,-.0053,.9753324]);
   if(clip==='Idle')expectPose('index_02_r',[0,-.00005,.00053,.9999999]);
   else expectPose('index_02_r',[.5627427,.0002569,.0004663,.826632]);
   let previous=digits.map(b=>b.getLocalRotation().clone()),previousSpine=spine.getLocalRotation().clone(),spineTravel=0,max=0,squares=0,count=0;
   // Three complete loops at the real 60 Hz native evaluation rate.
   for(let i=0;i<450;i++){
    app.update(1/60);
    const next=digits.map(b=>b.getLocalRotation().clone()),nextSpine=spine.getLocalRotation().clone();
    for(let j=0;j<next.length;j++){const speed=angle(previous[j],next[j])*60;max=Math.max(max,speed);squares+=speed*speed;count++;}
    spineTravel+=angle(previousSpine,nextSpine);previousSpine=nextSpine;previous=next;
   }
   results[clip]={max,rms:Math.sqrt(squares/count),spineTravel};
  }
  console.log('Native stationary finger velocity (°/s) over three cycles',results);
  for(const [clip,m] of Object.entries(results)){
   assert.ok(m.max<1&&m.rms<.2,clip+' visible finger twitch');
   assert.ok(m.spineTravel>1,clip+' breathing/torso motion remains animated');
  }
  arms.dispose();
 }finally{runtime.dispose();}
});

test('fixed model-space overlay preserves its framing and does not add gait or camera-pitch joint edits',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const worldCamera=new Entity('World eye');worldCamera.addComponent('camera');app.root.addChild(worldCamera);
  const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}});
  const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms,{framing:'fixed',offset:{x:0,y:-1.57,z:-.06},fov:54,cameraPitch:-5.8});
  assert.equal(arms.root.parent,worldCamera);assert.equal(viewmodel.camera.camera.fov,54);
  const offset=arms.root.getLocalPosition().clone(),rotation=arms.root.getLocalRotation().clone();
  for(const pitch of [-45,0,45]){
   worldCamera.setEulerAngles(pitch,20,0);
   viewmodel.update({view:'first',actualSpeed:7.35,yaw:.3,dt:1/60,poseOffset:{x:.25,y:.25,z:.25}});
   assert.ok(arms.root.getLocalPosition().equals(offset));assert.ok(arms.root.getLocalRotation().equals(rotation));
  }
  viewmodel.setVisible(false);assert.equal(arms.root.enabled,true);assert.equal(viewmodel.camera.camera.enabled,false);
 }finally{runtime.dispose();}
});


test('fixed eye anchor follows actual moving socket without changing any authored local pose',async()=>{
 const runtime=createHeadlessRuntime(),{app}=runtime;
 try{
  const worldCamera=new Entity('World eye');worldCamera.addComponent('camera');app.root.addChild(worldCamera);
  const arms=instantiateAnimatedCharacter(app,await nativeContainer(app,'first-person-arms.glb',armsHash),{forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}});
  const eye=new Entity('Eye anchor probe');arms.root.addChild(eye);eye.setLocalPosition(0,1.6,-.08);
  const viewmodel=attachFirstPersonViewmodel(runtime,worldCamera,arms,{framing:'fixed',eyeAnchor:eye,fov:54,cameraPitch:-5.8});
  worldCamera.setPosition(3,5,7);worldCamera.setEulerAngles(-40,85,0);
  eye.setLocalPosition(.02,1.72,.03);const authored=eye.getLocalPosition().clone();
  viewmodel.update({view:'first',actualSpeed:0,yaw:0,dt:1/60});
  assert.ok(eye.getPosition().distance(worldCamera.getPosition())<1e-5);assert.ok(eye.getLocalPosition().equals(authored));
 }finally{runtime.dispose();}
});
