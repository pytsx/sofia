import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeadlessRuntime} from '@sofia/engine';
import {buildLegacySelva,legacySelvaBank,legacySelvaDepth} from '../src/legacy-selva.js';
import {createLegacyWorldPorts} from '../src/legacy-world-ports.js';
import oracle from './fixtures/legacy-selva-ports-oracle.json' with {type:'json'};
test('original bank/depth, dry spawn and analytic disc sight match actual Travessia oracle',()=>{
  const runtime=createHeadlessRuntime(),map=buildLegacySelva(runtime.app);
  try {
    assert.equal(map.legacy.seed,oracle.seed);assert.deepEqual([map.legacy.source.commit,map.legacy.source.tree],[oracle.source.commit,oracle.source.tree]);
    const ports=createLegacyWorldPorts(map);
    assert.ok(oracle.depth.length>=2000&&oracle.sight.length>=2000);
    for(const [x,z,bank,depth,occupy,spawn] of oracle.depth){
      assert.ok(Math.abs(legacySelvaBank(x,z)-bank)<1e-10,'bank '+x+','+z);
      assert.ok(Math.abs(legacySelvaDepth(x,z)-depth)<1e-10,'depth '+x+','+z);
      assert.equal(ports.canOccupy(x,z),occupy,'player radius occupancy '+x+','+z);
      assert.equal(ports.canSpawn(x,z),spawn,'authoritative dry spawn '+x+','+z);
    }
    for(const [ax,az,bx,bz,visible] of oracle.sight){
      assert.equal(ports.canSee({x:ax,y:99,z:az},{x:bx,y:-99,z:bz}),visible,'canonical horizontal sight '+[ax,az,bx,bz]);
    }
    assert.equal(ports.canSpawn(-45.50467725470662,49.53222241997719,.4),true,'dry valley outside river bank');
    assert.equal(ports.canSee({x:-10.279869455844164,z:-49.26637604832649},{x:-16.595485610421747,z:-43.052578897215426}),false,'analytic tangent-adjacent obstacle');
    assert.equal(ports.canSee({x:NaN,z:0},{x:1,z:1}),false);
    assert.throws(()=>createLegacyWorldPorts({...map,depthAt:undefined}),/authoritative river depth/);
  }finally{map.destroy();runtime.dispose();}
});
