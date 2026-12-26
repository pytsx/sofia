/** One pointer packet must be applied once. Browsers may supply the same
 * motion through coalesced PointerEvent samples and a MouseEvent; the
 * matching timestamp selects the detailed packet, never both. */
export function createLockedLookSamples({width=()=>960,height=()=>720}={}){
 const makeAxis=()=>({last:0,time:-Infinity});
 let x=makeAxis(),y=makeAxis(),packet=null;
 const finiteTime=(t)=>Number.isFinite(t)?t:0;
 function rejectWarp(state,delta,time,size){
   if(!Number.isFinite(delta)||delta===0)return 0;
   time=finiteTime(time);const previous=time>=state.time&&time-state.time<80?state.last:0;
   const extent=Number.isFinite(size)&&size>0?size:960;
   const base=Math.min(320,Math.max(96,extent*.3));
   const sustained=previous*delta>0?Math.min(640,Math.abs(previous)*3):0;
   if(Math.abs(delta)>Math.max(base,sustained))return 0;
   state.last=delta;state.time=time;return delta;
 }
 return {
   collect(e){
     if(e?.pointerType!=='mouse'||typeof e.getCoalescedEvents!=='function')return;
     const points=e.getCoalescedEvents();
     packet=Array.isArray(points)&&points.length>1?{time:e.timeStamp,points:points.slice(0,128)}:null;
   },
   consume(e){
     const current=packet;packet=null;
     const points=current?.time===e.timeStamp?current.points:[e];
     return points.map(p=>({dx:rejectWarp(x,p.movementX,p.timeStamp,width()),dy:rejectWarp(y,p.movementY,p.timeStamp,height())})).filter(p=>p.dx||p.dy);
   },
   reset(){x=makeAxis();y=makeAxis();packet=null;}
 };
}
