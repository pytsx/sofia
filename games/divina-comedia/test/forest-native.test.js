import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createHeadlessRuntime} from '@sofia/engine';
import {buildForest,forestHeight} from '../src/forest.js';

test('original native PlayCanvas forest builds, has a navigable path and cleans up',async()=>{
  const runtime=createHeadlessRuntime();
  try{
    const forest=buildForest(runtime.app);
    await forest.ready;
    assert.equal(forest.colliders.length,712);
    assert.equal(forest.spawn.y,forestHeight(forest.spawn.x,forest.spawn.z));
    assert.ok(forest.objective.z<0);
    let min=Infinity;
    for(let z=25;z>=-46.5;z-=.1){
      const x=3.7*Math.sin((z-25)*.068)+2.2*Math.sin((z-25)*.132);
      min=Math.min(min,...forest.colliders.map(c=>Math.hypot(c.x-x,c.z-z)-c.radius));
    }
    assert.ok(min>.45,'Path must be wide enough for the player');
    forest.destroy();forest.destroy();
    assert.equal(runtime.app.root.children.length,0);
  }finally{runtime.dispose();}
});
test('all four original forest material maps match the CC0 source manifest',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../assets/forest/sources.json',import.meta.url),'utf8'));
  assert.equal(manifest.length,4);
  for(const record of manifest){
    const bytes=await readFile(new URL('../assets/forest/'+record.file,import.meta.url));
    assert.equal(record.license,'CC0-1.0');assert.equal(bytes.length,record.size);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),record.sha256);
  }
});
