import test from 'node:test';
import assert from 'node:assert/strict';
import {emptySelvaStats,validateSelvaStats,selvaMemory,selvaDialogue,SELVA_DIALOGUE_TOPICS,SELVA_RECORDINGS,SELVA_SCENES,SELVA_TORCH_LINES,SELVA_STAR_TITLE} from '../src/selva-narrative.js';
import {createSelvaGame,validateSelvaCheckpoint} from '../src/selva-game.js';
import fixture from './fixtures/travessia-f23870a9-reference.json' with {type:'json'};

const dt=1/60;
const context={name:'Dante',origin:'ice',starTaken:false,stats:emptySelvaStats()};
test('source chapter zero dialogue has five ordinary questions, exact text and no moral decision',()=>{
  const d=selvaDialogue(context);
  assert.equal(d.who,'Virgílio');
  assert.equal(d.line,'Dante, quando chamei por você, dois responderam. Acenda o farol. Quero ver quantas sombras você projeta.');
  assert.deepEqual(d.answers,[
    {id:'count',label:'Quantas sombras derrotei?'},
    {id:'style',label:'Como tenho lutado?'},
    {id:'past',label:'O que você recorda de mim?'},
    {id:'star',label:'As estrelas perdidas'},
    {id:'lore',label:'Que lugar é este?'}
  ]);
  for(const answer of d.answers)assert.deepEqual(Object.keys(answer),['id','label']);
  const expected=[
    'Dante, você ainda não derrotou nenhuma sombra. Eu me lembro de cada passo.',
    'Dante, a lâmina está limpa. Experimente o dom de Geada.',
    'Dante, é a sua primeira travessia. Preste atenção em quem chama por você.',
    'Dante, a leste, entre as árvores, procure a luz que não vem das tochas.',
    'Uma loba, um leão e uma onça fecham a subida. O poeta enviado por Beatriz conhece outra via.'
  ];
  assert.deepEqual(SELVA_DIALOGUE_TOPICS.map(t=>selvaDialogue(context,t.id).line),expected);
  assert.equal(selvaDialogue(context,'choice-1'),null);
  const updated={...context,name:'Beatriz',starTaken:true,stats:{kills:1,assists:2,deaths:1,blades:1,spells:3,parries:4}};
  assert.equal(selvaMemory(updated,'count'),'Beatriz, você derrotou 1 sombra. Eu vi seus aliados vencerem mais 2.');
  assert.equal(selvaMemory(updated,'style'),'Beatriz, você prefere a magia. Foram 1 golpe e 3 feitiços.');
  assert.equal(selvaMemory(updated,'past'),'Beatriz, você já voltou da morte 1 vez. O que ainda procura?');
  assert.equal(selvaMemory(updated,'star'),'Beatriz, você resgatou 1 estrela. Ainda faltam 7.');
  assert.equal(selvaMemory(updated,'arrival'),'Beatriz, você voltou. Desta vez estamos juntos.');
  assert.equal(selvaMemory({...updated,stats:{...updated.stats,blades:3}},'style'),'Beatriz, você prefere a espada. Foram 3 golpes e 3 feitiços.');
  assert.equal(selvaMemory({...updated,stats:{...updated.stats,kills:2,deaths:2}},'past'),'Beatriz, você já voltou da morte 2 vezes. O que ainda procura?');
});
test('original scene sequence uses only original recording keys/times and exact textual farol beats',()=>{
  assert.deepEqual(SELVA_SCENES.intro.map(s=>[s.id,s.who,s.offset,s.duration]),[['v0','Virgílio',.95,5.05],['v1','Virgílio',6,6]]);
  assert.deepEqual(SELVA_SCENES.outro.map(s=>[s.id,s.who,s.offset,s.duration]),[['b6','Beatriz',35,4]]);
  assert.equal(SELVA_RECORDINGS.b6.line,'Respire. Agora você pode voltar.');
  assert.deepEqual(SELVA_TORCH_LINES,[
    'Um farol ardeu antes que você chegasse. O Eco conhece o caminho.',
    'Ele deixou pegadas na cinza. São do tamanho das suas.',
    'Três fogos. Quatro sombras. Vamos ao rio.'
  ]);
  assert.equal(SELVA_STAR_TITLE,'O primeiro passo');
});
const map=fixture.maps.find(m=>m.chapter===0&&m.seed===234890);
const flat=p=>({...p,y:0});
const legacy={...map,start:flat(map.start),exit:flat(map.exit),items:map.items.map(flat),star:flat(map.star)};
const game=()=>createSelvaGame({legacy,heightAt:()=>0,canOccupy:()=>true,canSee:()=>true,canSpawn:()=>false,playerName:'Lia'});
test('real game guide interaction freezes simulation, questions reflect observed state, no choice/reward mutation',()=>{
  const g=game();assert.ok(g.chooseGift('ice'));
  for(let i=0;i<14;i++)g.step(dt,{position:legacy.start});
  assert.ok(g.drainEvents().some(e=>e.type==='dialogue'&&e.message.startsWith('Lia, quando chamei')));
  const guide=g.snapshot().guide;
  const position={x:guide.x,y:guide.y,z:guide.z+1.5};
  g.step(dt,{position,yaw:0,interactPressed:true});
  assert.equal(g.snapshot().mode,'talk');
  assert.equal(g.snapshot().dialogue.answers.length,5);
  assert.equal(g.snapshot().dialogue.who,'Virgílio');
  const before=g.save(),time=g.snapshot().time;
  assert.equal(g.answer('choice-1'),false);
  for(const topic of SELVA_DIALOGUE_TOPICS){
    assert.ok(g.answer(topic.id));
    assert.equal(g.snapshot().dialogue.line,selvaMemory({name:'Lia',origin:'ice',stats:before.stats},topic.id));
    assert.equal(g.snapshot().dialogue.answers.length,5);
  }
  for(let i=0;i<60;i++)g.step(dt,{position:legacy.exit,interactPressed:true,primaryPressed:true});
  assert.deepEqual(g.save(),before);
  assert.equal(g.snapshot().time,time);
  assert.deepEqual(g.snapshot().player.position,position);
  assert.equal(g.selectSlot('ice'),false);
  assert.equal(g.endDialogue(),true);assert.equal(g.endDialogue(),false);
  assert.equal(g.snapshot().dialogue,null);
  assert.equal(g.snapshot().mode,'play');
  g.step(dt,{position:legacy.start,primaryPressed:true});
  assert.equal(g.snapshot().stats.blades,1,'only accepted actual swings count');
  g.step(dt,{position:legacy.start,primaryPressed:true});
  assert.equal(g.snapshot().stats.blades,1,'cooldown rejection adds no swing');
  g.selectSlot('ice');g.step(dt,{position:legacy.start,primaryPressed:true});
  assert.equal(g.snapshot().stats.spells,1);
  const cast=g.drainEvents().filter(e=>e.type==='cast');assert.equal(cast.length,1);
  g.step(dt,{position:legacy.start,primaryPressed:true});
  assert.equal(g.snapshot().stats.spells,1,'cooldown rejection adds no spell');
  // Unit-level game position input tests the authentic star interaction;
  // native walking/combat is asserted separately by six campaign replays.
  g.step(dt,{position:legacy.star,yaw:0,interactPressed:true});
  assert.ok(g.save().starTaken);assert.equal(g.save().memories,1);
  assert.ok(g.drainEvents().some(e=>e.type==='toast'&&e.message.includes(SELVA_STAR_TITLE)));
  assert.ok(g.snapshot().player.max===104);
  assert.deepEqual(validateSelvaCheckpoint(g.save(),legacy),g.save());
  const saved=g.save();g.restart();assert.deepEqual(g.snapshot().stats,saved.stats);
  const {stats,...old}=saved;
  assert.deepEqual(validateSelvaCheckpoint(old,legacy).stats,emptySelvaStats());
  for(const invalid of [null,{}, {...stats,extra:1},{...stats,kills:-1},{...stats,deaths:1.5},{...stats,assists:Infinity},{...stats,spells:'1'}]){
    assert.equal(validateSelvaStats(invalid),null);
    assert.equal(validateSelvaCheckpoint({...saved,stats:invalid},legacy),null);
  }
});
