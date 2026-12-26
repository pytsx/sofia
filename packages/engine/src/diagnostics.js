/** Read the renderer's own counters. Untimed/unavailable metrics stay null;
 * these are observed native frame counters, never a claimed benchmark. */
export function readNativeFrameStats(app){
  const stats=app?.stats;
  const numeric=value=>Number.isFinite(value)&&value>=0?value:null;
  if(!stats)return {fps:null,frameMs:null,cpuUpdateMs:null,cpuRenderMs:null,drawCalls:null,primitives:null,trackedVideoMemoryBytes:null};
  return {
    fps:numeric(stats.fps),frameMs:numeric(stats.frameTime),
    cpuUpdateMs:numeric(stats.cpuUpdateTime),cpuRenderMs:numeric(stats.cpuRenderTime),
    drawCalls:numeric(stats.drawCallCount),primitives:numeric(stats.primitiveCount),
    trackedVideoMemoryBytes:numeric(stats.vram?.totalUsed)
  };
}

/** Collect a bounded recent frame-time window, with real native timestamps.
 * Avoid storing a lifetime unbounded series or sampling empty headless frames. */
export function createFrameMetrics({windowSize=120}={}){
  if(!Number.isInteger(windowSize)||windowSize<1||windowSize>600)throw RangeError('Invalid frame metrics window');
  const samples=[];
  return {
    sample(app){
      const native=readNativeFrameStats(app);
      if(native.frameMs>0){samples.push(native.frameMs);if(samples.length>windowSize)samples.shift();}
      const sorted=[...samples].sort((a,b)=>a-b);
      const quantile=q=>sorted.length?sorted[Math.ceil(q*sorted.length)-1]:null;
      return {...native,samples:sorted.length,medianFrameMs:quantile(.5),p95FrameMs:quantile(.95)};
    },
    reset(){samples.length=0;}
  };
}
