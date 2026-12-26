import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {SELVA_AUDIO_CUES,selvaCueForEvent,selectSelvaVoice} from '../src/selva-audio.js';

test('only exact original source audio bytes and bounded original atlas ranges',async()=>{
  const files={
    beatriz:['d5579667c58957839f4fea0ce58abddc8d7ab514b98121ed2ac00aaa50402f30',60.048],
    eco:['cb0cce2ef0b5df3aa31d20af594b9fd245a742c4ff3ce06d06d9684f872fc332',46.027755],
    efeitos:['8e316eff3d1e296956226b43b8553ff2914ef133139220c6004d3d65ad34cc9d',24.048],
    tema:['db391f94173bb11dd4aaac88c4a412402d48467b874e3a98c6613c6e6b7d8fde',64.026122],
    virgilio:['f8c51432d6a5c3d0999d57cd3f41832f1729a20e2d9fe6176984ce678e1ba262',85.068],
  };
  for(const [id,[hash]] of Object.entries(files)){
    const bytes=await readFile(new URL('../public/assets/audio/'+id+'.mp3',import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
  }
  for(const [id,cue] of Object.entries(SELVA_AUDIO_CUES)){
    assert.ok(files[cue.asset],'local authorized source: '+id);
    if(cue.duration!=null)assert.ok(cue.offset+cue.duration<=files[cue.asset][1]);
  }
  assert.deepEqual(SELVA_AUDIO_CUES.slash,{asset:'efeitos',bus:'effect',offset:.61,duration:.82,volume:.56});
  assert.equal(SELVA_AUDIO_CUES.combat.volume,.34);
  assert.equal(SELVA_AUDIO_CUES.v1.duration,6);
});
test('event routing follows actual game semantics and does not substitute an unrelated recorded line',()=>{
  assert.equal(selvaCueForEvent({type:'attack',id:'player'}),'slash');
  assert.equal(selvaCueForEvent({type:'phase',phase:2}),'roar');
  assert.equal(selvaCueForEvent({type:'damage',id:'player'}),'hurt');
  assert.equal(selvaCueForEvent({type:'damage',id:3}),'hit');
  assert.equal(selvaCueForEvent({type:'cast',id:'ice'}),'ice');
  assert.equal(selvaCueForEvent({type:'nova',id:'ice'}),null);
  assert.equal(selvaCueForEvent({type:'farol'}),'bell');
  assert.equal(selvaCueForEvent({type:'complete'}),'gate');
  assert.equal(selvaCueForEvent({type:'save'}),null);
  for(const id of ['v0','v1','v11','v12','v13','v14','v15','v16']){
    assert.equal(selectSelvaVoice('Virgílio',SELVA_AUDIO_CUES[id].line),id);
    assert.equal(selectSelvaVoice('Beatriz',SELVA_AUDIO_CUES[id].line),null);
  }
  assert.equal(selectSelvaVoice('Virgílio','Uma fera fechou o caminho.'),null);
  assert.equal(selectSelvaVoice('Beatriz',SELVA_AUDIO_CUES.b6.line),'b6');
  assert.equal(selectSelvaVoice('Virgílio',SELVA_AUDIO_CUES.b6.line),null);
});
