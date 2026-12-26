import test from 'node:test';import assert from 'node:assert/strict';import {createHeadlessRuntime} from '@sofia/engine';import {Entity} from '@sofia/engine/playcanvas';import {missionMarker} from '../src/ui/hud-projection.js';
test('actual native camera projects mission marker with side arrow and near hiding',()=>{
 const r=createHeadlessRuntime();try{
  const c=new Entity('camera');c.addComponent('camera',{fov:73});r.app.root.addChild(c);c.setPosition(0,1.67,0);c.lookAt(0,1.67,-1);
  const front=missionMarker(c,{target:{x:0,y:0,z:-20},distance:20,stage:'farol'},1280,800);
  assert.equal(front.glyph,'◇');assert.ok(Math.abs(front.x-50)<1e-6);
  const side=missionMarker(c,{target:{x:-20,y:0,z:5},distance:20,stage:'farol'},1280,800);assert.equal(side.glyph,'‹');assert.ok(side.x<20);
  assert.equal(missionMarker(c,{target:{x:0,y:0,z:-1},distance:1,stage:'farol'},1280,800),null);
 }finally{r.dispose();}
});
