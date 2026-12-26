import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,advanceCharacter} from '@sofia/engine';
import {buildLegacySelva,getLegacySelvaQueries,getLegacySelvaInfo,prepareLegacySelvaSeed,LEGACY_SELVA_SEEDS,legacySelvaInfo,legacySelvaHeight} from '../src/legacy-selva.js';
import {createLegacyWorldPorts} from '../src/legacy-world-ports.js';
import alternative from '../assets/parity/selva-layout-234891.json' with {type:'json'};
import manifest from '../assets/parity/manifest-234891.json' with {type:'json'};
import oracle from './fixtures/legacy-selva-ports-oracle-234891.json' with {type:'json'};
import original from './fixtures/travessia-f23870a9-reference.json' with {type:'json'};
const hash=b=>createHash('sha256').update(b).digest('hex');
test('second baked Selva seed matches independently exported original Travessia geometry and queries without changing baseline',async()=>{
 assert.throws(()=>getLegacySelvaInfo(234891),/Prepare alternate/);
 await Promise.all([prepareLegacySelvaSeed(234891),prepareLegacySelvaSeed(234891)]);
 await assert.rejects(prepareLegacySelvaSeed(234892),/Unsupported Selva seed/);
 const expected=original.maps.find(m=>m.chapter===0&&m.seed===234891),alt=getLegacySelvaQueries(234891),base=getLegacySelvaQueries();
 assert.deepEqual(LEGACY_SELVA_SEEDS,[234890,234891]);
 assert.throws(()=>getLegacySelvaInfo(234892),/Unsupported Selva seed/);
 assert.equal(base.legacy,legacySelvaInfo);assert.equal(base.heightAt,legacySelvaHeight);
 assert.equal(alt.legacy.seed,234891);assert.equal(alt.legacy.crossing,22);assert.equal(base.legacy.crossing,16);
 assert.deepEqual(alt.legacy.items,expected.items);assert.deepEqual(alt.legacy.star,expected.star);assert.deepEqual(alt.legacy.spawns,expected.spawns);
 assert.equal(alternative.scenery.length,expected.sceneryCount);assert.equal(alt.colliders.length,expected.solidCount);
 assert.equal(hash(Buffer.from(alternative.terrain,'base64')),expected.heightGridLEFloat32Sha256);
 assert.equal(manifest.source.tree,original.source.tree);assert.equal(manifest.seed,234891);
 for(const file of manifest.files){
  const b=await readFile(new URL('../assets/parity/'+file.file,import.meta.url));
  assert.equal(b.length,file.size);assert.equal(hash(b),file.sha256);
 }
 for(const [x,z,y] of alternative.heightOracle)assert.ok(Math.abs(alt.heightAt(x,z)-y)<1e-10);
 for(const [z,x] of alternative.pathOracle)assert.ok(Math.abs(alt.pathAt(z)-x)<1e-10);
 const ports=createLegacyWorldPorts(alt);
 for(const [x,z,bank,depth,occupy,spawn] of oracle.depth){
  assert.ok(Math.abs(alt.bankAt(x,z)-bank)<1e-10);
  assert.ok(Math.abs(alt.depthAt(x,z)-depth)<1e-10);
  assert.equal(ports.canOccupy(x,z),occupy);assert.equal(ports.canSpawn(x,z),spawn);
 }
 for(const [ax,az,bx,bz,visible] of oracle.sight)assert.equal(ports.canSee({x:ax,z:az},{x:bx,z:bz}),visible);
 assert.notEqual(base.heightAt(0,22),alt.heightAt(0,22));
 assert.equal(base.heightAt(0,16),1.33);assert.equal(alt.heightAt(0,22),1.33);
});
test('second seed native scene supports actual reversible bridge traversal and all three farol anchors',async()=>{
 await prepareLegacySelvaSeed(234891);
 const rt=createHeadlessRuntime();
 const map=buildLegacySelva(rt.app,{seed:234891});
 try{
  assert.deepEqual(await map.ready,[]);
  const ports=createLegacyWorldPorts(map),root=rt.app.root.findByName('Selva Escura — Travessia 234891');
  assert.ok(root);assert.equal(map.legacy.seed,234891);assert.equal(map.diagnostics.terrainTriangles,73728);
  assert.equal(map.diagnostics.sceneryCount,237);assert.equal(map.colliders.length,212);
  for(const e of root.children.filter(e=>e.name.startsWith('Relevo original — '))){
   const p=[];e.render.meshInstances[0].mesh.getPositions(p);assert.equal(p.length,37249*3);
   for(let i=0;i<p.length;i+=3)assert.ok(Math.abs(p[i+1]-map.bedAt(p[i],p[i+2]))<1e-5);
  }
  let state={...map.spawn,vx:0,vz:0,heading:0},steps=0,crossed=0,maxStep=0;
  for(const [z,yaw] of [[map.legacy.exit.z,0],[map.spawn.z,Math.PI]]){
   let attempts=0;
   while(Math.abs(state.z-z)>.09){
    assert.ok(attempts++<3500);
    const old=state;
    state=advanceCharacter(state,{forward:1,strafe:0,run:true},yaw,1/60,ports);
    assert.ok(ports.canOccupy(state.x,state.z));assert.ok(Math.abs(state.y-map.heightAt(state.x,state.z))<1e-8);
    maxStep=Math.max(maxStep,Math.abs(state.y-old.y));steps++;
    if(Math.abs(state.z-map.legacy.crossing)<.2){crossed++;assert.ok(state.y>1.3);}
   }
  }
  assert.ok(crossed>0&&maxStep<.32);
  for(const item of map.legacy.items){assert.ok(ports.canOccupy(item.x,item.z));assert.ok(map.setFarol(item.id,true));}
  assert.ok(root.findByName('Luz do farol 3').enabled);map.setStarTaken(true);
  assert.ok(!root.findByName('Estrela — O primeiro passo').enabled);
  console.log('alternate native bridge round trip:',{steps,maxStep,crossed});
 }finally{map.destroy();assert.equal(rt.app.root.children.length,0);rt.dispose();}
});
