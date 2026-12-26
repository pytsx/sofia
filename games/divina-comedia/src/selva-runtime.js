import './ui/game-ui.css';
import {loadAnimatedCharacter,attachCharacterCamera,attachFirstPersonViewmodel,createFrameMetrics,attachAtmosphere,attachSharedRigPose} from '@sofia/engine';
import {TONEMAP_ACES} from '@sofia/engine/playcanvas';
import {createLegacyInput} from './legacy-input.js';
import {createLegacyWorldPorts} from './legacy-world-ports.js';
import {createSelvaGame,validateSelvaCheckpoint} from './selva-game.js';
import {createGameUI} from './ui/game-ui.js';
import {createLegacyVisuals} from './legacy-visuals.js';
import {selvaAtmosphereProfile} from './selva-atmosphere.js';
import {createCombatAnimationPresenter} from './combat-animation.js';
import {createSelvaAudio} from './selva-audio.js';
import {missionMarker} from './ui/hud-projection.js';
import {createSelvaVfx} from './selva-vfx.js';
import {SELVA_SCENES} from './selva-narrative.js';
import {createSceneSequence} from './scene-sequence.js';

/** Native host composition. Simulation owns rules, player controller owns
 * actual movement and terrain contact, UI consumes only observed state. */
export async function startSelvaRuntime({runtime,canvas,forest,character,characterFile,status,diagnostics,lowQuality=false,legacyArms=true,physicsMode='kinematic',physicsDemo=false,sharedRig=false}){
  const app=runtime.app,ports=createLegacyWorldPorts(forest),legacy=forest.legacy;
  let physics=null,demo=null;
  if(physicsMode==='rapier'){
    status.textContent='Preparando física Rapier…';
    try{
      const {createPhysicsWorld}=await import('@sofia/engine/physics');
      physics=await createPhysicsWorld({heightAt:forest.heightAt,bounds:forest.bounds,solids:forest.colliders,spawn:forest.spawn});
      runtime.defer(physics.dispose);
      if(physicsDemo){const {createPhysicsDemo}=await import('./physics-demo.js');demo=createPhysicsDemo(app,physics,forest);runtime.defer(demo.dispose);}
    }catch(error){throw new RangeError('Física Rapier não conseguiu iniciar. Retire physics=rapier do endereço para usar a versão cinemática.',{cause:error});}
  }
  const newGame=(initial,playerName)=>createSelvaGame({legacy,...ports,initial,playerName});
  let game=newGame(),snapshot=game.snapshot(),ui,input,frameCount=0,atmosphere=null;
  let subtitle=null,subtitleUntil=0,notice='',noticeUntil=0,hurtAt=-Infinity,hitAt=-Infinity;
  const metrics=diagnostics?createFrameMetrics():null;let statsLabel,lastStats=0;
  if(new URLSearchParams(location.search).has('diagnostics')){
    statsLabel=canvas.ownerDocument.createElement('pre');statsLabel.className='sofia-metrics';statsLabel.setAttribute('aria-label','Métricas reais do renderer');canvas.parentElement.append(statsLabel);
    runtime.defer(()=>statsLabel.remove());
  }
  const litState=new Map();let starState;
  status.textContent='Preparando as sombras da Selva…';
  const arms=await loadAnimatedCharacter(app,characterFile(sharedRig?'legacy-player-world-arms.glb':legacyArms?'legacy-player-arms.glb':'first-person-arms.glb'),{
    name:'Viajante — braços nativos',scale:1,forwardOffset:180,clips:legacyArms?{idle:'Idle',walk:'Walk',run:'Run'}:{idle:'Guard',walk:'Guard',run:'Guard'}
  });
  const combat=createCombatAnimationPresenter(character,arms,{legacyArms,animateArms:legacyArms,sharedPose:sharedRig});
  const visuals=await createLegacyVisuals(app,file=>characterFile('legacy/'+file));
  runtime.defer(visuals.dispose);
  const worldSword=visuals.attachSword(character,{sharedSocket:sharedRig}),viewSword=visuals.attachSword(arms,{legacyGrip:legacyArms,sharedSocket:sharedRig});
  // Attach before camera hides world meshes and assigns the viewmodel layer.
  const controller=attachCharacterCamera(runtime,canvas,character,{
    spawn:forest.spawn,heightAt:ports.heightAt,canOccupy:ports.canOccupy,eyeHeight:1.67,physics,sharedFacing:sharedRig,
    allowJump:true,lockInThird:true,scrollZoom:false,movementPolicy:actual=>({...snapshot.player.movement,
      speedMultiplier:snapshot.player.movement.speedMultiplier*ports.movementScale(controller.state,{
        ...actual,yaw:controller.heading,grounded:controller.state.grounded
      }),externalVelocity:ports.currentVelocity(controller.state,{time:snapshot.time,swell:1+(atmosphere?.state.rain??0)*.14+(atmosphere?.state.storm??0)*.23})
    })
  });
  controller.camera.camera.clearColor=forest.fogColor;
  controller.camera.camera.toneMapping=TONEMAP_ACES;
  const eyeAnchor=sharedRig?arms.visual.findByName('PilgrimEyeSocket'):null;
  if(sharedRig&&!eyeAnchor)throw Error('Missing original shared eye socket');
  const viewmodel=attachFirstPersonViewmodel(runtime,controller.camera,arms,sharedRig?{framing:'fixed',offset:{x:0,y:-1.57,z:-.06},eyeAnchor,eyeOffset:{x:0,y:-.025,z:-.10},fov:54,cameraPitch:-14.6}:{});
  const sharedPose=sharedRig?attachSharedRigPose(runtime,character,arms):null;
  status.textContent='Preparando a luz da Selva…';
  const skyOptions={profile:selvaAtmosphereProfile(legacy.seed),
    background:app.root.findByName('Firmamento'),light:app.root.findByName('Luar entre copas'),
    camera:controller.camera,lowQuality};
  try{atmosphere=await attachAtmosphere(app,skyOptions);}
  catch(error){
    // Convolution is optional on limited drivers; the exact native sky is
    // useful even without the generated environment atlas.
    console.warn('Sofia: environment-light atlas unavailable; using native sky without convolution.');
    try{atmosphere=await attachAtmosphere(app,{...skyOptions,environmentLighting:false});}
    catch(fallbackError){console.warn('Sofia: retained original night material because the local cubemap could not initialize.');}
  }
  if(atmosphere){controller.camera.camera.farClip=310;runtime.defer(atmosphere.dispose);}
  const sceneryTorches=forest.sceneryTorches??[];
  const vfx=createSelvaVfx(app,{worldPalm:character.visual.findByName('hand_l'),
    viewPalm:arms.visual.findByName('hand_l'),viewLayerId:viewmodel.layer.id,worldCamera:controller.camera,
    viewCamera:viewmodel.camera,lowQuality,sceneryTorches});
  runtime.defer(vfx.dispose);

  let audio;
  // An unavailable audio device must not prevent playing or restoring a
  // checkpoint. Playback begins only from a real user interface gesture.
  try{
    audio=createSelvaAudio({app,camera:controller.camera,onSubtitle:({who,line,duration})=>{
      subtitle={who,line};subtitleUntil=performance.now()+duration*1000;
    }});
    runtime.defer(audio.dispose);
  }catch(error){console.warn('Sofia: native audio unavailable.');}
  function startAudio(){
    try{Promise.resolve(audio?.start()).catch(()=>{});}catch{}
  }


  const setEnabled=value=>{
    controller.setInputEnabled(value);input?.setEnabled(value);
    if(value)canvas.focus({preventScroll:true});
  };
  const playing=()=>snapshot.mode==='play'&&!ui?.isModal()&&!scene.active;
  const refresh=()=>{
    snapshot=game.snapshot();
    for(const t of snapshot.torches)if(litState.get(t.id)!==t.lit){forest.setFarol(t.id,t.lit);litState.set(t.id,t.lit);}
    const taken=snapshot.star?.taken??false;if(taken!==starState){forest.setStarTaken(taken);starState=taken;}
    visuals.sync(snapshot);
  };
  const scene=createSceneSequence({
    onLine:record=>{ui.showScene(record);audio?.playRecording(record.id);},
    onEnd:({exit})=>{
      audio?.silence();subtitle=null;subtitleUntil=0;ui.endScene();
      if(!exit){game.pause(false);refresh();setEnabled(snapshot.mode==='play');}
      else{audio?.pause(true);setEnabled(false);}
    }
  });
  function startScene(kind){
    setEnabled(false);combat.reset();subtitle=null;subtitleUntil=0;
    if(kind==='intro'){game.pause(true);refresh();}
    audio?.pause(false);scene.start(SELVA_SCENES[kind],{outro:kind==='outro'});
  }
  const save=progress=>{
    const p=ui.profile();if(!validateSelvaCheckpoint(progress,legacy))return;
    if(!ui.save(p,progress)){notice='Não foi possível gravar o checkpoint local.';noticeUntil=performance.now()+5000;}
  };
  const drainEvents=()=>{
    for(const event of game.drainEvents()){
      if(event.type==='dialogue'){subtitle={who:event.speaker,line:event.message};subtitleUntil=performance.now()+6500;}
      else if(event.type==='damage'&&event.id==='player')hurtAt=performance.now();
      else if(event.type==='damage'||event.type==='parry')hitAt=performance.now();
      else if(event.type==='toast'){notice=event.message;noticeUntil=performance.now()+5000;}
      else if(event.type==='save'||event.type==='restart')save(event.progress);
      else if(event.type==='complete'){notice='Selva Escura concluída. Aqueronte ainda não está disponível nesta versão.';noticeUntil=performance.now()+6000;}
      visuals.event(event,snapshot.time);combat.event(event);audio?.event(event,snapshot);vfx.event(event,snapshot);
      if(event.type==='complete')startScene('outro');
    }
  };
  const resetNative=()=>{
    scene.cancel();ui?.endScene();subtitle=null;notice='';hurtAt=hitAt=-Infinity;visuals.reset();combat.reset();audio?.reset();vfx.reset();refresh();
    controller.resetPosition(snapshot.player.position,-snapshot.player.yaw);demo?.reset();
  };
  const onPause=value=>{
    game.pause(value);refresh();setEnabled(!value&&snapshot.mode==='play');
    if(value)combat.reset();
    audio?.pause(value);if(!value&&snapshot.mode==='play')startAudio();
  };
  let storage;try{storage=canvas.ownerDocument.defaultView.localStorage;}catch{}
  const audioKey='sofia.divina-comedia.audio.v1';
  if(audio)try{
    const raw=JSON.parse(storage?.getItem(audioKey)??'null');
    if(raw?.version===1&&raw.volumes)audio.setVolumes(raw.volumes);
  }catch{}
  const updateVolumes=next=>{
    if(!audio)return null;const volumes=audio.setVolumes(next);
    try{storage?.setItem(audioKey,JSON.stringify({version:1,volumes}));}catch{}
    return volumes;
  };
  // Legacy prototype HUD is retained only in alternate world mode.
  for(const selector of ['.chapter','.objective','.controls','#crosshair','#message']){
    canvas.ownerDocument.querySelector(selector)?.setAttribute('hidden','');
  }
  ui=createGameUI({root:canvas.parentElement,storage,map:forest,validateCheckpoint:(raw,profile)=>{
    const valid=validateSelvaCheckpoint(raw,legacy);
    return valid&&valid.origin===profile.origin&&valid.difficulty===profile.difficulty?valid:null;
  },callbacks:{
    onPause,onReset(profile){game=newGame(undefined,profile.name);resetNative();setEnabled(false);},
    onChoose(id){if(!game.chooseGift(id,{difficulty:ui.profile().difficulty}))return;refresh();drainEvents();startAudio();startScene('intro');},
    onContinue(profile,checkpoint){game=newGame(checkpoint,profile.name);resetNative();setEnabled(snapshot.mode==='play');if(snapshot.mode==='play')startAudio();},
    onAnswer(id){if(game.answer(id)){refresh();drainEvents();}},
    onDialogueEnd(){if(game.endDialogue()){audio?.silence();subtitle=null;subtitleUntil=0;refresh();drainEvents();setEnabled(snapshot.mode==='play');audio?.pause(false);}},
    onSkipScene(){scene.skip();},
    onRestart(){game.restart();resetNative();drainEvents();setEnabled(snapshot.mode==='play');if(snapshot.mode==='play')startAudio();},
    onTitle(){save(game.save());onPause(true);},
    onEquip(id){game.selectSlot(id);refresh();canvas.focus({preventScroll:true});},
    onImprove(id){game.improveGift(id);refresh();drainEvents();},onGetAudioVolumes:()=>audio?.getVolumes()??null,onSetAudioVolumes:updateVolumes,
  }});
  runtime.defer(ui.dispose);
  input=createLegacyInput(canvas,{
    isPlaying:playing,onPause(){if(playing()){onPause(true);ui.showPause();}},
    onPanel(kind){if(playing())ui.showPanel(kind);}
  });
  runtime.defer(input.dispose);
  const fixed=runtime.onFixed(dt=>{
    if(!playing())return;
    const state=controller.state;
    const actual=controller.input,actions=input.drain();
    game.step(dt,{position:{x:state.x,y:state.y,z:state.z},yaw:-controller.heading,pitch:controller.pitch,
      actualSpeed:state.actualSpeed,velocityX:state.vx,velocityZ:state.vz,run:actual.run,walk:actual.walk,aim:actual.aim,...actions});
    refresh();drainEvents();
    atmosphere?.update(dt,controller.camera);
    combat.update(snapshot,dt,state.actualSpeed);audio?.update(snapshot,dt,{actualSpeed:state.actualSpeed});
    if(snapshot.mode!=='play'){setEnabled(false);if(!scene.active&&snapshot.mode!=='talk')audio?.pause(true);combat.reset();}
  });
  runtime.defer(fixed);
  const update=runtime.onFrame(dt=>{
    if(scene.active){scene.update(dt);if(scene.active)audio?.update(snapshot,dt,{actualSpeed:0});}
    const state=controller.state;
    forest.update(controller.camera,{...(atmosphere?.state??{rain:0}),time:snapshot.time});
    viewmodel.update({view:controller.view,actualSpeed:state.actualSpeed,yaw:controller.heading,dt,poseOffset:combat.poseOffset});
    vfx.update(dt,snapshot,{view:controller.view});
    // Keep the world weapon in its original body shadow, while only showing
    // its viewmodel within the native overlay when the sword is equipped.
    const sword=snapshot.player.activeSlot==='sword';
    if(viewSword.enabled!==sword)viewSword.enabled=sword;
    // World sword mesh already belongs to the body visibility list: preserve
    // it without toggling entity enabled (which would re-add hidden meshes).
    // It is sheathed visually by scaling down in non-sword slots.
    const bladeScale=sword?(sharedRig?1:.88):0;worldSword.setLocalScale(bladeScale,bladeScale,bladeScale);
    const now=performance.now();
    ui.update(snapshot,{firstPerson:controller.view==='first',locked:controller.locked,
      subtitle:now<subtitleUntil?subtitle:null,notice:now<noticeUntil?notice:'',aiming:controller.input.aim,
      marker:missionMarker(controller.camera,snapshot.mission,canvas.clientWidth,canvas.clientHeight),
      hurt:Math.min(.92,Math.max(0,1-(now-hurtAt)/420)*.68+(snapshot.player.hp<27?.32:0)),hit:now-hitAt<160});
    canvas.dataset.view=controller.view;
    frameCount++;
    if(diagnostics){
      const m=metrics.sample(app);
      if(statsLabel&&now-lastStats>500){
        lastStats=now;
        const f=(v,d=0)=>v==null?'—':v.toFixed(d);
        statsLabel.textContent=runtime.backend.toUpperCase()+'  '+f(m.fps)+' FPS / '+f(m.frameMs,1)+' ms\n'+
          'p95 '+f(m.p95FrameMs,1)+' ms ('+m.samples+' frames)  |  CPU update '+f(m.cpuUpdateMs,1)+' ms\n'+
          f(m.drawCalls)+' draw calls  |  '+f(m.primitives)+' primitivas'+(physics?'\n'+physics.diagnostics().backend+' · x '+state.x.toFixed(2)+' · z '+state.z.toFixed(2)+' · y '+state.y.toFixed(2)+(state.grounded?' · solo':' · ar'):'');
      }
      if(sharedPose){canvas.dataset.sharedAnimation=sharedPose.animationState;canvas.dataset.sharedPhase=String(sharedPose.normalizedTime);canvas.dataset.sharedJoints=String(sharedPose.jointCount);}
      if(physics){const d=physics.diagnostics();canvas.dataset.physicsTicks=String(d.ticks);canvas.dataset.physicsColliders=String(d.colliders);if(demo){const p=demo.position();canvas.dataset.demoX=String(p.x);canvas.dataset.demoY=String(p.y);canvas.dataset.demoZ=String(p.z);}}
      Object.assign(canvas.dataset,{x:state.x.toFixed(3),y:state.y.toFixed(3),z:state.z.toFixed(3),motion:character.animationState,
        animationTime:String(character.animationTime),orbit:controller.heading.toFixed(3),pitch:controller.pitch.toFixed(3),
        locked:String(controller.locked),bodyHidden:String(controller.bodyHidden),cameraY:controller.camera.getPosition().y.toFixed(3),
        speed:state.actualSpeed.toFixed(3),armsVisible:String(viewmodel.visible),armModel:sharedRig?'shared':legacyArms?'original':'guard',frames:String(frameCount),mode:snapshot.mode,
        farois:String(snapshot.torches.filter(t=>t.lit).length),enemies:String(snapshot.enemies.length),activeSlot:snapshot.player.activeSlot,
        hp:String(snapshot.player.hp),mana:String(snapshot.player.mana),energy:String(snapshot.player.energy),nativeFPS:String(m.fps??''),frameMs:String(m.frameMs??''),drawCalls:String(m.drawCalls??''),primitives:String(m.primitives??''),trackedVideoMemoryBytes:String(m.trackedVideoMemoryBytes??''),cpuUpdateMs:String(m.cpuUpdateMs??''),cpuRenderMs:String(m.cpuRenderMs??''),backend:runtime.backend,gameTime:String(snapshot.time),atmosphere:String(Boolean(atmosphere)),rain:String(atmosphere?.state.rain??0)});
    }
  });
  runtime.defer(update);
  setEnabled(false);refresh();ui.showTitle();
  canvas.dataset.world='legacy-selva';canvas.dataset.rig=sharedRig?'shared':'legacy';canvas.dataset.physics=physics?'rapier':'kinematic';canvas.dataset.ready='true';
  status.textContent='SOFIA 0.1 · '+runtime.backend.toUpperCase()+(physics?' · RAPIER PILOTO':'')+(demo?' · ESFERA DE TESTE':'');
}
