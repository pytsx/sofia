import {
  AppBase, AppOptions, createGraphicsDevice, DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2,
  NullGraphicsDevice, RenderComponentSystem, CameraComponentSystem, LightComponentSystem,
  SoundManager,SoundComponentSystem,AudioListenerComponentSystem,AudioHandler,ParticleSystemComponentSystem,
  AnimComponentSystem, ScriptComponentSystem,
  ContainerHandler, AnimationHandler, AnimClipHandler, AnimStateGraphHandler, TextureHandler,
  Keyboard, FILLMODE_NONE, RESOLUTION_AUTO
} from 'playcanvas';
import { createFixedClock } from './clock.js';

const systems = [RenderComponentSystem,CameraComponentSystem,LightComponentSystem,AnimComponentSystem,ScriptComponentSystem,SoundComponentSystem,AudioListenerComponentSystem,ParticleSystemComponentSystem];
const handlers = [ContainerHandler,AnimationHandler,AnimClipHandler,AnimStateGraphHandler,TextureHandler,AudioHandler];

function createApp(canvas,device,{ keyboard, hz, maxSteps } = {}) {
  const options = new AppOptions();
  options.graphicsDevice = device;
  options.soundManager = new SoundManager();
  options.componentSystems = systems;
  options.resourceHandlers = handlers;
  if (keyboard) options.keyboard=keyboard;
  const app = new AppBase(canvas);
  app.init(options);
  const clock = createFixedClock({hz,maxSteps});
  const fixed=new Set(), frame=new Set(), cleanup=new Set();
  let running=false, disposed=false, paused=false;
  const update=delta=>{
    if(paused||disposed)return;
    const result=clock.advance(delta,dt=>{for(const listener of fixed)listener(dt);});
    for(const listener of frame)listener(Math.min(delta,0.1),result);
  };
  app.on('update',update);
  const register=(set,listener)=>{
    if(disposed||typeof listener!=='function')throw new TypeError('Cannot register listener');
    set.add(listener);return ()=>set.delete(listener);
  };
  const runtime={
    app,clock,
    onFixed:fn=>register(fixed,fn),
    onFrame:fn=>register(frame,fn),
    defer:fn=>register(cleanup,fn),
    start(){if(disposed)throw Error('Runtime disposed');if(!running){running=true;app.start();}},
    setPaused(next){paused=Boolean(next);clock.reset();},
    get paused(){return paused;},
    get backend(){return device.deviceType;},
    dispose(){
      if(disposed)return;
      disposed=true;
      app.off('update',update);
      const errors=[];
      for(const fn of [...cleanup].reverse())try{fn();}catch(error){errors.push(error);}
      cleanup.clear();fixed.clear();frame.clear();
      try{app.destroy();}catch(error){errors.push(error);}
      if(errors.length)throw new AggregateError(errors,'Sofia teardown failed');
    }
  };
  return runtime;
}

/** Headless mode is native PlayCanvas, not a mock renderer. For tests/tools. */
export function createHeadlessRuntime(options={}){
  const canvas={width:1,height:1};
  return createApp(canvas,new NullGraphicsDevice(canvas),options);
}

/** Browser mode prefers WebGPU, falling back to WebGL2 using PlayCanvas. */
export async function createRuntime(canvas,{ backend='auto',hz=60,maxSteps=6,maxPixelRatio=1.5 }={}){
  if(!(canvas instanceof HTMLCanvasElement))throw new TypeError('Sofia needs a canvas');
  if(!['auto','webgl2'].includes(backend))throw new TypeError('Unsupported graphics backend');
  if(!Number.isFinite(maxPixelRatio)||maxPixelRatio<1||maxPixelRatio>3)throw new RangeError('Invalid pixel ratio');
  const device=await createGraphicsDevice(canvas,{
    deviceTypes: backend==='auto'?[DEVICETYPE_WEBGPU,DEVICETYPE_WEBGL2]:[DEVICETYPE_WEBGL2],
    antialias:true, powerPreference:'high-performance'
  });
  device.maxPixelRatio=maxPixelRatio;
  const keyboard=new Keyboard(window);
  const runtime=createApp(canvas,device,{keyboard,hz,maxSteps});
  const {app}=runtime;
  const host=canvas.parentElement??canvas;
  app.setCanvasFillMode(FILLMODE_NONE,Math.max(1,host.clientWidth),Math.max(1,host.clientHeight));
  app.setCanvasResolution(RESOLUTION_AUTO);
  const resize=()=>{
    const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
    app.resizeCanvas(width,height);
  };
  const observer=new ResizeObserver(resize);
  observer.observe(host);resize();
  const visibility=()=>runtime.setPaused(document.hidden);
  document.addEventListener('visibilitychange',visibility);
  runtime.defer(()=>{
    observer.disconnect();
    document.removeEventListener('visibilitychange',visibility);
    keyboard.detach();
  });
  return runtime;
}
