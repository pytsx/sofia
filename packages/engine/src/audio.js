import {Asset,Entity} from 'playcanvas';

const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const gain=(n,fallback=1)=>Number.isFinite(n)?clamp(n):fallback;
/** Data-only audio atlas. SoundSlot receives original authored offsets/durations.
 * Runtime owns native decoding, listener, bounded spatial voices and lifecycle;
 * product code chooses when a specific cue is appropriate. */
export function validateAudioAtlas(assets,cues){
  if(!assets||!cues||typeof assets!=='object'||typeof cues!=='object'||Array.isArray(assets)||Array.isArray(cues)||Object.keys(assets).length>64||Object.keys(cues).length>256)throw TypeError('Invalid audio atlas');
  const valid={};
  for(const [id,c] of Object.entries(cues)){
    if(!c||typeof c!=='object'||!Object.hasOwn(assets,c.asset)||typeof assets[c.asset]!=='string'||!['music','voice','effect'].includes(c.bus)
      ||!Number.isFinite(c.offset)||c.offset<0||!Number.isFinite(c.volume)||c.volume<0||c.volume>1
      ||(c.duration!=null&&(!Number.isFinite(c.duration)||c.duration<=0))
      ||((c.loop||c.duration==null)&&c.bus!=='music'))throw TypeError('Invalid audio cue '+id);
    valid[id]=Object.freeze({...c});
  }
  return Object.freeze(valid);
}

