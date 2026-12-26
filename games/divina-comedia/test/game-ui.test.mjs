import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,parseProfile,profileStore,STORAGE_KEY,storageKeyForSeed,GIFTS} from '../src/ui/profile.js';
import {projectGameSnapshot} from '../src/ui/game-ui.js';
const fakeStorage=()=>{const entries=new Map();return {entries,getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};};
test('native snapshot is projected without granting sealed slots or changing engine state',()=>{
  const s={mode:'play',player:{hp:73.4,max:100,mana:43,energy:12,activeSlot:'ice'},slots:[{id:'sword',rank:1,available:true,cooldown:0,cost:0},{id:'ice',rank:1,available:true,cooldown:3.2,cost:29},{id:'fire',rank:0,available:false},{id:'invalid',rank:3,available:true}],mission:{title:'Acenda o farol',distance:8.25,nearby:{kind:'guide',id:null,label:'Conversar com Virgílio'},finished:false}};
  const before=structuredClone(s);const v=projectGameSnapshot(s,{firstPerson:true,locked:true,subtitle:{who:'Virgílio',line:'Acenda o farol.'}});
  assert.equal(v.hp.value,74);assert.equal(v.mana.value,43);assert.equal(v.energy.value,12);assert.equal(v.equipped,'ice');assert.deepEqual(v.slots.map(x=>x.id),['sword','ice']);assert.equal(v.slots[1].cooldown,3.2);assert.equal(v.distance,9);assert.equal(v.interact,'Conversar com Virgílio');assert.equal(v.subtitle.line,'Acenda o farol.');assert.equal(v.firstPerson,true);assert.deepEqual(s,before);
});
test('malformed and non-finite telemetry is not rendered as resources or CSS',()=>{
  const v=projectGameSnapshot({player:{hp:Infinity,max:0,mana:-80,energy:1000,activeSlot:'fire'},slots:[{id:'fire',available:false,rank:1},{id:'constructor',available:true,rank:3}],mission:{distance:NaN,title:'<script>bad</script>'}});
  assert.deepEqual(v.hp,{value:0,max:1});assert.equal(v.mana.value,0);assert.equal(v.energy.value,100);assert.equal(v.equipped,null);assert.equal(v.distance,null);assert.equal(v.objective,'<script>bad</script>','literal text, never interpreted by projection');
});
test('versioned Sofia namespace does not import or overwrite the old game',()=>{
 const storage=fakeStorage();storage.entries.set('comedia.1.campanha.dante','old');const store=profileStore(storage,{validateCheckpoint:v=>v?.version===1&&v?.stage==='farol'?{version:1,stage:'farol'}:null});
 const profile=createProfile({name:'  Dántè <x> ',origin:'ice'});assert.equal(profile.name,'Dántè x');assert.equal(store.write(profile,{version:1,stage:'farol'}),true);assert.deepEqual(store.read(),{profile,checkpoint:{version:1,stage:'farol'}});assert.equal(storage.entries.get('comedia.1.campanha.dante'),'old');assert.deepEqual([...storage.entries.keys()],['comedia.1.campanha.dante',STORAGE_KEY+'.profiles.v1',STORAGE_KEY]);
});
test('corrupt, unsupported or hostile storage stays unavailable; write failures never claim save',()=>{
 const storage=fakeStorage();const store=profileStore(storage);const p=createProfile();assert.equal(store.write(p,{unknown:true}),false);assert.equal(store.read(),null);assert.equal(store.write(p),true);assert.deepEqual(store.read(),{profile:p,checkpoint:null});storage.entries.delete(STORAGE_KEY+'.profiles.v1');storage.entries.set(STORAGE_KEY,'{"version":2,"profile":{}}');assert.equal(store.read(),null);storage.entries.set(STORAGE_KEY,'['+'0,'.repeat(40000)+']');assert.equal(store.read(),null);assert.equal(profileStore({getItem(){throw Error('blocked')},setItem(){throw Error('quota')}}).write(p),false);assert.equal(parseProfile({...p,origin:'heal'}),null);assert.equal(parseProfile({...p,extra:true}),null);assert.equal(GIFTS.fire.name,'Brasa');
});
test('HUD directional marker and focused health are strictly projected from native snapshot',()=>{
 const v=projectGameSnapshot({mode:'play',player:{hp:80},mission:{completed:1,nearby:{kind:'farol',label:'Use Brasa'}},focusedEnemy:{kind:'onça',hp:34,max:56}}, {marker:{x:97,y:45,glyph:'›',distance:12},hurt:.45});
 assert.equal(v.interactKey,false);assert.deepEqual(v.marker,{x:97,y:45,glyph:'›',distance:12});
 assert.deepEqual(v.focusedEnemy,{name:'onça',health:{value:34,max:56}});assert.equal(v.hurt,.45);
 const invalid=projectGameSnapshot({focusedEnemy:{kind:'onça',hp:NaN,max:56}}, {marker:{x:NaN,y:45,glyph:'›',distance:12},hurt:Infinity});
 assert.equal(invalid.marker,null);assert.equal(invalid.focusedEnemy,null);assert.equal(invalid.hurt,0);
});

test('two published seeds use isolated profile slots; canonical keeps original namespace',()=>{
 const storage=fakeStorage(),p=createProfile({name:'Dante'});
 const validator=seed=>raw=>raw?.seed===seed?raw:null;
 const can=profileStore(storage,{seed:234890,validateCheckpoint:validator(234890)}),alt=profileStore(storage,{seed:234891,validateCheckpoint:validator(234891)});
 assert.equal(storageKeyForSeed(),STORAGE_KEY);assert.equal(can.write(p,{seed:234890,lit:[0]}),true);assert.equal(alt.read(),null);
 assert.equal(alt.write(p,{seed:234891,lit:[]}),true);assert.deepEqual(can.read().checkpoint.lit,[0]);assert.deepEqual(alt.read().checkpoint.lit,[]);
 assert.equal(alt.write(p,{seed:234890}),false);assert.throws(()=>profileStore(storage,{seed:7}),RangeError);
});

test('named profiles migrate the prior single slot without overwriting a different pilgrim',()=>{
 const storage=fakeStorage(),p=createProfile({name:'Dante'}),q=createProfile({name:'Beatriz',origin:'ice'});
 const validator=v=>v?.seed===234890?v:null;
 storage.setItem(STORAGE_KEY,JSON.stringify({version:1,profile:p,checkpoint:{seed:234890,lit:[0]}}));
 const store=profileStore(storage,{validateCheckpoint:validator});
 assert.equal(store.read().profile.name,'Dante');assert.equal(store.write(q,{seed:234890,lit:[]}),true);
 assert.deepEqual(store.list().map(e=>e.profile.name),['Beatriz','Dante']);
 assert.deepEqual(store.read('dante').checkpoint.lit,[0]);assert.equal(store.read().profile.name,'Beatriz');
 assert.equal(store.write(createProfile({name:'DANTE'}),{seed:234890,lit:[0,1]}),true);
 assert.equal(store.list().length,2);assert.equal(store.read('Beatriz').profile.origin,'ice');
 const before=storage.getItem(STORAGE_KEY+'.profiles.v1');
 storage.setItem(STORAGE_KEY+'.profiles.v1','{broken');
 assert.equal(store.write(p,{seed:234890,lit:[]}),false);assert.equal(storage.getItem(STORAGE_KEY+'.profiles.v1'),'{broken');
 storage.setItem(STORAGE_KEY+'.profiles.v1',before);assert.deepEqual(store.read('dante').checkpoint.lit,[0,1]);
});
