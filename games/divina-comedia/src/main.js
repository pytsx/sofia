import './style.css';
import { createRuntime,loadAnimatedCharacter,attachCharacterCamera,attachFirstPersonViewmodel } from '@sofia/engine';
import {KEY_E,TONEMAP_ACES,Color} from '@sofia/engine/playcanvas';

const canvas=document.querySelector('#scene');
const status=document.querySelector('#status');
const distanceLabel=document.querySelector('#distance');
const objectiveTitle=document.querySelector('#objective-title');
const interactLabel=document.querySelector('#interact');
const message=document.querySelector('#message');
const viewLabel=document.querySelector('#view-label');
const crosshair=document.querySelector('#crosshair');
const lookLabel=document.querySelector('#look-label');
let runtime;
try{
  // Explicit WebGL2 query is useful on diagnostic setups. Auto is default.
  const params=new URLSearchParams(location.search);
  const backend=params.get('backend')==='webgl2'?'webgl2':'auto';
  const lowQuality=params.get('quality')==='low';
  runtime=await createRuntime(canvas,{backend,maxPixelRatio:lowQuality?1:1.5});
  const app=runtime.app;
  const prototype=params.get('world')==='layered';
  const requestedRig=params.get('rig')??'legacy';
  if(!['shared','legacy'].includes(requestedRig))throw RangeError('Rig não publicado. Use rig=shared ou rig=legacy.');
  const sharedRig=!prototype&&requestedRig==='shared'&&params.get('arms')!=='guard';
  const physicsMode=params.get('physics')??'kinematic';
  const physicsDemo=params.get('physics-demo')==='1';
  if(params.has('physics-demo')&&(!physicsDemo||physicsMode!=='rapier'||prototype))throw RangeError('Física não publicada para esta opção. Use physics=rapier&physics-demo=1 na Selva.');
  if(!['kinematic','rapier'].includes(physicsMode)||(prototype&&physicsMode==='rapier'))throw RangeError('Física não publicada para este mapa. Use physics=kinematic ou physics=rapier na Selva.');
  let forest;
  if(prototype)forest=(await import('./forest.js')).buildForest(app);
  else{
    const module=await import('./legacy-selva.js'),requested=params.get('seed')??'234890';
    if(!['234890','234891'].includes(requested))throw RangeError('Seed não publicada. Use 234890 ou 234891.');
    const seed=Number(requested);await module.prepareLegacySelvaSeed(seed);
    forest=module.buildLegacySelva(app,{lowQuality,seed});
  }
  if(prototype&&lowQuality)app.root.findByName('Luar entre copas').light.shadowResolution=1024;
  if(forest.destroy)runtime.defer(forest.destroy);
  const textures=await forest.ready;
  if(Array.isArray(textures)&&textures.some(loaded=>!loaded))throw Error('Forest texture load failed');
  status.textContent='Preparando o viajante…';
  const characterFile=name=>new URL(import.meta.env.BASE_URL+'assets/characters/'+name,location.href).href;
  const character=await loadAnimatedCharacter(app,characterFile(sharedRig?'legacy-player-body.glb':'humanoid.glb'),{
    name:'Viajante',scale:1,forwardOffset:180,
    clips:{idle:'Idle',creep:'Walk',walk:'Run',run:'Run'},
    // The original Quaternius Walk travels 1.04 m/s; Run_jog_forwards
    // travels 6.02 m/s. Match the authored cadence to real displacement.
    speedByState:sharedRig?{creep:1.45/1.1,walk:2.53/.78,run:2.53/.78}:{creep:1.04,walk:6.02,run:6.02}
  });
  runtime.defer(character.dispose);
  const diagnostics=import.meta.env.DEV || params.has('diagnostics');
  if(!prototype){
    const {startSelvaRuntime}=await import('./selva-runtime.js');
    await startSelvaRuntime({runtime,canvas,forest,character,characterFile,status,diagnostics,lowQuality,physicsMode,physicsDemo,sharedRig,legacyArms:params.get('arms')!=='guard'});
    runtime.start();
  }else{
  const {initialJourney,journeyView,inspectLandmark}=await import('./progression.js');
  const {spawn,bounds,heightAt}=forest;
  const canOccupy=(x,z)=>x>=bounds.minX+.3&&x<=bounds.maxX-.3&&z>=bounds.minZ+.3&&z<=bounds.maxZ-.3&&
    !(forest.colliders??[]).some(o=>(x-o.x)**2+(z-o.z)**2<(o.radius+.28)**2);
  const controller=attachCharacterCamera(runtime,canvas,character,{spawn,heightAt,canOccupy,allowJump:!prototype});
  controller.camera.camera.clearColor=forest.fogColor??new Color(.105,.155,.17);
  controller.camera.camera.toneMapping=TONEMAP_ACES;
  const firstPersonArms=await loadAnimatedCharacter(app,characterFile('first-person-arms.glb'),{
    name:'Viajante — braços nativos',scale:1,forwardOffset:180,
    clips:{idle:'Guard',walk:'Guard',run:'Guard'}
  });
  const viewmodel=attachFirstPersonViewmodel(runtime,controller.camera,firstPersonArms);

  let journey=initialJourney(),frameCount=0,lastView='',messageUntil=0;
  const landmarks=forest.landmarks;
  if(!landmarks?.entrance||!landmarks?.lower)throw Error('Continuous world landmarks required');
  const update=runtime.onFrame(dt=>{
    const state=controller.state;
    viewmodel.update({view:controller.view,actualSpeed:state.actualSpeed,yaw:controller.heading,dt});
    forest.update?.(controller.camera);
    let view=journeyView(journey,landmarks,state);
    if(view.nearby&&app.keyboard.wasPressed(KEY_E)){
      const result=inspectLandmark(journey,landmarks,state);
      journey=result.journey;view=journeyView(journey,landmarks,state);
      if(result.message){message.textContent=result.message;message.hidden=false;messageUntil=performance.now()+7000;}
    }
    if(!message.hidden&&performance.now()>messageUntil)message.hidden=true;
    objectiveTitle.textContent=view.title;
    distanceLabel.textContent=view.completed?'Explore ou retorne à floresta.':Math.ceil(view.distance)+' m até o próximo vestígio';
    interactLabel.hidden=!view.nearby;
    const currentView=controller.view+(controller.locked?':locked':'');
    if(currentView!==lastView){
      lastView=currentView;
      const first=controller.view==='first';
      viewLabel.textContent=first?'Primeira pessoa':'Terceira pessoa';
      crosshair.hidden=!first;
      lookLabel.textContent=first?(controller.locked?'Mouse · Olhar / Esc solta':'Clique · Olhar / setas ou arraste'):'Arraste · Orbitar / scroll zoom';
      canvas.dataset.view=controller.view;
    }
    frameCount++;
    // Inspection is opt-in for regression tests; does not expose mutation.
    if(diagnostics){
      canvas.dataset.x=state.x.toFixed(3);canvas.dataset.y=state.y.toFixed(3);canvas.dataset.z=state.z.toFixed(3);
      canvas.dataset.motion=character.animationState;
      canvas.dataset.animationTime=String(character.animationTime);
      canvas.dataset.orbit=controller.heading.toFixed(3);canvas.dataset.pitch=controller.pitch.toFixed(3);
      canvas.dataset.locked=String(controller.locked);canvas.dataset.bodyHidden=String(controller.bodyHidden);
      canvas.dataset.cameraY=controller.camera.getPosition().y.toFixed(3);
      canvas.dataset.speed=state.actualSpeed.toFixed(3);canvas.dataset.armsVisible=String(viewmodel.visible);
      canvas.dataset.frames=String(frameCount);
    }
  });
  runtime.defer(update);
  status.textContent='SOFIA 0.1 · '+runtime.backend.toUpperCase();
  canvas.dataset.world='layered';
  canvas.dataset.ready='true';
  runtime.start();
  canvas.focus({preventScroll:true});
  }
}catch(error){
  try{runtime?.dispose();}catch(cleanupError){console.error(cleanupError);}
  status.textContent='Não foi possível iniciar Sofia.';
  const failure=document.querySelector('#failure');
  failure.textContent=error instanceof RangeError&&(error.message.startsWith('Seed não publicada')||error.message.startsWith('Física não publicada')||error.message.startsWith('Física Rapier')||error.message.startsWith('Rig não publicado'))?error.message:'A cena requer suporte a WebGL 2 ou WebGPU e os assets locais. Tente um navegador atualizado.';
  failure.hidden=false;console.error(error);
}
