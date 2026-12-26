// Native cue routing; only recordings authored for the source game are reused.
// Missing recordings remain subtitles, never unrelated recorded speech.
import {createAudioMixer} from '@sofia/engine';
const fx=(offset,duration,volume)=>Object.freeze({asset:'efeitos',bus:'effect',offset,duration,volume});
const track=(asset,volume)=>Object.freeze({asset,bus:'music',offset:0,volume,loop:true});
const voice=(offset,duration,line)=>Object.freeze({asset:'virgilio',bus:'voice',offset,duration,volume:1,line});
export const SELVA_AUDIO_CUES=Object.freeze({
  main:track('tema',.67),combat:track('eco',.34),
  slash:fx(.61,.82,.56),clash:fx(1.96,.64,.5),dash:fx(3.91,.5,.4),
  hit:fx(4.46,.34,.52),cast:fx(4.81,.83,.52),ice:fx(5.67,1.43,.5),
  roar:fx(8,2.17,.36),hurt:fx(10.26,.56,.8),gate:fx(11.9,1.9,.54),
  step:fx(13.95,.36,.48),burst:fx(18.5,2.92,.56),bell:fx(22.01,1.93,.58),
  v0:voice(.95,5.05,'Não suba a colina. Há três feras entre você e o sol.'),
  v1:voice(6,6,'Beatriz me pediu que viesse. Para sair da selva, teremos de descer.'),
  v11:voice(63,3,'Cuidado! À sua esquerda!'),
  v12:voice(66,3,'Agora! Ele baixou a guarda.'),
  v13:voice(69,4,'Chegue perto. Deixe que eu cuide desse ferimento.'),
  v14:voice(73,4,'Fique atrás de mim. Eu seguro os outros.'),
  v15:voice(77,4,'O caminho está livre. Vamos.'),
  v16:voice(81,4,'Você ainda respira. É assim que sei quem é.')
});
const recordings=new Map(Object.entries(SELVA_AUDIO_CUES).filter(([,c])=>c.bus==='voice').map(([id,c])=>[c.line,id]));
export const selectSelvaVoice=(speaker,line)=>speaker==='Virgílio'?recordings.get(line)??null:null;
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
  const assets=Object.fromEntries(['tema','eco','efeitos','virgilio'].map(id=>[id,new URL(prefix+'assets/audio/'+id+'.mp3',base).href]));
  const mixer=createAudioMixer({app,camera,assets,cues:SELVA_AUDIO_CUES,maxEffects:8});
  let stride=0,track=null,introPending=false,introFirst=false;
  function start(){if(track===null){track='main';mixer.setMusic(track);}return mixer.start();}
  function reset(){mixer.reset();stride=0;track=null;introPending=introFirst=false;}
  function intro(){
    introPending=true;introFirst=false;
    mixer.say('v0');
    onSubtitle({who:'Virgílio',line:SELVA_AUDIO_CUES.v0.line,duration:SELVA_AUDIO_CUES.v0.duration});
  }
  function event(e,snapshot){
    if(e.type==='dialogue'){
      const id=selectSelvaVoice(e.speaker,e.message);
      if(id){introPending=introFirst=false;mixer.say(id);}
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
    // Only advance explicitly requested recorded intro once v0 actually starts
    // and ends. No audio implies no queued stale second voice.
    if(introPending){
      const status=mixer.diagnostics();
      if(status.voice==='v0')introFirst=true;
      if(introFirst&&status.voice===null&&!status.paused){
        introPending=false;mixer.say('v1');
        onSubtitle({who:'Virgílio',line:SELVA_AUDIO_CUES.v1.line,duration:SELVA_AUDIO_CUES.v1.duration});
      }
    }
  }
  return {start,pause:mixer.pause,reset,intro,event,update,setVolumes:mixer.setVolumes,getVolumes:mixer.getVolumes,diagnostics:mixer.diagnostics,dispose:mixer.dispose};
}
