// Native cue routing; only recordings authored for the source game are reused.
// Missing recordings remain subtitles, never unrelated recorded speech.
import {createAudioMixer} from '@sofia/engine';
import {SELVA_RECORDINGS,SELVA_SCENES} from './selva-narrative.js';
const fx=(offset,duration,volume)=>Object.freeze({asset:'efeitos',bus:'effect',offset,duration,volume});
const track=(asset,volume)=>Object.freeze({asset,bus:'music',offset:0,volume,loop:true});
const voice=({asset,offset,duration,line,who})=>Object.freeze({asset,bus:'voice',offset,duration,volume:1,line,who});
const recordingCues=Object.fromEntries(Object.entries(SELVA_RECORDINGS).map(([id,c])=>[id,voice(c)]));
export const SELVA_AUDIO_CUES=Object.freeze({
  main:track('tema',.67),combat:track('eco',.34),
  slash:fx(.61,.82,.56),clash:fx(1.96,.64,.5),dash:fx(3.91,.5,.4),
  hit:fx(4.46,.34,.52),cast:fx(4.81,.83,.52),ice:fx(5.67,1.43,.5),
  roar:fx(8,2.17,.36),hurt:fx(10.26,.56,.8),gate:fx(11.9,1.9,.54),
  step:fx(13.95,.36,.48),burst:fx(18.5,2.92,.56),bell:fx(22.01,1.93,.58),
  ...recordingCues
});
const recordings=new Map(Object.entries(SELVA_RECORDINGS).map(([id,c])=>[c.who+'\0'+c.line,id]));
export const selectSelvaVoice=(speaker,line)=>recordings.get(speaker+'\0'+line)??null;
export function selvaCueForEvent(event){
  switch(event?.type){
    case 'attack': return event.id==='player'?'slash':event.action==='charge'?'roar':null;
    case 'block': return 'clash';
    case 'dash': return 'dash';
    case 'damage': return event.id==='player'?'hurt':'hit';
    case 'cast': return event.id==='ice'?'ice':'cast';
    case 'nova': return event.id==='ice'?null:'burst';
    case 'phase': return 'roar';
    case 'farol': case 'star': return 'bell';
    case 'complete': return 'gate';
    default:return null;
  }
}
export function createSelvaAudio({app,camera,base=globalThis.document?.baseURI,onSubtitle=()=>{}}){
  const prefix=import.meta.env?.BASE_URL??'./';
  const assets=Object.fromEntries(['tema','eco','efeitos','virgilio','beatriz'].map(id=>[id,new URL(prefix+'assets/audio/'+id+'.mp3',base).href]));
  const mixer=createAudioMixer({app,camera,assets,cues:SELVA_AUDIO_CUES,maxEffects:8});
  let stride=0,track=null,introPending=false,introElapsed=0,paused=false;
  function start(){paused=false;if(track===null){track='main';mixer.setMusic(track);}return mixer.start();}
  function reset(){mixer.reset();stride=0;track=null;introPending=false;introElapsed=0;}
  function pause(value=true){paused=!!value;mixer.pause(paused);}
  function silence(){introPending=false;introElapsed=0;mixer.silence();}
  function playRecording(id){
    if(!Object.hasOwn(SELVA_RECORDINGS,id))return false;
    silence();const cue=SELVA_RECORDINGS[id];mixer.say(id);
    onSubtitle({who:cue.who,line:cue.line,duration:cue.duration});
    return true;
  }
  // Standalone compatibility entry point: captions are timed by authored
  // scene duration, not successful audio decoding (or whether sound is muted).
  function intro(){
    playRecording(SELVA_SCENES.intro[0].id);introPending=true;introElapsed=0;
  }
  function event(e,snapshot){
    if(e.type==='dialogue'){
      const id=selectSelvaVoice(e.speaker,e.message);
      silence();if(id)mixer.say(id);
      return;
    }
    // One native cue per semantic event, never a synthetic combat result.
    const cue=selvaCueForEvent(e);
    if(cue){
      const p=e.position??snapshot?.enemies?.find(x=>x.id===e.id)??null;
      mixer.effect(cue,e.id==='player'?null:p);
    }
  }
  function update(snapshot,dt,{actualSpeed=0}={}){
    if(!Number.isFinite(dt)||dt<0)return;
    const next=snapshot?.enemies?.some(e=>e.boss&&e.awake&&e.hp>0)?'combat':'main';
    if(next!==track){track=next;mixer.setMusic(track);}
    if(snapshot?.mode==='play'&&actualSpeed>.2){
      stride+=actualSpeed*Math.min(dt,.1);
      if(stride>=2.35){stride%=2.35;mixer.effect('step',snapshot.player?.position);}
    }else stride=0;
    mixer.update(dt);
    if(introPending&&!paused){
      introElapsed+=Math.min(dt,.1);
      if(introElapsed>=SELVA_SCENES.intro[0].duration)playRecording(SELVA_SCENES.intro[1].id);
    }
  }
  return {start,pause,reset,intro,playRecording,silence,event,update,setVolumes:mixer.setVolumes,getVolumes:mixer.getVolumes,diagnostics:mixer.diagnostics,dispose:mixer.dispose};
}
