import {GIFTS} from './profile.js';
const finite=(value,min,max)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):min;
const line=(value,max=320)=>typeof value==='string'?value.slice(0,max):'';
/** Only a projection of an authoritative snapshot. Rendering never spends mana, grants gifts or advances progress. */
export function projectHUD(state={}){
  const resource=(value,max)=>{max=finite(max,1,10000);return {value:Math.ceil(finite(value,0,max)),max};};
  const slots=Array.isArray(state.slots)?state.slots.filter((slot,index,all)=>slot&&Object.hasOwn(GIFTS,slot.id)&&all.findIndex(s=>s?.id===slot.id)===index).map(slot=>({id:slot.id,...GIFTS[slot.id],rank:Math.floor(finite(slot.rank,0,3)),cooldown:finite(slot.cooldown,0,3600),cost:finite(slot.cost,0,10000)})).filter(s=>s.rank>0):[];
  return {
    hp:resource(state.hp,state.maxHp??100),mana:resource(state.mana,state.maxMana??100),energy:resource(state.energy,state.maxEnergy??100),
    slots,equipped:slots.some(s=>s.id===state.equipped)?state.equipped:null,
    title:line(state.title)||'Selva Escura',objective:line(state.objective),distance:Number.isFinite(state.distance)&&state.distance>=0?Math.ceil(state.distance):null,
    interact:line(state.interact),interactKey:state.interactKey!==false,
    marker:state.marker&&[state.marker.x,state.marker.y,state.marker.distance].every(Number.isFinite)&&['◇','‹','›'].includes(state.marker.glyph)?
      {x:finite(state.marker.x,0,100),y:finite(state.marker.y,0,100),distance:Math.max(0,Math.round(state.marker.distance)),glyph:state.marker.glyph}:null,
    focusedEnemy:state.focusedEnemy&&typeof state.focusedEnemy.kind==='string'&&Number.isFinite(state.focusedEnemy.hp)&&state.focusedEnemy.hp>0&&Number.isFinite(state.focusedEnemy.max)&&state.focusedEnemy.max>0?
      {name:line(state.focusedEnemy.kind,80),health:resource(state.focusedEnemy.hp,state.focusedEnemy.max)}:null,
    hurt:finite(state.hurt,0,.92),firstPerson:state.firstPerson===true,locked:state.locked===true,
    subtitle:state.subtitle?{who:line(state.subtitle.who,80),line:line(state.subtitle.line,650)}:null,
    notice:line(state.notice),completed:state.completed===true,
    dialogue:state.dialogue?{who:line(state.dialogue.who,80),line:line(state.dialogue.line,650),answers:Array.isArray(state.dialogue.answers)?state.dialogue.answers.filter(a=>a&&typeof a.id==='string'&&a.id.length<=64).slice(0,6).map(a=>({id:a.id,label:line(a.label,160)})):[]}:null
  };
}
