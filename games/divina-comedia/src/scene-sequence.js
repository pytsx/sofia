/** Bounded, deterministic playback clock. Captions advance even when audio
 * is unavailable, muted or delayed; skipping is always explicit. */
export function createSceneSequence({onLine=()=>{},onEnd=()=>{}}={}){
  let records=[],index=0,elapsed=0,active=false,exit=false;
  function emit(){onLine({...records[index],exit});}
  function start(lines,{outro=false}={}){
    if(!Array.isArray(lines)||!lines.length||lines.length>10||lines.some(l=>!l||typeof l.id!=='string'||typeof l.who!=='string'||typeof l.line!=='string'||!Number.isFinite(l.duration)||l.duration<=0||l.duration>60))throw TypeError('Invalid scene');
    records=lines.map(l=>({...l}));index=0;elapsed=0;exit=outro;active=true;emit();
  }
  function finish(){if(!active)return false;active=false;records=[];elapsed=0;onEnd({exit});return true;}
  function update(dt){
    if(!active||!Number.isFinite(dt)||dt<=0)return;
    elapsed+=Math.min(dt,.25);
    while(active&&elapsed>=records[index].duration){
      elapsed-=records[index].duration;
      if(++index===records.length){finish();break;}emit();
    }
  }
  function cancel(){active=false;records=[];elapsed=0;}
  return {start,update,skip:finish,cancel,get active(){return active;}};
}