export function createAudioMixer({app,camera,assets,cues,maxEffects=8}){
  const atlas=validateAudioAtlas(assets,cues);
  if(!Number.isInteger(maxEffects)||maxEffects<1||maxEffects>16)throw RangeError('Invalid effect voice limit');
  const manager=app.soundManager;
  if(!manager||!camera)throw TypeError('Native sound manager and camera required');
  let disposed=false,started=false,paused=false,loading=null,desiredTrack=null,desiredVoice=null;
  let volumes={master:1,music:1,voices:1,effects:1},voice=null;
  const loaded=new Map(),owned=new Set(),tracks=new Map(),fx=[];
  const root=new Entity('Audio mixer');app.root.addChild(root);
  const attachListener=!camera.audiolistener;
  if(attachListener)camera.addComponent('audiolistener');
  function emitter(name,positional=false){
    const entity=new Entity(name);root.addChild(entity);
    entity.addComponent('sound',{positional,refDistance:5,maxDistance:32,rollOffFactor:1,distanceModel:'inverse'});
    return entity;
  }
  const musicEmitter=emitter('Music'),voiceEmitter=emitter('Voice');
  for(let i=0;i<maxEffects;i++)fx.push({entity:emitter('Effect '+i,true),slot:null,age:0});
  let age=0;
  const available=()=>started&&!paused&&!disposed;
  const volumeFor=c=>volumes.master*volumes[c.bus==='voice'?'voices':c.bus==='effect'?'effects':'music']*c.volume;
  function getSlot(entity,id,overlap=false){
    const c=atlas[id],asset=loaded.get(c.asset);
    if(!asset?.resource||disposed)return null;
    // Audio decoders can differ slightly in trailing encoder padding. Reject
    // invalid offsets instead of wrapping to unrelated content.
    const total=asset.resource.duration;
    if(Number.isFinite(total)&&(c.offset>=total||c.duration!=null&&c.offset+c.duration>total+.1))return null;
    const slot=entity.sound.addSlot(id,{asset:asset.id,startTime:c.offset,
      duration:c.duration,loop:!!c.loop,volume:volumeFor(c),autoPlay:false,overlap});
    return slot;
  }
  function stopVoice(){
    if(!voice)return;
    voiceEmitter.sound.removeSlot(voice.id);voice=null;
  }
  function playVoice(){
    if(!available()||!desiredVoice||!volumes.master||!volumes.voices)return;
    const id=desiredVoice, c=atlas[id];if(!loaded.has(c.asset))return;
    desiredVoice=null;stopVoice();const slot=getSlot(voiceEmitter,id);
    if(slot){voice={id,slot};slot.play();}
  }
  function chooseTrack(){
    if(!available()||!desiredTrack||!loaded.has(atlas[desiredTrack].asset))return;
    if(tracks.has(desiredTrack))return;
    const slot=getSlot(musicEmitter,desiredTrack);
    if(slot){slot.volume=0;slot.play();tracks.set(desiredTrack,{slot,fade:0});}
  }
  function beginLoad(){
    if(loading)return loading;
    loading=Promise.allSettled(Object.entries(assets).map(([id,url])=>new Promise(resolve=>{
      const asset=new Asset('Audio '+id,'audio',{url});owned.add(asset);app.assets.add(asset);
      const done=ok=>{
        asset.off('load',success);asset.off('error',error);
        if(ok&&!disposed){loaded.set(id,asset);chooseTrack();playVoice();}
        else if(disposed){try{asset.unload();app.assets?.remove(asset);}catch{}}
        resolve(ok);
      };
      const success=()=>done(true),error=()=>done(false);
      asset.once('load',success);asset.once('error',error);
      try{app.assets.load(asset);}catch{done(false);}
    }))).then(()=>!disposed&&loaded.size>0);
    return loading;
  }
  function start(){
    if(disposed)return Promise.resolve(false);
    // Called by a genuine UI input. Never autoplay or load audio before it.
    let context;
    try{context=manager.context;}catch{return Promise.resolve(false);}
    if(!context)return Promise.resolve(false);
    started=true;paused=false;
    try{manager.resume();context.resume?.().catch(()=>{});}catch{}
    for(const track of tracks.values())track.slot.resume();
    voice?.slot.resume();chooseTrack();playVoice();
    return beginLoad().catch(()=>false);
  }
  function pause(value=true){
    if(disposed)return;
    paused=!!value;
    if(paused){
      for(const t of tracks.values())t.slot.pause();
      voice?.slot.pause();for(const v of fx)v.slot?.stop();
    }else if(started){
      for(const t of tracks.values())t.slot.resume();
      voice?.slot.resume();chooseTrack();playVoice();
    }
  }
  function setMusic(id){
    if(!Object.hasOwn(atlas,id)||atlas[id].bus!=='music')return false;
    desiredTrack=id;chooseTrack();return true;
  }
  function say(id){
    if(!Object.hasOwn(atlas,id)||atlas[id].bus!=='voice'||disposed)return false;
    stopVoice();desiredVoice=volumes.master&&volumes.voices?id:null;playVoice();return true;
  }
  function effect(id,position=null,{scale=1,pitch=1}={}){
    if(!Object.hasOwn(atlas,id)||atlas[id].bus!=='effect'||!available()||!volumes.master||!volumes.effects)return false;
    if(!loaded.has(atlas[id].asset))return false;
    const v=fx.find(v=>!v.slot||v.slot.isStopped)??fx.reduce((a,b)=>a.age<b.age?a:b);
    if(v.slot)v.entity.sound.removeSlot(v.slot.name);
    v.entity.sound.positional=finite(position);
    if(finite(position))v.entity.setPosition(position.x,position.y,position.z);
    v.slot=getSlot(v.entity,id);v.age=++age;
    if(!v.slot)return false;
    v.scale=gain(scale);v.slot.volume=volumeFor(atlas[id])*v.scale;
    v.slot.pitch=Number.isFinite(pitch)?clamp(pitch,.5,2):1;
    v.slot.play();return true;
  }
  function update(dt){
    if(!available()||!Number.isFinite(dt)||dt<0)return;
    if(voice?.slot.isStopped){stopVoice();}
    chooseTrack();playVoice();
    const duck=voice?.slot.isPlaying? .58:1;
    for(const [id,t] of tracks){
      const wanted=id===desiredTrack?1:0;
      t.fade+=Math.sign(wanted-t.fade)*Math.min(Math.abs(wanted-t.fade),Math.min(dt,.1)*.89);
      t.slot.volume=volumeFor(atlas[id])*duck*t.fade;
      if(!wanted&&t.fade===0){musicEmitter.sound.removeSlot(id);tracks.delete(id);}
    }
  }
  function setVolumes(next={}){
    volumes=Object.fromEntries(Object.entries(volumes).map(([k,v])=>[k,gain(next[k],v)]));
    if(!volumes.master||!volumes.voices){stopVoice();desiredVoice=null;}
    if(!volumes.master||!volumes.effects)for(const v of fx)v.slot?.stop();
    if(voice)voice.slot.volume=volumeFor(atlas[voice.id]);
    for(const [id,t] of tracks)t.slot.volume=volumeFor(atlas[id])*t.fade;
    // Active short effects follow master/effect changes without an abrupt
    // restart; newly issued cues will also use the current values.
    for(const v of fx)if(v.slot)v.slot.volume=volumeFor(atlas[v.slot.name])*(v.scale??1);
    return {...volumes};
  }
  function silence(){stopVoice();desiredVoice=null;}
  function reset(){
    silence();
    for(const v of fx){if(v.slot)v.entity.sound.removeSlot(v.slot.name);v.slot=null;}
    for(const [id] of tracks)musicEmitter.sound.removeSlot(id);
    tracks.clear();desiredTrack=null;
  }
  function dispose(){
    if(disposed)return;disposed=true;reset();root.destroy();
    if(attachListener&&camera.audiolistener)camera.removeComponent('audiolistener');
    for(const asset of owned){try{asset.unload();app.assets?.remove(asset);}catch{}}
    loaded.clear();owned.clear();
  }
  return {start,pause,setMusic,say,silence,effect,update,setVolumes,getVolumes:()=>({...volumes}),reset,dispose,
    diagnostics:()=>({started,paused,loaded:[...loaded.keys()],tracks:[...tracks.keys()],effects:fx.filter(v=>v.slot&&!v.slot.isStopped).length,voice:voice?.id??null})};
}
