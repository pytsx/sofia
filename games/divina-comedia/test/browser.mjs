import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const dist=fileURLToPath(new URL('../dist/',import.meta.url)),root=resolve(dist);
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    const path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!path.startsWith(root+sep)||(await stat(path)).isDirectory()){res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream'});
    res.end(await readFile(path));
  }catch{res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[],remote=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin!==origin){remote.push(new URL(route.request().url()).origin);return route.abort();}
    return route.continue();
  });
  await page.goto(origin+'/?backend=webgl2&diagnostics=1');
  const canvas=page.locator('#scene');
  await canvas.locator('xpath=self::*[@data-ready="true"]').waitFor({timeout:60000});
  await page.waitForFunction(()=>Number(document.querySelector('#scene').dataset.frames)>20);
  const inspect=()=>canvas.evaluate(el=>({...el.dataset}));
  const initial=await inspect();
  assert.equal(initial.motion,'idle');
  await page.keyboard.down('w');
  await page.waitForFunction(z=>Number(document.querySelector('#scene').dataset.z)<z-1,Number(initial.z),{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='walk');
  const walked=await inspect();
  await page.keyboard.down('Shift');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='run');
  await page.waitForFunction(z=>Number(document.querySelector('#scene').dataset.z)<z-1,Number(walked.z));
  await page.keyboard.up('Shift');await page.keyboard.up('w');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='idle');
  const stopped=await inspect();
  assert.ok(Number(stopped.z)<Number(initial.z)-2);
  await page.mouse.move(650,400);await page.mouse.down();await page.mouse.move(820,430,{steps:10});await page.mouse.up();
  await page.waitForFunction(yaw=>Math.abs(Number(document.querySelector('#scene').dataset.orbit)-yaw)>.3,Number(stopped.orbit));
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  if(process.env.SOFIA_SCREENSHOT)await page.screenshot({path:process.env.SOFIA_SCREENSHOT});
  console.log('Sofia · actual built WebGL2 scene, native idle/walk/run, orbit, local assets OK');
}finally{
  await browser?.close();await new Promise(ok=>server.close(ok));
}
