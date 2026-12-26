import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadlessRuntime,advanceCharacter,responsiveMovement} from '@sofia/engine';
import {buildForest,forestHeight,forestPathX} from '../src/forest.js';

test('one native scene supports a real continuous descent and return along the physical route',()=>{
  const runtime=createHeadlessRuntime();
  const forest=buildForest(runtime.app);
  try {
    const {entrance,lower}=forest.landmarks;
    const {bounds,colliders,route}=forest;
    const radius=.28;
    const canOccupy=(x,z)=>x>=bounds.minX+.3&&x<=bounds.maxX-.3&&z>=bounds.minZ+.3&&z<=bounds.maxZ-.3&&
      !colliders.some(o=>Math.hypot(x-o.x,z-o.z)<o.radius+radius);
    const start=forest.spawn;
    assert.ok(Math.abs(entrance.y-forestHeight(entrance.x,entrance.z))<1e-9);
    assert.ok(entrance.y-lower.y>10);
    assert.ok(bounds.minZ<lower.z);
    assert.deepEqual(forest.objective,entrance);
    assert.ok(Object.isFrozen(route));
    for(let z=start.z;z>=lower.z;z-=.1){
      assert.ok(canOccupy(forestPathX(z),z),'Entire winding path remains clear');
    }
    // These are steering targets, not teleport operations. Use the existing
    // production movement API, with the same real occupancy and heightAt
    // closures as the game. Walk down and up; every increment is bounded.
    let s={...start,vx:0,vz:0,heading:0},maxGrade=0,steps=0;
    const go=targets=>{
      for(const target of targets){
        let attempts=0;
        while(Math.hypot(s.x-target.x,s.z-target.z)>.16){
          assert.ok(attempts++<800,'Actual character movement stalled');
          const old=s,yaw=Math.atan2(-(target.x-s.x),-(target.z-s.z));
          s=advanceCharacter(s,{forward:1,strafe:0},yaw,1/60,{heightAt:forest.heightAt,canOccupy});
          const dist=Math.hypot(s.x-old.x,s.z-old.z);
          assert.ok(dist<=responsiveMovement.walkSpeed/60+1e-7,'No jump or teleport');
          if(dist>.001)maxGrade=Math.max(maxGrade,Math.abs(s.y-old.y)/dist);
          assert.ok(Math.abs(s.y-forest.heightAt(s.x,s.z))<1e-9);
          assert.ok(canOccupy(s.x,s.z));
          steps++;
        }
      }
    };
    const upper=Array.from({length:Math.floor(start.z-entrance.z)+1},(_,i)=>({x:forestPathX(start.z-i),z:start.z-i}));
    go([...upper,...route]);
    assert.ok(Math.hypot(s.x-lower.x,s.z-lower.z)<=.16);
    assert.ok(s.y<entrance.y-10);
    go([...route].reverse().concat([...upper].reverse()));
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)<=.16);
    assert.ok(Math.abs(s.y-start.y)<.08);
    assert.ok(maxGrade<.58,'Continuous climbable grade');
    console.log('continuous route steps:',steps,'max observed grade:',maxGrade.toFixed(3));
    // Real shaft sides carry continuous obstacle rows, not a portal gate.
    for(const side of [-1,1]){
      const row=[];
      for(let i=0;i<=30;i++){
        const z=-57-35*i/30;
        const wall=colliders.find(c=>Math.abs(c.z-z)<1e-7&&c.radius===1.18&&side*(c.x-forestPathX(z))>3);
        assert.ok(wall,'each physical cave wall cross section has an obstacle');
        assert.equal(canOccupy(wall.x,wall.z),false);row.push(wall);
      }
      for(let i=1;i<row.length;i++)assert.ok(Math.hypot(row[i].x-row[i-1].x,row[i].z-row[i-1].z)<row[i].radius+row[i-1].radius,'continuous wall circles overlap');
    }
    const root=runtime.app.root.findByName('Selva Escura — ambiente');
    assert.ok(root.findByName('Abóbada de pedra — interior').render.meshInstances.length>0);
    assert.ok(root.findByName('Flanco rochoso da descida').render.meshInstances.length>0);
    // The terrain is a single native mesh, sampled with the same height
    // function including the lower chamber (no scene switch or fake stairs).
    const terrain=root.findByName('Solo e caminho sinuoso').render.meshInstances[0].mesh;
    const positions=[];
    terrain.getPositions(positions);
    assert.ok(positions.length>0);
    let foundLower=false;
    for(let i=0;i<positions.length;i+=3){
      assert.ok(Math.abs(positions[i+1]-forestHeight(positions[i],positions[i+2]))<.0001);
      if(positions[i+2]<lower.z&&positions[i+1]<-9)foundLower=true;
    }
    assert.ok(foundLower,'native terrain includes lower tier geometry');
  }finally{
    forest.destroy(); forest.destroy();
    assert.equal(runtime.app.root.children.length,0);
    runtime.dispose();
  }
});
