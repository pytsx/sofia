/** Divina Comédia input mapping from the approved Travessia controls.
 * Game actions are queued as one-shot edges for the fixed-step game, not
 * tied to browser frame rate. Camera/movement is owned by Sofia controller. */
export function createLegacyInput(canvas,{
  isPlaying=()=>true,onPause=()=>{},onPanel=()=>{}
}={}){
  const doc=canvas.ownerDocument,win=doc.defaultView??globalThis;
  let ready=true,left=false,right=false,primary=false,interact=false,dash=false,slot;
  let cycles=[],hadLock=false;
  const active=()=>ready&&isPlaying();
  const reset=()=>{
    left=right=primary=interact=dash=false;slot=undefined;cycles=[];
  };
  const down=event=>{
    if(!active())return;
    if(event.button===0&&!right){left=true;primary=true;}
    if(event.button===2){left=false;primary=false;right=true;event.preventDefault();}
  };
  const up=event=>{
    if(event.button===0)left=false;
    if(event.button===2)right=false;
  };
  const context=event=>{if(active())event.preventDefault();};
  const wheel=event=>{
    if(!active()||!event.deltaY||event.ctrlKey)return;
    event.preventDefault();
    if(cycles.length<9)cycles.push(Math.sign(event.deltaY));
  };
  const key=event=>{
    if(!active()||event.repeat||event.metaKey||event.altKey)return;
    const code=event.code;
    if(code==='Escape'||code==='KeyP'){event.preventDefault();reset();onPause();return;}
    if(code==='KeyE'){interact=true;event.preventDefault();}
    else if(code==='KeyC'||code==='ControlLeft'){dash=true;event.preventDefault();}
    else if(/^(Digit|Numpad)[1-9]$/.test(code)){slot=Number(code.at(-1));event.preventDefault();}
    else if(['Tab','KeyM','KeyU','F2'].includes(code)){
      event.preventDefault();reset();onPanel({Tab:'map',KeyM:'atlas',KeyU:'grimoire',F2:'settings'}[code]);
    }
  };
  const blur=()=>{
    reset();
    if(active())onPause();
  };
  const lock=()=>{
    const now=doc.pointerLockElement===canvas;
    if(hadLock&&!now){reset();if(active())onPause();}
    hadLock=now;
  };
  const cancel=()=>reset();
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('contextmenu',context);
  canvas.addEventListener('wheel',wheel,{passive:false});
  canvas.addEventListener('keydown',key);
  canvas.addEventListener('pointercancel',cancel);
  win.addEventListener('pointerup',up);win.addEventListener('blur',blur);
  doc.addEventListener('pointerlockchange',lock);
  return {
    setEnabled(value){ready=Boolean(value);reset();},
    reset,
    drain(){
      if(!active()){reset();return {primaryPressed:false,primaryHeld:false,secondaryHeld:false,interactPressed:false,dashPressed:false};}
      const result={primaryPressed:primary,primaryHeld:left&&!right,secondaryHeld:right,interactPressed:interact,dashPressed:dash};
      if(slot!==undefined){result.slot=slot;cycles=[];}
      else if(cycles.length)result.cycle=cycles.shift();
      primary=interact=dash=false;slot=undefined;return result;
    },
    dispose(){
      ready=false;reset();
      canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('contextmenu',context);
      canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',key);
      canvas.removeEventListener('pointercancel',cancel);win.removeEventListener('pointerup',up);
      win.removeEventListener('blur',blur);doc.removeEventListener('pointerlockchange',lock);
    }
  };
}
