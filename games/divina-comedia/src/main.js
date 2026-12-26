import './style.css';
import { createRuntime,loadAnimatedCharacter,attachCharacterCamera } from '@sofia/engine';
import {KEY_E,TONEMAP_ACES,Color} from '@sofia/engine/playcanvas';
import { buildForest } from './forest.js';
import { initialJourney,journeyView,inspectLandmark } from './progression.js';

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
  const forest=buildForest(app);
  if(lowQuality)app.root.findByName('Luar entre copas').light.shadowResolution=1024;
  if(forest.destroy)runtime.defer(forest.destroy);
  const textures=await forest.ready;
  if(Array.isArray(textures)&&textures.some(loaded=>!loaded))throw Error('Forest texture load failed');
  status.textContent='Preparando o viajante…';
  const character=await loadAnimatedCharacter(app,new URL(import.meta.env.BASE_URL+'assets/characters/knight.glb',location.href).href,{
    name:'Viajante',scale:.75,forwardOffset:180,
    clips:{idle:'Idle',walk:'Walking_A',run:'Running_A'},
    hide:['1H_Sword_Offhand','Badge_Shield','Rectangle_Shield','Round_Shield','Spike_Shield','1H_Sword','2H_Sword']
  });
  runtime.defer(character.dispose);
  const {spawn,bounds,heightAt}=forest;
  const canOccupy=(x,z)=>x>=bounds.minX+.3&&x<=bounds.maxX-.3&&z>=bounds.minZ+.3&&z<=bounds.maxZ-.3&&
    !(forest.colliders??[]).some(o=>(x-o.x)**2+(z-o.z)**2<(o.radius+.28)**2);
  const controller=attachCharacterCamera(runtime,canvas,character,{spawn,heightAt,canOccupy});
  controller.camera.camera.clearColor=new Color(.105,.155,.17);
  controller.camera.camera.toneMapping=TONEMAP_ACES;
  let journey=initialJourney(),frameCount=0,lastView='',messageUntil=0;
  const diagnostics=import.meta.env.DEV || params.has('diagnostics');
  const landmarks=forest.landmarks;
  if(!landmarks?.entrance||!landmarks?.lower)throw Error('Continuous world landmarks required');
  const update=runtime.onFrame(()=>{
    const state=controller.state;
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
      canvas.dataset.frames=String(frameCount);
    }
  });
  runtime.defer(update);
  status.textContent='SOFIA 0.1 · '+runtime.backend.toUpperCase();
  canvas.dataset.ready='true';
  runtime.start();
  canvas.focus({preventScroll:true});
}catch(error){
  try{runtime?.dispose();}catch(cleanupError){console.error(cleanupError);}
  status.textContent='Não foi possível iniciar Sofia.';
  const failure=document.querySelector('#failure');
  failure.textContent='A cena requer suporte a WebGL 2 ou WebGPU e os assets locais. Tente um navegador atualizado.';
  failure.hidden=false;console.error(error);
}
