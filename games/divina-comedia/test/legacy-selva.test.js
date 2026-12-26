import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime,advanceCharacter} from '@sofia/engine';
import {buildLegacySelva,legacySelvaHeight,legacySelvaBed,legacySelvaInfo} from '../src/legacy-selva.js';
import map from '../assets/parity/selva-layout.json' with {type:'json'};
import manifest from '../assets/parity/manifest.json' with {type:'json'};
test('data provenance and 589 height oracle samples exactly match the original Selva map',async()=>{
 assert.equal(manifest.source.commit,'f23870a9f83d2107ed4bb6ed3014bb8753ae3375');
 assert.equal(manifest.source.tree,'93ac049d7f614efd02f914067018a72319b0cbe2');
 assert.equal(map.seed,234890);assert.equal(map.crossing,16);
 for(const file of manifest.files){
  const b=await readFile(new URL('../assets/parity/'+file.file,import.meta.url));
  assert.equal(b.length,file.size);assert.equal(createHash('sha256').update(b).digest('hex'),file.sha256);
 }
 assert.equal(map.heightOracle.length,589);
 for(const [x,z,expected] of map.heightOracle)assert.ok(Math.abs(legacySelvaHeight(x,z)-expected)<1e-10,'original triangulation and bridge support');
 assert.equal(map.scenery.length,252);assert.equal(map.obstacles.length,224);
 assert.deepEqual(map.floraCounts,{wood:194,leaf:159,stone:750,grass:29589,bush:468});
 assert.equal(map.items.length,3);assert.equal(map.spawns.length,4);
 assert.deepEqual([legacySelvaInfo.start.x,legacySelvaInfo.start.z],[0,43]);assert.deepEqual([legacySelvaInfo.exit.x,legacySelvaInfo.exit.z],[0,-43]);
});
test('native PlayCanvas scene retains map height, obstacle circles and actual character crossing',async()=>{
 const rt=createHeadlessRuntime();const world=buildLegacySelva(rt.app);
 try{
  assert.equal(world.diagnostics.terrainVertices,37249);
  assert.equal(world.diagnostics.terrainTriangles,73728);
  assert.equal(world.diagnostics.sceneryCount,252);
  assert.equal(world.colliders.length,224);assert.deepEqual(world.ready instanceof Promise,true);
  assert.deepEqual(await world.ready,[],'Headless skips image decoding, not geometry or occupancy');
  const root=rt.app.root.findByName('Selva Escura — Travessia 234890');
  let triangles=0;
  for(const e of root.children.filter(e=>e.name.startsWith('Relevo original — '))){
   const mesh=e.render.meshInstances[0].mesh,p=[],indices=[];mesh.getPositions(p);mesh.getIndices(indices);
   assert.equal(p.length,37249*3);
   for(let i=0;i<p.length;i+=3)assert.ok(Math.abs(p[i+1]-legacySelvaBed(p[i],p[i+2]))<1e-5);
   triangles+=indices.length/3;
  }
  assert.equal(triangles,73728);
  assert.ok(root.children.some(e=>e.name==='Rio original — margem e profundidade'));
  assert.ok(root.children.some(e=>e.name==='Tabuleiro da ponte'));
  assert.ok(root.children.some(e=>e.name.startsWith('Cidadela')));
  assert.ok(root.children.some(e=>e.name==='Flora wood'&&e.render.meshInstances[0].instancingCount>0));
  const canOccupy=(x,z)=>x>=world.bounds.minX+.3&&x<=world.bounds.maxX-.3&&z>=world.bounds.minZ+.3&&z<=world.bounds.maxZ-.3&&
   !world.colliders.some(o=>(x-o.x)**2+(z-o.z)**2<(o.radius+.28)**2);
  let state={...world.spawn,vx:0,vz:0,heading:0},steps=0,crossed=false,maxStep=0;
  for(const [goal,yaw] of [[world.legacy.exit.z,0],[world.spawn.z,Math.PI]]){
   let attempts=0;
   while(Math.abs(state.z-goal)>.09){
    assert.ok(attempts++<3500,'character does not stall');
    const old=state;
    state=advanceCharacter(state,{forward:1,strafe:0,run:true},yaw,1/60,{heightAt:world.heightAt,canOccupy});
    assert.ok(Math.hypot(state.x-old.x,state.z-old.z)<=7.35/60+1e-7);
    assert.ok(canOccupy(state.x,state.z));assert.ok(Math.abs(state.y-world.heightAt(state.x,state.z))<1e-8);
    maxStep=Math.max(maxStep,Math.abs(state.y-old.y));
    if(Math.abs(state.z-world.legacy.crossing)<.2){crossed=true;assert.ok(state.y>1.3);}
    steps++;
   }
  }
  assert.ok(crossed);assert.ok(Math.abs(state.z-world.spawn.z)<.09);assert.ok(maxStep<.32);
  for(const item of world.legacy.items){assert.ok(canOccupy(item.x,item.z));assert.ok(world.setFarol(item.id,true));}
  assert.ok(root.findByName('Luz do farol 1').enabled);
  assert.ok(world.setFarol(0,false));assert.ok(!root.findByName('Luz do farol 1').enabled);
  world.setStarTaken(true);assert.ok(!root.findByName('Estrela — O primeiro passo').enabled);
  world.update({x:0,z:-43});
  console.log('canonical map native traversal fixed steps:',steps,'max Y step:',maxStep.toFixed(3));
 }finally{world.destroy();world.destroy();assert.equal(rt.app.root.children.length,0);rt.dispose();}
});

test('native map lights remain bounded to original nearest torch budget while anchors stay available',()=>{
 for(const lowQuality of [false,true]){
  const rt=createHeadlessRuntime(),world=buildLegacySelva(rt.app,{lowQuality});
  try{
   const root=rt.app.root.findByName('Selva Escura — Travessia 234890');
   const lights=root.children.filter(e=>/^Tocha -?\d/.test(e.name)&&e.light);
   assert.equal(world.sceneryTorches.length,lights.length);assert.ok(lights.length>=3);
   for(const point of [world.spawn,world.legacy.exit]){
    world.update(point);
    const active=lights.filter(e=>e.enabled);
    const nearest=[...lights].sort((a,b)=>{
      const p=a.getPosition(),q=b.getPosition();
      return (p.x-point.x)**2+(p.z-point.z)**2-((q.x-point.x)**2+(q.z-point.z)**2);
    }).slice(0,lowQuality?2:3);
    assert.equal(active.length,lowQuality?2:3);assert.ok(active.every(e=>nearest.includes(e)));
   }
  }finally{world.destroy();rt.dispose();}
 }
});
