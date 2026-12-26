import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const dist=fileURLToPath(new URL('../dist/',import.meta.url)),root=resolve(dist);
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.json':'application/json','.txt':'text/plain'};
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
  await page.goto(origin+'/?backend=webgl2&diagnostics=1&world=layered');
  const canvas=page.locator('#scene');
  await canvas.locator('xpath=self::*[@data-ready="true"]').waitFor({timeout:60000});
  await page.waitForFunction(()=>Number(document.querySelector('#scene').dataset.frames)>20);
  const inspect=()=>canvas.evaluate(el=>({...el.dataset}));
  const initial=await inspect();
  assert.equal(initial.motion,'idle');
  assert.equal(initial.view,'first');
  assert.equal(initial.bodyHidden,'true');assert.equal(initial.armsVisible,'true');
  assert.ok(Number(initial.cameraY)>1.4);
  // Keyboard fallback is available even without pointer-lock permission.
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(yaw=>Math.abs(Number(document.querySelector('#scene').dataset.orbit)-yaw)>.2,Number(initial.orbit));
  await page.keyboard.up('ArrowRight');
  const looked=await inspect();
  assert.equal(looked.view,'first');
  // Restore roughly forward to keep the original movement proof on the path.
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(()=>Number(document.querySelector('#scene').dataset.orbit)>-.025);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('w');
  await page.waitForFunction(z=>Number(document.querySelector('#scene').dataset.z)<z-1,Number(initial.z),{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='walk');
  const walked=await inspect();
  assert.ok(Number(walked.speed)>4.6);
  await page.keyboard.down('Shift');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='run'&&Number(document.querySelector('#scene').dataset.speed)>7.2);
  await page.waitForFunction(z=>Number(document.querySelector('#scene').dataset.z)<z-1,Number(walked.z));
  await page.keyboard.up('Shift');await page.keyboard.up('w');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='idle');
  const stopped=await inspect();
  assert.ok(Number(stopped.z)<Number(initial.z)-2);
  await page.keyboard.press('v');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.view==='third');
  const third=await inspect();assert.equal(third.armsVisible,'false');
  assert.ok(Math.abs(Number(third.orbit)-Number(stopped.orbit))<.01,'View switch preserves yaw');
  // Third person drag remains available and does not request pointer lock.
  await page.mouse.move(650,400);await page.mouse.down();await page.mouse.move(820,430,{steps:10});await page.mouse.up();
  await page.waitForFunction(yaw=>Math.abs(Number(document.querySelector('#scene').dataset.orbit)-yaw) >.3,Number(third.orbit));
  const orbited=await inspect();
  await page.keyboard.press('v');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.view==='first'&&document.querySelector('#scene').dataset.bodyHidden==='true'&&document.querySelector('#scene').dataset.armsVisible==='true');
  assert.ok(Math.abs(Number((await inspect()).orbit)-Number(orbited.orbit))<.01);
  // Open the canonical campaign from the public UI, not injected state.
  await page.goto(origin+'/?backend=webgl2&diagnostics=1&rig=shared');
  await canvas.locator('xpath=self::*[@data-ready="true"]').waitFor({timeout:60000});
  await page.getByRole('button',{name:'Iniciar campanha'}).click();
  await page.getByRole('textbox',{name:'Nome do peregrino'}).fill('Dante');
  await page.getByRole('combobox',{name:'Dificuldade'}).selectOption('0.57');
  await page.getByRole('button',{name:'Avançar'}).click();
  await page.getByRole('button',{name:/^Brasa/}).click();
  const intro=page.getByRole('dialog',{name:'Selva Escura'});
  await intro.getByText('Não suba a colina. Há três feras entre você e o sol.',{exact:true}).waitFor();
  assert.equal((await inspect()).farois,'0');
  await intro.getByRole('button',{name:'Pular cena'}).click();
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='play');
  const campaign=await inspect();assert.equal(campaign.world,'legacy-selva');
  assert.equal(campaign.farois,'0');
  assert.equal(campaign.armsVisible,'true');
  assert.equal(campaign.rig,'shared');assert.equal(campaign.sharedJoints,'65');
  // Hold a real authored block at the same phase in both cameras; native
  // deterministic tests additionally exercise V during slash/cast.
  await page.mouse.move(650,400);await page.mouse.down({button:'right'});
  await page.waitForFunction(()=>{const d=document.querySelector('#scene').dataset;return d.sharedAnimation?.includes('SwordBlock')&&Math.abs(Number(d.sharedPhase)-.5)<.02;});
  const held=await inspect();await page.keyboard.press('v');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.view==='third');
  const heldThird=await inspect();assert.equal(heldThird.sharedAnimation,held.sharedAnimation);assert.ok(Math.abs(Number(heldThird.sharedPhase)-Number(held.sharedPhase))<.02);
  await page.keyboard.press('v');await page.waitForFunction(()=>document.querySelector('#scene').dataset.view==='first');
  await page.mouse.up({button:'right'});
  await page.keyboard.press('Tab');
  const chart=page.getByRole('dialog',{name:'Mapa'});
  await chart.locator('canvas[aria-label^="Carta topográfica"]').waitFor({state:'visible'});
  await chart.getByText(/Seed 234890/).waitFor();
  await chart.getByRole('button',{name:'Voltar à jornada'}).click();
  await page.keyboard.press('m');
  const atlas=page.getByRole('dialog',{name:'Atlas'});
  await atlas.getByText(/Aqueronte · .*não implementado/).waitFor();
  await atlas.getByRole('button',{name:'Voltar à jornada'}).click();
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(()=>Number(document.querySelector('#scene').dataset.orbit)>=.43);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>{
    const d=document.querySelector('#scene').dataset;
    return Math.hypot(Number(d.x)+6.485674,Number(d.z)-29.714640)<2.7;
  },null,{timeout:15000});
  await page.keyboard.up('w');await page.keyboard.press('e');
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.farois==='1');
  const checkpoint=await page.evaluate(()=>JSON.parse(localStorage.getItem('sofia.divina-comedia.selva.profile.v1')));
  assert.deepEqual(checkpoint.checkpoint.lit,[0]);assert.equal(checkpoint.checkpoint.origin,'fire');assert.equal(checkpoint.checkpoint.seed,234890);assert.equal(checkpoint.checkpoint.difficulty,.57);
  await page.reload();await canvas.locator('xpath=self::*[@data-ready="true"]').waitFor({timeout:60000});
  await page.getByRole('button',{name:/Continuar · Selva Escura/}).click();
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='play'&&document.querySelector('#scene').dataset.farois==='1');
  // Explicit alternate technical seed is a separate real profile slot.
  await page.goto(origin+'/?backend=webgl2&diagnostics=1&seed=234891');
  await canvas.locator('xpath=self::*[@data-ready="true"]').waitFor({timeout:60000});
  assert.equal(await page.getByRole('button',{name:/Continuar · Selva Escura/}).count(),0);
  await page.getByRole('button',{name:'Iniciar campanha'}).click();
  await page.getByRole('button',{name:'Avançar'}).click();
  await page.getByRole('button',{name:/^Geada/}).click();
  await page.getByRole('dialog',{name:'Selva Escura'}).getByText('Beatriz me pediu que viesse. Para sair da selva, teremos de descer.',{exact:true}).waitFor({timeout:20000});
  await page.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='play');
  const isolated=await page.evaluate(()=>({canonical:JSON.parse(localStorage.getItem('sofia.divina-comedia.selva.profile.v1')),alternate:JSON.parse(localStorage.getItem('sofia.divina-comedia.selva.profile.v1.seed234891'))}));
  assert.deepEqual(isolated.canonical.checkpoint.lit,[0]);assert.equal(isolated.canonical.checkpoint.seed,234890);
  assert.equal(isolated.alternate.checkpoint.seed,234891);assert.equal(isolated.alternate.checkpoint.origin,'ice');
  await page.keyboard.press('Tab');
  await page.getByRole('dialog',{name:'Mapa'}).getByText(/Seed 234891/).waitFor();
  await page.getByRole('button',{name:'Voltar à jornada'}).click();
  // Same persisted canonical campaign, optional real physical world. The
  // diagnostic is not an objective or a static prop: the capsule pushes it.
  await page.goto(origin+'/?backend=webgl2&diagnostics=1&physics=rapier&physics-demo=1');
  await canvas.locator('xpath=self::*[@data-ready="true"]').waitFor({timeout:60000});
  await page.getByRole('button',{name:/Continuar · Selva Escura/}).click();
  await page.waitForFunction(()=>{const d=document.querySelector('#scene').dataset;return d.physics==='rapier'&&d.mode==='play'&&Number(d.physicsTicks)>=60;});
  const beforePhysics=await inspect();
  await page.keyboard.down('w');
  await page.waitForFunction(z=>Number(document.querySelector('#scene').dataset.demoZ)<z-.75,Number(beforePhysics.demoZ),{timeout:15000});
  await page.keyboard.up('w');
  assert.ok(Number((await inspect()).physicsTicks)>Number(beforePhysics.physicsTicks));
  await page.keyboard.press('v');await page.waitForFunction(()=>document.querySelector('#scene').dataset.view==='third');
  await page.keyboard.press('v');await page.waitForFunction(()=>document.querySelector('#scene').dataset.view==='first');
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  if(process.env.SOFIA_SCREENSHOT)await page.screenshot({path:process.env.SOFIA_SCREENSHOT});
  console.log('Sofia · actual built WebGL2 scene, native controls, canonical campaign choice/first farol/checkpoint reload, local assets OK');
}finally{
  await browser?.close();await new Promise(ok=>server.close(ok));
}
