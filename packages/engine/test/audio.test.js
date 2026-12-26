import test from 'node:test';
import assert from 'node:assert/strict';
import {Entity,SoundSlot,Asset,Sound} from 'playcanvas';
import {createHeadlessRuntime,createAudioMixer,validateAudioAtlas} from '../src/index.js';
const assets={a:'/unused.mp3'},cues={
  main:{asset:'a',bus:'music',offset:0,volume:.67,loop:true},
  voice:{asset:'a',bus:'voice',offset:1,duration:2,volume:1},
  slash:{asset:'a',bus:'effect',offset:4,duration:.5,volume:.6}
};
test('Audio atlas rejects invalid or unbounded controls rather than inventing a resource',()=>{
  assert.equal(validateAudioAtlas(assets,cues).slash.offset,4);
  for(const patch of [{asset:'foreign'},{offset:-1},{duration:0},{duration:Infinity},{loop:true},{bus:'other'},{volume:2}]){
    assert.throws(()=>validateAudioAtlas(assets,{bad:{...cues.slash,...patch}}),TypeError);
  }
});
test('actual native PlayCanvas component and slots exist; no audio context in Node is a harmless unavailable backend',async()=>{
  const rt=createHeadlessRuntime(),app=rt.app;
  const camera=new Entity('test camera');app.root.addChild(camera);
  camera.addComponent('camera');
  const before=app.assets.list().length;
  const mixer=createAudioMixer({app,camera,assets,cues,maxEffects:3});
  try{
    assert.ok(app.soundManager);
    assert.ok(app.systems.sound&&app.systems.audiolistener&&app.systems.particlesystem);
    assert.ok(camera.audiolistener);
    const root=app.root.findByName('Audio mixer'),entity=root.findByName('Music');
    // Metadata-only Sound resource: inspect native SoundSlot ranges without
    // a fake AudioContext or claiming that Node decoded/played the MP3.
    const asset=new Asset('fixture audio','audio');asset.resource=new Sound({duration:10});app.assets.add(asset);
    const slot=entity.sound.addSlot('atlas-proof',{asset:asset.id,startTime:1,duration:2,volume:.6,autoPlay:false});
    assert.ok(slot instanceof SoundSlot);
    assert.equal(slot.startTime,1);assert.equal(slot.duration,2);assert.equal(slot.volume,.6);assert.equal(slot.autoPlay,false);
    entity.sound.removeSlot('atlas-proof');app.assets.remove(asset);
    assert.equal(root.children.length,5,'two dedicated buses and bounded effect pool');
    assert.equal(mixer.setMusic('main'),true);assert.equal(mixer.say('voice'),true);
    assert.equal(mixer.effect('slash'),false);
    assert.equal(app.assets.list().length,before,'no load before user gesture');
    assert.equal(await mixer.start(),false,'no AudioContext in this headless environment');
    assert.deepEqual(mixer.diagnostics().loaded,[]);
    assert.equal(mixer.setMusic('voice'),false);
    assert.deepEqual(mixer.setVolumes({master:0,music:5,voices:-1,effects:.5}),{master:0,music:1,voices:0,effects:.5});
    mixer.pause();assert.equal(mixer.diagnostics().paused,true);
    mixer.pause(false);assert.equal(mixer.diagnostics().paused,false);
  }finally{mixer.dispose();mixer.dispose();}
  assert.equal(camera.audiolistener,undefined);
  assert.equal(app.root.findByName('Audio mixer'),null);
  assert.equal(await mixer.start(),false);
  rt.dispose();
});
