import './ui/game-ui.css';
import {loadAnimatedCharacter,attachCharacterCamera,attachFirstPersonViewmodel} from '@sofia/engine';
import {TONEMAP_ACES} from '@sofia/engine/playcanvas';
import {createLegacyInput} from './legacy-input.js';
import {createLegacyWorldPorts} from './legacy-world-ports.js';
import {createSelvaGame,validateSelvaCheckpoint} from './selva-game.js';
import {createGameUI} from './ui/game-ui.js';
import {createLegacyVisuals} from './legacy-visuals.js';

/** Native host composition. Simulation owns rules, player controller owns
 * actual movement and terrain contact, UI consumes only observed state. */
export async function startSelvaRuntime({runtime,canvas,forest,character,characterFile,status,diagnostics}){
  const app=runtime.app,ports=createLegacyWorldPorts(forest),legacy=forest.legacy;
  const newGame=initial=>createSelvaGame({legacy,...ports,initial});
  let game=newGame(),snapshot=game.snapshot(),ui,input,frameCount=0;
  let subtitle=null,subtitleUntil=0,notice='',noticeUntil=0;
  const litState=new Map();let starState;
  status.textContent='Preparando as sombras da Selva…';
  const arms=await loadAnimatedCharacter(app,characterFile('first-person-arms.glb'),{
    name:'Viajante — braços nativos',scale:1,forwardOffset:180,clips:{idle:'Guard',walk:'Guard',run:'Guard'}
  });
  const visuals=await createLegacyVisuals(app,file=>characterFile('legacy/'+file),character.asset);
  runtime.defer(visuals.dispose);
  const worldSword=visuals.attachSword(character),viewSword=visuals.attachSword(arms);
  // Attach before camera hides world meshes and assigns the viewmodel layer.
  const controller=attachCharacterCamera(runtime,canvas,character,{
    spawn:forest.spawn,heightAt:ports.heightAt,canOccupy:ports.canOccupy,eyeHeight:1.67,
    allowJump:true,lockInThird:true,scrollZoom:false,movementPolicy:()=>snapshot.player.movement
  });
  controller.camera.camera.clearColor=forest.fogColor;
  controller.camera.camera.toneMapping=TONEMAP_ACES;
  const viewmodel=attachFirstPersonViewmodel(runtime,controller.camera,arms);
  const setEnabled=value=>{
    controller.setInputEnabled(value);input?.setEnabled(value);
    if(value)canvas.focus({preventScroll:true});
  };
  const playing=()=>snapshot.mode==='play'&&!ui?.isModal();
  const refresh=()=>{
    snapshot=game.snapshot();
    for(const t of snapshot.torches)if(litState.get(t.id)!==t.lit){forest.setFarol(t.id,t.lit);litState.set(t.id,t.lit);}
    const taken=snapshot.star?.taken??false;if(taken!==starState){forest.setStarTaken(taken);starState=taken;}
    visuals.sync(snapshot);
  };
  const save=progress=>{
    const p=ui.profile();if(!validateSelvaCheckpoint(progress,legacy))return;
    if(!ui.save(p,progress)){notice='Não foi possível gravar o checkpoint local.';noticeUntil=performance.now()+5000;}
  };
  const drainEvents=()=>{
    for(const event of game.drainEvents()){
      if(event.type==='dialogue'){subtitle={who:event.speaker,line:event.message};subtitleUntil=performance.now()+6500;}
      else if(event.type==='toast'){notice=event.message;noticeUntil=performance.now()+5000;}
      else if(event.type==='save'||event.type==='restart')save(event.progress);
      else if(event.type==='complete'){notice='Selva Escura concluída. Aqueronte ainda não está disponível nesta versão.';noticeUntil=performance.now()+6000;}
      visuals.event(event,snapshot.time);
    }
  };
  const resetNative=()=>{
    subtitle=null;notice='';visuals.reset();refresh();
    controller.resetPosition(snapshot.player.position,-snapshot.player.yaw);
  };
  const onPause=value=>{
    game.pause(value);refresh();setEnabled(!value&&snapshot.mode==='play');
  };
  let storage;try{storage=canvas.ownerDocument.defaultView.localStorage;}catch{}
  // Legacy prototype HUD is retained only in alternate world mode.
  for(const selector of ['.chapter','.objective','.controls','#crosshair','#message']){
    canvas.ownerDocument.querySelector(selector)?.setAttribute('hidden','');
  }
  ui=createGameUI({root:canvas.parentElement,storage,validateCheckpoint:(raw,profile)=>{
    const valid=validateSelvaCheckpoint(raw,legacy);
    return valid&&valid.origin===profile.origin&&valid.difficulty===profile.difficulty?valid:null;
  },callbacks:{
    onPause,onReset(){game=newGame();resetNative();setEnabled(false);},
    onChoose(id){game.chooseGift(id,{difficulty:ui.profile().difficulty});refresh();drainEvents();setEnabled(snapshot.mode==='play');},
    onContinue(_profile,checkpoint){game=newGame(checkpoint);resetNative();setEnabled(snapshot.mode==='play');},
    onRestart(){game.restart();resetNative();drainEvents();setEnabled(snapshot.mode==='play');},
    onTitle(){save(game.save());onPause(true);},
    onEquip(id){game.selectSlot(id);refresh();canvas.focus({preventScroll:true});},
    onImprove(id){game.improveGift(id);refresh();drainEvents();},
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
      actualSpeed:state.actualSpeed,run:actual.run,walk:actual.walk,aim:actual.aim,...actions});
    refresh();drainEvents();
    if(snapshot.mode!=='play')setEnabled(false);
  });
  runtime.defer(fixed);
  const update=runtime.onFrame(dt=>{
    const state=controller.state;
    forest.update(controller.camera);
    viewmodel.update({view:controller.view,actualSpeed:state.actualSpeed,yaw:controller.heading,dt});
    // Keep the world weapon in its original body shadow, while only showing
    // its viewmodel within the native overlay when the sword is equipped.
    const sword=snapshot.player.activeSlot==='sword';
    if(viewSword.enabled!==sword)viewSword.enabled=sword;
    // World sword mesh already belongs to the body visibility list: preserve
    // it without toggling entity enabled (which would re-add hidden meshes).
    // It is sheathed visually by scaling down in non-sword slots.
    worldSword.setLocalScale(sword?.88:0,sword?.88:0,sword?.88:0);
    const now=performance.now();
    ui.update(snapshot,{firstPerson:controller.view==='first',locked:controller.locked,
      subtitle:now<subtitleUntil?subtitle:null,notice:now<noticeUntil?notice:''});
    canvas.dataset.view=controller.view;
    frameCount++;
    if(diagnostics){
      Object.assign(canvas.dataset,{x:state.x.toFixed(3),y:state.y.toFixed(3),z:state.z.toFixed(3),motion:character.animationState,
        animationTime:String(character.animationTime),orbit:controller.heading.toFixed(3),pitch:controller.pitch.toFixed(3),
        locked:String(controller.locked),bodyHidden:String(controller.bodyHidden),cameraY:controller.camera.getPosition().y.toFixed(3),
        speed:state.actualSpeed.toFixed(3),armsVisible:String(viewmodel.visible),frames:String(frameCount),mode:snapshot.mode,
        farois:String(snapshot.torches.filter(t=>t.lit).length),enemies:String(snapshot.enemies.length),activeSlot:snapshot.player.activeSlot,
        hp:String(snapshot.player.hp),mana:String(snapshot.player.mana),energy:String(snapshot.player.energy)});
    }
  });
  runtime.defer(update);
  setEnabled(false);refresh();ui.showTitle();
  canvas.dataset.world='legacy-selva';canvas.dataset.ready='true';
  status.textContent='SOFIA 0.1 · '+runtime.backend.toUpperCase();
}
