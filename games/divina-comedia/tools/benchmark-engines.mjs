import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {access,mkdir,readFile,realpath,readdir,stat,writeFile} from 'node:fs/promises';
import {resolve,dirname,sep,extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {platform,arch,release,cpus,totalmem} from 'node:os';
import {chromium} from 'playwright-core';
import {stageSummary,compareStage,median} from './benchmark-metrics.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const REFERENCE_TREE='93ac049d7f614efd02f914067018a72319b0cbe2';
const REFERENCE_COMMIT='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
const SEED=234890,BEACON={x:-6.485674175061285,z:29.71464002152905};
const usage=`Usage:
 node games/divina-comedia/tools/benchmark-engines.mjs --legacy-root PATH [--chrome EXE]
   [--runs 3] [--profile full|low] [--width 1280] [--height 720]
   [--sofia-backend webgl2|auto] [--output FILE] [--headless] [--dry-run]
 Default: fresh headed Chromium, same WebGL2 backend, 1280×720 DPR1;
 low profile defaults 960×540. Legacy requires exact test build dist/test-index.html.
 No repository edits, deployment, CI or synthetic FPS.`;
function options(argv){
 const o={runs:3,profile:'full',sofiaBackend:'webgl2',headless:false,dryRun:false};
 const flags=new Set(['headless','dry-run','help']);
 const names={'legacy-root':'legacyRoot',chrome:'chrome',runs:'runs',profile:'profile',width:'width',height:'height','sofia-backend':'sofiaBackend',output:'output'};
 for(let i=0;i<argv.length;i++){
  const arg=argv[i];if(!arg.startsWith('--'))throw Error('Unexpected argument '+arg);
  const key=arg.slice(2);
  if(flags.has(key)){o[key==='dry-run'?'dryRun':key]=true;continue;}
  if(!names[key]||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('Unknown/missing option '+arg);
  o[names[key]]=argv[++i];
 }
 if(o.help)return o;
 if(!o.legacyRoot)throw Error('--legacy-root required');
 o.runs=Number(o.runs);o.width=Number(o.width??(o.profile==='low'?960:1280));o.height=Number(o.height??(o.profile==='low'?540:720));
 if(!Number.isInteger(o.runs)||o.runs<1||o.runs>7||!['full','low'].includes(o.profile)||!['webgl2','auto'].includes(o.sofiaBackend)||
  !Number.isInteger(o.width)||!Number.isInteger(o.height)||o.width<640||o.width>1920||o.height<360||o.height>1080)throw Error('Invalid bounded benchmark settings');
 // Choose an initial drawing size inside the legacy quality budget.
 if(o.width*o.height>(o.profile==='low'?650000:1350000))throw Error('Viewport exceeds legacy preset pixel budget; choose matching resolution');
 o.legacyRoot=resolve(o.legacyRoot);
 o.output=resolve(o.output??'benchmark-selva-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
 return o;
}
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
async function provenance(root,path,legacy=false){
 const commit=git(root,'rev-parse','HEAD'),tree=git(root,'rev-parse','HEAD^{tree}');
 if(git(root,'status','--porcelain','--untracked-files=no'))throw Error('Tracked working tree changed: use clean exact build checkout '+root);
 if(legacy&&tree!==REFERENCE_TREE)throw Error('Legacy source tree mismatch: expected '+REFERENCE_TREE+' (commit '+REFERENCE_COMMIT+')');
 const data=await readFile(path);
 // Legacy output is a single self-contained HTML; Sofia Vite output has
 // hashed bundles and unhashed public assets. Include every built Sofia file.
 const buildFiles=[];
 async function inventory(folder,prefix=''){
  const entries=await readdir(folder,{withFileTypes:true});
  entries.sort((a,b)=>a.name.localeCompare(b.name,'en'));
  for(const e of entries){
   const file=join(folder,e.name),relative=prefix+e.name;
   if(e.isDirectory())await inventory(file,relative+'/');
   else if(e.isFile()){
    const bytes=await readFile(file);
    buildFiles.push({path:relative,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
   }else throw Error('Unexpected symlink/special file in benchmark artifact: '+relative);
  }
 }
 const artifactSha256=createHash('sha256').update(data).digest('hex');
 if(legacy)buildFiles.push({path:'test-index.html',bytes:data.length,sha256:artifactSha256});
 else await inventory(dirname(path));
 const buildTreeSha256=createHash('sha256').update(JSON.stringify(buildFiles)).digest('hex');
 return {commit,tree,artifact:resolve(path),artifactBytes:data.length,artifactSha256,buildTreeSha256,buildFiles,
  note:'Artifact digests and current clean Git source recorded; build immediately before running. No claim of attested build provenance.'};
}
async function pickChrome(explicit){
 const candidates=[explicit,process.env.CHROME_BIN,
  ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).flatMap(p=>[join(p,'Google','Chrome','Application','chrome.exe'),join(p,'Microsoft','Edge','Application','msedge.exe')]),
  '/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
 for(const path of candidates){try{await access(path);return path;}catch{if(explicit&&path===explicit)throw Error('Browser executable unavailable: '+explicit);}}
 throw Error('No installed Chromium browser found. Supply --chrome or CHROME_BIN; do not install a different browser during measurement.');
}
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.wasm':'application/wasm','.woff2':'font/woff2','.txt':'text/plain'};
async function serve(dir,index){
 const root=await realpath(dir);
 const inside=file=>file===root||file.startsWith(root+sep);
 const server=createServer(async(req,res)=>{
  try{
   if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
   const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   const requested=resolve(root,pathname==='/'?index:'.'+pathname);
   if(!inside(requested))return res.writeHead(403).end();
   const file=await realpath(requested);
   if(!inside(file)||!(await stat(file)).isFile())return res.writeHead(404).end();
   res.writeHead(200,{'content-type':MIME[extname(file)]??'application/octet-stream','cache-control':'no-store'});
   if(req.method==='HEAD')return res.end();
   const stream=createReadStream(file);stream.on('error',()=>res.destroy());stream.pipe(res);
  }catch{res.writeHead(404).end();}
 });
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok);});
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
// Runs in a fresh benchmark browser context only. Reads the existing game
// and renderer diagnostics; never writes position, health, enemy or progress.
function installCollector(){
 const number=v=>v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
 function read(engine){
  const legacy=engine==='travessia',canvas=document.querySelector(legacy?'#world':'#scene');
  if(!canvas)return null;
  let result;
  if(legacy){
   const g=window.lab?.game,v=window.lab?.view,info=v?.gl?.info,s=window.lab?.settings;
   if(!g||!v)return null;
   const alive=g.mobs?.filter(e=>e.hp>0)??[];
   result={mode:g.mode,world:'legacy-selva',seed:g.seed,chapter:g.i,x:g.p.x,z:g.p.z,yaw:g.p.yaw,pitch:g.p.pitch,
    hp:g.p.hp,mana:g.p.mana,energy:g.p.energy,enemies:alive.length,nearestEnemyDistance:alive.length?Math.min(...alive.map(e=>Math.hypot(e.x-g.p.x,e.z-g.p.z))):null,
    farois:g.items?.filter(o=>o.taken).length,slot:g.p.equipped,view:s?.third?'third':'first',gameTime:g.time,
    rain:g.climate?.state?.rain,hour:g.climate?.state?.hour,quality:s?.quality,fov:s?.fov,renderScale:v.display?.scale,
    post:Boolean(v.display?.postprocessing),backend:v.display?.backend??'webgl2',
    drawCalls:info?.render?.calls,triangles:info?.render?.triangles,textures:info?.memory?.textures,geometries:info?.memory?.geometries,
    counterScope:'Three.js WebGLRenderer.info last render pass; not whole-frame total'};
  }else{
   const d=canvas.dataset,status=document.querySelector('#status')?.textContent??'';
   result={mode:d.mode,world:d.world,seed:number(d.seed)??(d.world==='legacy-selva'?234890:null),chapter:d.world==='legacy-selva'?0:null,x:number(d.x),z:number(d.z),yaw:number(d.orbit)==null?null:-number(d.orbit),pitch:number(d.pitch),
    hp:number(d.hp),mana:number(d.mana),energy:number(d.energy),enemies:number(d.enemies),nearestEnemyDistance:number(d.nearestEnemyDistance),
    farois:number(d.farois),slot:d.activeSlot,view:d.view,gameTime:number(d.gameTime??d.time),rain:number(d.rain),hour:number(d.hour),
    quality:new URLSearchParams(location.search).get('quality')??'full',fov:number(d.fov),backend:(d.backend??status.match(/WEBGL2|WEBGPU/i)?.[0]??'unknown').toLowerCase(),
    drawCalls:number(d.drawCalls),primitives:number(d.primitives),trackedVramBytes:number(d.trackedVideoMemoryBytes),
    cpuUpdateMs:number(d.cpuUpdateMs),cpuRenderMs:number(d.cpuRenderMs),nativeFrameMs:number(d.frameMs),
    counterScope:'PlayCanvas native app.stats frame totals; primitives need not all be triangles'};
  }
  return {...result,buffer:[canvas.width,canvas.height],css:[canvas.clientWidth,canvas.clientHeight],dpr:devicePixelRatio,
   heapBytes:number(performance.memory?.usedJSHeapSize),visible:document.visibilityState==='visible',focused:document.hasFocus()};
 }
 let capture=null;
 function start(engine){
  if(capture)throw Error('capture already active');
  const state=read(engine);if(!state)throw Error('game diagnostics unavailable');
  const c={engine,start:state,states:[],intervals:[],visibleThroughout:document.visibilityState==='visible',focusedThroughout:document.hasFocus(),last:null,first:null,lastRead:-Infinity,raf:null};
  const frame=t=>{
   if(capture!==c)return;
   if(c.first==null)c.first=t;
   if(c.last!=null&&t>c.last)c.intervals.push(t-c.last);
   c.last=t;c.visibleThroughout&&=document.visibilityState==='visible';c.focusedThroughout&&=document.hasFocus();
   // Diagnostic counters sampled every 250 ms, common RAF timings all frames.
   if(t-c.lastRead>=250){const state=read(engine);if(state)c.states.push(state);c.lastRead=t;}
   c.raf=requestAnimationFrame(frame);
  };
  capture=c;c.raf=requestAnimationFrame(frame);
 }
 function stop(){
  if(!capture)throw Error('capture not active');
  const c=capture;capture=null;cancelAnimationFrame(c.raf);
  return {start:c.start,end:read(c.engine),states:c.states,intervals:c.intervals,elapsedMs:c.first==null?0:c.last-c.first,visibleThroughout:c.visibleThroughout,focusedThroughout:c.focusedThroughout};
 }
 function graphics(engine){
  const state=read(engine);let renderer=null,vendor=null;
  if(state?.backend==='webgl2'){
   const canvas=document.querySelector(engine==='travessia'?'#world':'#scene');
   // Existing WebGL2 context only; never create a comparison context in WebGPU.
   const gl=engine==='travessia'?window.lab?.view?.gl?.getContext():canvas.getContext('webgl2');
   if(gl){const ext=gl.getExtension('WEBGL_debug_renderer_info');if(ext){renderer=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);vendor=gl.getParameter(ext.UNMASKED_VENDOR_WEBGL);}}
  }
  return {backend:state?.backend??null,renderer,vendor,software:renderer?/(swiftshader|llvmpipe|software rasterizer|basic render driver)/i.test(renderer):null,
   browser:navigator.userAgent};
 }
 Object.defineProperty(window,'__selvaBenchmark',{value:{read,start,stop,graphics},configurable:true});
}
const get=(page,engine)=>page.evaluate(e=>window.__selvaBenchmark.read(e),engine);
const distance=(s,p)=>Math.hypot(s.x-p.x,s.z-p.z);
const angle=(s,p)=>Math.atan2(p.x-s.x,s.z-p.z);
const deltaAngle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitState(page,engine,predicate,{timeout=30000}={}){
 const stop=Date.now()+timeout;
 while(Date.now()<stop){const s=await get(page,engine);if(s&&predicate(s))return s;await sleep(50);}
 throw Error('Timed out waiting for observed game state');
}
async function initialize(page,engine,origin,o){
 if(engine==='travessia'){
  // The same fresh profile structure as Travessia's fresh(), with canonical
  // seed selected in this isolated browser storage only. No source edits.
  await page.addInitScript(({quality,seed})=>{
   localStorage.setItem('comedia.settings',JSON.stringify({quality,fov:70,third:false,difficulty:1,vol:.78,music:.55,voices:true}));
   const name='Benchmark',data={name,free:false,chapter:0,kills:0,assists:0,deaths:0,blades:0,spells:0,parries:0,
    stars:[],choices:{},done:false,levels:{},blessing:'',difficulty:1,origin:'fire',seeds:{0:seed}};
   localStorage.setItem('comedia.names',JSON.stringify([name]));
   localStorage.setItem('comedia.1.campanha.benchmark',JSON.stringify(data));
  },{quality:o.profile==='low'?0:1,seed:SEED});
 }
 await page.addInitScript(installCollector);
 await page.goto(origin+'/'+(engine==='sofia'?'?backend='+o.sofiaBackend+'&diagnostics=1'+(o.profile==='low'?'&quality=low':''):''));
 if(engine==='travessia'){
  await page.getByRole('button',{name:'Campanha',exact:true}).click({timeout:120000});
  await page.locator('#name').fill('Benchmark');
  await page.getByRole('button',{name:'Continuar · Selva Escura',exact:true}).click();
  await page.waitForFunction(()=>window.lab?.game?.seed===234890&&document.querySelector('#loading')?.hidden,{},{timeout:120000});
  if(await page.evaluate(()=>Boolean(window.lab.film)))await page.keyboard.press('Space');
  await page.waitForFunction(()=>window.lab?.game?.mode==='play'&&!document.querySelector('#hud').hidden,null,{timeout:120000});
 }else{
  await page.locator('#scene[data-ready=true]').waitFor({timeout:120000});
  await page.getByRole('button',{name:'Iniciar campanha',exact:true}).click();
  await page.getByRole('textbox',{name:'Nome do peregrino'}).fill('Benchmark');
  await page.getByRole('button',{name:'Avançar',exact:true}).click();
  await page.getByRole('button',{name:/^Brasa/}).click();
  await page.getByRole('button',{name:'Pular cena',exact:true}).click();
 }
 const s=await waitState(page,engine,p=>p.mode==='play'&&p.seed===SEED&&p.world==='legacy-selva'&&distance(p,{x:0,z:43})<.6&&p.view==='first',{timeout:120000});
 if(s.farois!==0)throw Error('Benchmark requires fresh canonical campaign');
 return s;
}
async function aimAt(page,engine,point){
 // Use ordinary keyboard arrows only. Observe the actual camera heading;
 // no synthetic yaw writes and no coordinate control.
 for(let i=0;i<65;i++){
  const s=await get(page,engine);
  if(s?.mode!=='play'||!Number.isFinite(s.yaw))throw Error('Cannot steer outside gameplay');
  const diff=deltaAngle(angle(s,point),s.yaw);
  if(Math.abs(diff)<.07)return;
  const key=diff>0?'ArrowRight':'ArrowLeft';
  await page.keyboard.down(key);
  try{await sleep(Math.max(18,Math.min(100,Math.abs(diff)*180)));}finally{await page.keyboard.up(key);}
  await sleep(30);
 }
 throw Error('Normal-input camera steering did not reach the target heading');
}
async function reachBeacon(page,engine){
 for(let i=0;i<5;i++){
  const s=await get(page,engine);if(s.mode!=='play')throw Error('Gameplay stopped on approach');
  if(distance(s,BEACON)<=2.35)return;
  await aimAt(page,engine,BEACON);
  await page.keyboard.down('w');
  try{await waitState(page,engine,v=>v.mode!=='play'||distance(v,BEACON)<=2.35,{timeout:5500});}
  catch{/* normal-input retry below with fresh observed heading */}
  finally{await page.keyboard.up('w');}
  await sleep(180);
 }
 throw Error('Original first farol was not reached with normal movement');
}
async function stage(page,engine,name,work,validate){
 await page.evaluate(e=>window.__selvaBenchmark.start(e),engine);
 let error=null;
 try{await work();}catch(e){error=e.message;}
 const raw=await page.evaluate(()=>window.__selvaBenchmark.stop());
 try{raw.validation=error?{ok:false,reason:error}:validate(raw);}catch(e){raw.validation={ok:false,reason:e.message};}
 return {name,raw,summary:stageSummary(raw)};
}
async function drive(page,engine,o,origin){
 const start=await initialize(page,engine,origin,o);
 const graphics=await page.evaluate(e=>window.__selvaBenchmark.graphics(e),engine);
 await sleep(1300); // Exclude title, asset loading and first shader warmup.
 const stages=[];
 try{
 stages.push(await stage(page,engine,'spawn',()=>sleep(4500),raw=>({ok:raw.start.mode==='play'&&raw.end.mode==='play'&&distance(raw.start,raw.end)<1,
  reason:'spawn-window-not-stationary'})));
 if(stages.at(-1).summary.invalidReasons.length)return {start,graphics,stages};
 const approach=await stage(page,engine,'approach',()=>reachBeacon(page,engine),raw=>({ok:distance(raw.end,BEACON)<=2.8&&distance(raw.start,raw.end)>8&&raw.end.mode==='play',reason:'original-farol-not-reached'}));
 stages.push(approach);
 if(approach.summary.invalidReasons.length)return {start,graphics,stages};
 await page.keyboard.press('e');
 await waitState(page,engine,s=>s.farois===1&&s.mode==='play',{timeout:8000});
 await waitState(page,engine,s=>s.enemies>0&&s.mode==='play',{timeout:12000});
 const canvas=page.locator(engine==='travessia'?'#world':'#scene'),box=await canvas.boundingBox();
 if(!box)throw Error('Canvas missing during combat');
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await aimAt(page,engine,{x:BEACON.x,z:BEACON.z-15});
 await page.keyboard.press('2');
 await waitState(page,engine,s=>s.slot==='fire'&&s.mode==='play',{timeout:5000});
 const combat=await stage(page,engine,'combat',async()=>{
  // Real click actions on the currently selected Brasa. Keep camera bearing
  // and local space comparable, alternate short sidesteps, no direct damage.
  for(let i=0;i<12;i++){
   const s=await get(page,engine);if(s?.mode!=='play')throw Error('Combat interrupted');
   const key=i%2?'a':'d';await page.keyboard.down(key);
   try{
    await page.mouse.down();await page.mouse.up();
    await sleep(230);
   }finally{await page.keyboard.up(key);}
   await sleep(340);
  }
 },raw=>{
  const states=[raw.start,...raw.states,raw.end],mana=states.map(s=>s?.mana).filter(Number.isFinite),worst=mana.length?Math.min(...mana):null;
  return {ok:raw.end.mode==='play'&&states.some(s=>s?.enemies>0)&&worst!=null&&raw.start.mana-worst>.5,
   reason:'active-combat-or-cast-not-observed'};
 });
 stages.push(combat);return {start,graphics,stages};
 }catch(error){return {start,graphics,stages,error:error.message};}
}
async function main(o){
 const legacyPath=join(o.legacyRoot,'dist','test-index.html'),sofiaDir=join(ROOT,'games','divina-comedia','dist');
 const legacySource=await provenance(o.legacyRoot,legacyPath,true),sofiaSource=await provenance(ROOT,join(sofiaDir,'index.html'));
 const executablePath=await pickChrome(o.chrome);
 const setup={seed:SEED,legacy:legacySource,sofia:sofiaSource,browserExecutable:executablePath,
  viewport:[o.width,o.height],deviceScaleFactor:1,profile:o.profile,legacyQuality:o.profile==='low'?0:1,sofiaQuality:o.profile,sofiaBackend:o.sofiaBackend,
  headless:o.headless,difficulty:1,starter:'fire',camera:'first-person',audio:'browser output muted, native audio processing left enabled',
  note:'Quality presets are native to each engine, not pixel/feature-equivalent. Common wall rAF timings are observed, not guaranteed GPU-present times.',
  machine:{platform:platform(),arch:arch(),release:release(),cpu:cpus()[0]?.model??null,logicalCpus:cpus().length,ramBytes:totalmem()}};
 if(o.dryRun){console.log(JSON.stringify({status:'inputs-verified-not-rendered',setup},null,2));return;}
 let legacyServer,sofiaServer,browser;
 const report={schema:1,started:new Date().toISOString(),setup,runs:[],comparisons:[],summary:{},status:'incomplete'};
 try{
  legacyServer=await serve(join(o.legacyRoot,'dist'),'test-index.html');sofiaServer=await serve(sofiaDir,'index.html');
  // No SwiftShader, ANGLE overrides, disabled VSync or GPU launch escapes.
  // A normal local Chromium on user's actual hardware is the target.
  browser=await chromium.launch({executablePath,headless:o.headless,args:['--mute-audio']});
  for(let run=0;run<o.runs;run++){
   const pair={run:run+1,order:run%2?['sofia','travessia']:['travessia','sofia']};report.runs.push(pair);
   for(const engine of pair.order){
    const origin=engine==='travessia'?legacyServer.origin:sofiaServer.origin;
    const context=await browser.newContext({viewport:{width:o.width,height:o.height},deviceScaleFactor:1,acceptDownloads:false});
    const page=await context.newPage(),errors=[],blocked=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===origin||['data:','blob:'].includes(url.protocol))return route.continue();blocked.push(url.origin);return route.abort();});
    try{
     await page.bringToFront();console.log('Run',run+1,engine,'measuring normal gameplay…');
     pair[engine]=await drive(page,engine,o,origin);
     for(const s of pair[engine].stages)console.log(engine,s.name,s.summary.frame,s.summary.invalidReasons);
    }catch(error){pair[engine]??={stages:[]};pair[engine].error=error.message;console.error(engine,error.message);}
    finally{pair[engine].errors=errors;pair[engine].blockedExternalOrigins=[...new Set(blocked)];await context.close();}
   }
   const a=pair.travessia,b=pair.sofia;
   const commonHardware=a.graphics?.software===false&&b.graphics?.software===false&&a.graphics.renderer===b.graphics.renderer;
   for(const name of ['spawn','approach','combat']){
    const sa=a.stages.find(s=>s.name===name)?.summary,sb=b.stages.find(s=>s.name===name)?.summary;
    const comparison=compareStage(sa,sb,{name,expectedResolution:o.width+'x'+o.height,
      backend:a.graphics?.backend===b.graphics?.backend?a.graphics.backend:'different',rendererVerified:commonHardware});
    if(a.errors.length||b.errors.length||a.blockedExternalOrigins.length||b.blockedExternalOrigins.length){comparison.eligible=false;comparison.reasons.push('browser-errors-or-external-requests');comparison.relativeMedianFps=null;comparison.relativeP95FrameTime=null;}
    report.comparisons.push({run:run+1,stage:name,...comparison});
   }
  }
  for(const stage of ['spawn','approach','combat']){
   const valid=report.comparisons.filter(r=>r.stage===stage&&r.eligible);
   const forEngine=engine=>{const s=report.runs.flatMap(r=>r[engine].stages.filter(x=>x.name===stage&&!x.summary.invalidReasons.length));return {observedRuns:s.length,medianFps:median(s.map(x=>x.summary.frame.medianFps)),p95FrameMsAcrossRuns:median(s.map(x=>x.summary.frame.p95Ms))};};
   report.summary[stage]={travessia:forEngine('travessia'),sofia:forEngine('sofia'),eligibleSameResolutionPairs:valid.length,relativeMedianFps:median(valid.map(r=>r.relativeMedianFps)),relativeP95FrameTime:median(valid.map(r=>r.relativeP95FrameTime))};
  }
  const samples=report.runs.flatMap(r=>[...(r.travessia?.stages??[]),...(r.sofia?.stages??[])]).reduce((n,s)=>n+s.summary.frame.samples,0);
  report.status=!samples?'failed-no-measurements':report.comparisons.every(c=>c.eligible)?'measured-comparable':report.comparisons.some(c=>c.eligible)?'measured-partial-comparability':'measured-not-comparable';
 }catch(error){report.fatal=error.message;}
 finally{
  try{await browser?.close();}catch(e){report.cleanupError=e.message;}
  await Promise.all([legacyServer,sofiaServer].filter(Boolean).map(({server})=>new Promise(ok=>server.close(ok))));
  report.finished=new Date().toISOString();await mkdir(dirname(o.output),{recursive:true});
  await writeFile(o.output,JSON.stringify(report,null,2)+'\n');
  console.log('Report:',o.output,report.status);console.log(JSON.stringify(report.summary,null,2));
 }
 if(report.status==='incomplete'||report.status==='failed-no-measurements')process.exitCode=1;
}
try{const o=options(process.argv.slice(2));if(o.help)console.log(usage);else await main(o);}catch(error){console.error(error.message+'\n'+usage);process.exitCode=1;}
