// Selva-only authored narrative from Travessia f23870a9 (memoria.js,
// falas.js, provas.js, mundo.js, main.js). No runtime engine dependencies.
import {REFERENCE_GIFTS,REFERENCE_NAMES,REFERENCE_REGIONS,REFERENCE_STARS} from './legacy-reference.js';
export const SELVA_NARRATIVE_SOURCE='f23870a9f83d2107ed4bb6ed3014bb8753ae3375';
export const SELVA_STATS_KEYS=Object.freeze(['kills','assists','deaths','blades','spells','parries']);
export const emptySelvaStats=()=>Object.fromEntries(SELVA_STATS_KEYS.map(key=>[key,0]));
export function validateSelvaStats(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==SELVA_STATS_KEYS.length
    ||SELVA_STATS_KEYS.some(key=>!Object.hasOwn(raw,key)||!Number.isSafeInteger(raw[key])||raw[key]<0))return null;
  return Object.fromEntries(SELVA_STATS_KEYS.map(key=>[key,raw[key]]));
}
export const cleanSelvaName=value=>typeof value==='string'
  ?value.normalize('NFC').replace(/[^\p{L}\p{M}0-9 ’'-]/gu,'').trim().replace(/ +/g,' ').slice(0,22)||'Dante'
  :'Dante';
const count=(n,one,many)=>n+' '+(n===1?one:many);
const total=s=>s.kills===0?'Você ainda não derrotou nenhuma sombra.':'Você derrotou '+count(s.kills,'sombra','sombras')+'.';
export const selvaStyle=s=>s.spells>s.blades?'magia':'espada';
export const SELVA_TORCH_LINES=Object.freeze([
  'Um farol ardeu antes que você chegasse. O Eco conhece o caminho.',
  'Ele deixou pegadas na cinza. São do tamanho das suas.',
  'Três fogos. Quatro sombras. Vamos ao rio.'
]);
const voice=(id,who,asset,offset,duration,line)=>Object.freeze({id,who,asset,offset,duration,line});
export const SELVA_RECORDINGS=Object.freeze({
  v0:voice('v0',REFERENCE_NAMES[0],'virgilio',.95,5.05,'Não suba a colina. Há três feras entre você e o sol.'),
  v1:voice('v1',REFERENCE_NAMES[0],'virgilio',6,6,'Beatriz me pediu que viesse. Para sair da selva, teremos de descer.'),
  v11:voice('v11',REFERENCE_NAMES[0],'virgilio',63,3,'Cuidado! À sua esquerda!'),
  v12:voice('v12',REFERENCE_NAMES[0],'virgilio',66,3,'Agora! Ele baixou a guarda.'),
  v13:voice('v13',REFERENCE_NAMES[0],'virgilio',69,4,'Chegue perto. Deixe que eu cuide desse ferimento.'),
  // Preserved original recording metadata. These three are NOT fabricated
  // campaign triggers; the Selva campaign does not reach them in source.
  v14:voice('v14',REFERENCE_NAMES[0],'virgilio',73,4,'Fique atrás de mim. Eu seguro os outros.'),
  v15:voice('v15',REFERENCE_NAMES[0],'virgilio',77,4,'O caminho está livre. Vamos.'),
  v16:voice('v16',REFERENCE_NAMES[0],'virgilio',81,4,'Você ainda respira. É assim que sei quem é.'),
  b6:voice('b6',REFERENCE_NAMES[1],'beatriz',35,4,'Respire. Agora você pode voltar.')
});
export const SELVA_SCENES=Object.freeze({
  intro:Object.freeze(REFERENCE_REGIONS[0].scene.map(id=>SELVA_RECORDINGS[id])),
  // main.js cinema(exit): chapter indexes other than 4 use b6, including 0.
  outro:Object.freeze([SELVA_RECORDINGS.b6])
});
export const SELVA_DIALOGUE_TOPICS=Object.freeze([
  Object.freeze({id:'count',label:'Quantas sombras derrotei?'}),
  Object.freeze({id:'style',label:'Como tenho lutado?'}),
  Object.freeze({id:'past',label:'O que você recorda de mim?'}),
  Object.freeze({id:'star',label:'As estrelas perdidas'}),
  Object.freeze({id:'lore',label:'Que lugar é este?'})
]);
/** The original chapter-0 memories are generated only from observed/persisted
 * stats and star state. No moral decisions exist until the second chapter. */
export function selvaMemory({name,origin,starTaken=false,stats=emptySelvaStats()},topic){
  const s=validateSelvaStats(stats);
  if(!s)throw TypeError('Invalid Selva narrative counters');
  const address=cleanSelvaName(name)+', ';
  switch(topic){
    case 'count':return address+total(s).replace(/^V/,'v')+' '+(s.assists?'Eu vi seus aliados vencerem mais '+s.assists+'.':'Eu me lembro de cada passo.');
    case 'style':return !s.spells&&!s.blades
      ?address+'a lâmina está limpa. Experimente o dom de '+(Object.hasOwn(REFERENCE_GIFTS,origin)?REFERENCE_GIFTS[origin].name:'Brasa')+'.'
      :address+'você prefere a '+selvaStyle(s)+'. Foram '+count(s.blades,'golpe','golpes')+' e '+count(s.spells,'feitiço','feitiços')+'.';
    case 'past':return address+(s.deaths?'você já voltou da morte '+count(s.deaths,'vez','vezes')+'. O que ainda procura?':'é a sua primeira travessia. Preste atenção em quem chama por você.');
    case 'star':return address+(starTaken?'você resgatou 1 estrela. Ainda faltam 7.':REFERENCE_STARS[0][3].replace(/^./,c=>c.toLowerCase()));
    case 'arrival':return address+(s.deaths?'você voltou. Desta vez estamos juntos.':'quando chamei por você, dois responderam. Acenda o farol. Quero ver quantas sombras você projeta.');
    case 'lore':return REFERENCE_REGIONS[0].lore;
    default:return null;
  }
}
export function selvaDialogue(context,topic='arrival'){
  const line=selvaMemory(context,topic);
  if(line===null)return null;
  return {who:REFERENCE_NAMES[0],line,answers:SELVA_DIALOGUE_TOPICS.map(a=>({...a}))};
}
export const SELVA_STAR_TITLE=REFERENCE_STARS[0][2];
export const SELVA_QUIET_SECONDS=Object.freeze({normal:7,forced:5.4,conversationEnd:2.6,arrival:.22});
