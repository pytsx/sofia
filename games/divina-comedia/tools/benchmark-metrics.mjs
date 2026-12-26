// Common wall-clock metric: requestAnimationFrame presentation intervals.
// Never infer GPU time/FPS from scene triangle counts or native CPU stats.
export function summarize(values){
  const a=values.filter(x=>Number.isFinite(x)&&x>0).sort((x,y)=>x-y);
  const at=q=>a.length?a[Math.ceil(q*a.length)-1]:null;
  const median=at(.5),sum=a.reduce((n,v)=>n+v,0);
  return {samples:a.length,medianMs:median,p95Ms:at(.95),p99Ms:at(.99),worstMs:at(1),
    medianFps:median?1000/median:null,meanFps:sum?1000*a.length/sum:null,over33ms:a.filter(v=>v>1000/30).length};
}
export function median(values){
  const a=values.filter(Number.isFinite).sort((x,y)=>x-y);if(!a.length)return null;
  return (a[(a.length-1)>>1]+a[a.length>>1])/2;
}
export function stageSummary(raw){
  const states=[raw.start,...(raw.states??[]),raw.end].filter(Boolean);
  const resolution=[...new Set(states.map(s=>s.buffer?.join('x')).filter(Boolean))];
  const cssResolution=[...new Set(states.map(s=>s.css?.join('x')).filter(Boolean))];
  const validPlay=states.length>0&&states.every(s=>s.mode==='play'&&s.visible===true);
  const canonical=states.length>0&&states.every(s=>s.seed===234890&&s.chapter===0&&s.world==='legacy-selva'&&s.view==='first'&&s.dpr===1);
  const counters={};
  for(const key of ['drawCalls','triangles','primitives','trackedVramBytes','textures','geometries','heapBytes','cpuUpdateMs','cpuRenderMs','nativeFrameMs','enemies','nearestEnemyDistance','rain','gameTime']){
    const nums=states.map(s=>s[key]).filter(v=>typeof v==='number'&&Number.isFinite(v));
    counters[key]=nums.length?{median:median(nums),min:Math.min(...nums),max:Math.max(...nums),samples:nums.length}:null;
  }
  const frame=summarize(raw.intervals??[]);
  return {frame,counters,resolution,cssResolution,validPlay,visibleThroughout:raw.visibleThroughout===true,
    elapsedMs:raw.elapsedMs??null,invalidReasons:[
      ...(!validPlay?['gameplay-interrupted']:[]),
      ...(raw.visibleThroughout!==true?['window-hidden']:[]),
      ...(raw.focusedThroughout!==true?['window-unfocused']:[]),
      ...(!canonical?['noncanonical-world-or-view']:[]),
      ...(frame.samples<30?['insufficient-frame-samples']:[]),
      ...(raw.validation?.ok===false?[raw.validation.reason??'workload-not-confirmed']:[]),
    ]};
}
export function compareStage(a,b,{name,expectedResolution,backend,rendererVerified}={}){
  const reasons=[];
  if(!a||!b)return {eligible:false,reasons:['missing-stage']};
  if(a.invalidReasons?.length)reasons.push(...a.invalidReasons.map(r=>'travessia:'+r));
  if(b.invalidReasons?.length)reasons.push(...b.invalidReasons.map(r=>'sofia:'+r));
  if(backend!=='webgl2')reasons.push('backend-not-equal-webgl2');
  if(!rendererVerified)reasons.push('hardware-renderer-not-confirmed');
  if(a.resolution?.length!==1||b.resolution?.length!==1||a.resolution[0]!==expectedResolution||b.resolution[0]!==expectedResolution)
    reasons.push('different-or-adaptive-drawing-buffer-resolution');
  if(a.cssResolution?.length!==1||b.cssResolution?.length!==1||a.cssResolution[0]!==expectedResolution||b.cssResolution[0]!==expectedResolution)
    reasons.push('different-css-resolution');
  // Distinct enemy/AI/lighting workloads are reported, never silently equated.
  if(name==='combat'&&(!(a.counters.enemies?.max>0)||!(b.counters.enemies?.max>0)))reasons.push('active-enemies-not-confirmed');
  if(name!=='approach'&&a.elapsedMs>0&&b.elapsedMs>0&&Math.abs(a.elapsedMs-b.elapsedMs)>Math.max(a.elapsedMs,b.elapsedMs)*.15)
    reasons.push('different-sample-duration');
  if(a.frame?.medianMs==null||b.frame?.medianMs==null)reasons.push('frame-metrics-unavailable');
  return {eligible:reasons.length===0,reasons,
    // Only the common RAF clock is compared. Native draw/primitive counters
    // describe different renderer accounting scopes and never form ratios.
    relativeMedianFps:reasons.length?null:b.frame.medianFps/a.frame.medianFps,
    relativeP95FrameTime:reasons.length?null:b.frame.p95Ms/a.frame.p95Ms};
}
