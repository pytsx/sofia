import {GIFTS,STARTERS,createProfile,profileStore,DIFFICULTY_OPTIONS} from './profile.js';
import {projectHUD} from './hud-state.js';
import {giftIcon} from './icons.js';
import {createSelvaChart} from './selva-chart.js';
import {REFERENCE_REGIONS} from '../legacy-reference.js';
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
/** Map the Selva game contract; only the runtime owns effects or progress. */
export function projectGameSnapshot(s={},view={}){
  const p=s.player??{},m=s.mission??{};
  return projectHUD({hp:p.hp,maxHp:p.max,mana:p.mana,energy:p.energy,slots:s.slots?.filter(x=>x.available),equipped:p.activeSlot,title:'Selva Escura',objective:m.title,distance:m.distance,interact:m.nearby?.label??view.interact,interactKey:!(m.nearby?.kind==='farol'&&m.completed>0),marker:view.marker,focusedEnemy:s.focusedEnemy,hurt:view.hurt,completed:m.finished,firstPerson:view.firstPerson,locked:view.locked,subtitle:view.subtitle,notice:view.notice,dialogue:s.dialogue??view.dialogue});
}
export function createGameUI({root,callbacks={},storage,validateCheckpoint=()=>null,map=null}={}){
  if(!root?.ownerDocument)throw new TypeError('Game UI root required');
  const doc=root.ownerDocument,store=profileStore(storage,{validateCheckpoint,seed:map?.legacy?.seed??234890});
  const element=doc.createElement('div');element.className='dc-ui';
  // Static authored markup; all snapshot/profile text is inserted as textContent.
  element.innerHTML=`<div class="dc-hud" aria-label="Informações da jornada"><div class="dc-wound" aria-hidden="true"></div><section class="dc-mission"><div class="dc-eyebrow">CANTO I · INFERNO</div><h2>Selva Escura</h2><div data-dc="objective"></div><div class="dc-distance" data-dc="distance"></div><small data-dc="threat" hidden></small></section><section class="dc-boss" hidden><strong></strong><div class="dc-meter dc-hp" role="meter" aria-label="Vida do guardião" aria-valuemin="0"><i></i><span></span></div><small></small><span class="dc-boss-hint"></span></section><div class="dc-mission-marker" hidden data-dc="marker" aria-hidden="true"><strong></strong><span></span></div><section class="dc-enemy" hidden><strong></strong><div class="dc-meter dc-hp" role="meter" aria-label="Vida do inimigo" aria-valuemin="0"><i></i><span></span></div></section><div class="dc-charge" hidden aria-hidden="true"><i></i></div><div class="dc-cross" data-dc="cross" aria-hidden="true">·</div><div class="dc-interact" data-dc="interact" hidden><kbd>E</kbd> <span></span></div><div class="dc-resources"><span class="dc-sigil" aria-hidden="true">✧</span><div class="dc-meter-list"><div class="dc-meter dc-hp" role="meter" aria-label="Vida" aria-valuemin="0"><i></i><span></span></div><div class="dc-meter dc-mp" role="meter" aria-label="Mana" aria-valuemin="0"><i></i><span></span></div><div class="dc-meter dc-ep" role="meter" aria-label="Energia" aria-valuemin="0"><i></i><span></span></div></div></div><div class="dc-loadout"><div class="dc-active" data-dc="active"></div><div class="dc-slots" aria-label="Dons"></div><button class="dc-improve" hidden type="button">Evoluir dom</button></div><div class="dc-tip"><kbd>W A S D</kbd> Caminhar <kbd>Shift</kbd> Correr <kbd>V</kbd> Visão <kbd>U</kbd> Dons <kbd>Esc</kbd> Pausa</div><button class="dc-pause" type="button" aria-label="Pausar jornada">Ⅱ</button><div class="dc-subtitle" data-dc="subtitle" hidden role="status"><strong></strong><p></p></div><div class="dc-notice" data-dc="notice" hidden role="status"></div></div><div class="dc-overlay" hidden><section class="dc-panel" role="dialog" aria-modal="true" aria-labelledby="dc-panel-title" tabindex="-1"></section></div>`;
  root.append(element);
  const q=s=>element.querySelector(s),panel=q('.dc-panel'),overlay=q('.dc-overlay'),hud=q('.dc-hud'),canvas=root.querySelector('canvas');
  const slots=new Map();
  let screen='',lastMode='',modalFocus=null,profile=createProfile(),disposed=false,dialogueKey='',latestSnapshot=null;
  const invoke=(name,...args)=>callbacks[name]?.(...args);
  function node(tag,cls,value){const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
  function button(label,action,primary=false){const b=node('button','dc-button'+(primary?' dc-primary':''),label);b.type='button';b.addEventListener('click',action);panel.append(b);return b;}
  function open(kind,title,overline){
    if(overlay.hidden)modalFocus=doc.activeElement;screen=kind;overlay.hidden=false;hud.inert=true;hud.setAttribute('aria-hidden','true');if(canvas)canvas.inert=true;
    panel.replaceChildren(node('div','dc-eyebrow',overline));const h=node('h2','',title);h.id='dc-panel-title';panel.append(h);panel.focus({preventScroll:true});
  }
  function close(){if(overlay.hidden)return;screen='';lastMode='';overlay.hidden=true;hud.inert=false;hud.removeAttribute('aria-hidden');if(canvas)canvas.inert=false;(modalFocus?.isConnected&&!modalFocus.closest?.('.dc-overlay')?modalFocus:canvas)?.focus?.({preventScroll:true});modalFocus=null;}
  function pause(){if(screen)return;invoke('onPause',true);showPause();}
  function showPause(){open('paused','Pausa','A JORNADA ESPERA');button('Retomar jornada',()=>{close();invoke('onPause',false);},true);button('Reiniciar checkpoint',()=>confirmRestart(false));button('Menu principal',()=>{invoke('onTitle');showTitle();});}
  function confirmRestart(fresh){open('confirm','Recomeçar?','CONFIRMAR');panel.append(node('p','','O progresso atual desde o último checkpoint será perdido.'));button('Voltar',showPause,true);button('Reiniciar',()=>{if(fresh)invoke('onReset',profile);else invoke('onRestart');close();});}
  function showTitle(){
    invoke('onPause',true);open('title','Divina Comédia','O NOME QUE VOLTOU');panel.append(node('p','dc-title-copy','Nel mezzo del cammin di nostra vita.'));
    const saved=store.read();if(saved?.checkpoint)button('Continuar · Selva Escura',()=>{profile=saved.profile;close();invoke('onContinue',saved.profile,saved.checkpoint);},true);
    if(store.list().filter(entry=>entry.checkpoint).length>1)button('Outros perfis',showProfiles);
    button('Iniciar campanha',()=>showProfile(saved?.profile),!saved?.checkpoint);panel.append(node('p','dc-footnote','Sofia · Canto I — Selva Escura'+(map?' · Seed '+map.legacy.seed:'')+'. Os demais reinos ainda não estão disponíveis nesta versão.'));
  }
  function showProfiles(){
    open('profiles','Perfis da Selva','CAMPANHA');
    for(const entry of store.list().filter(record=>record.checkpoint)){
      button(entry.profile.name+' · '+(entry.checkpoint.completed?'Selva concluída':'Continuar'),()=>{
        profile=entry.profile;close();invoke('onContinue',entry.profile,entry.checkpoint);
      });
    }
    button('Voltar',showTitle,true);
  }
  function showProfile(previous){
    open('profile','Campanha','NOME DO PEREGRINO');const label=node('label','','Nome do peregrino'),input=node('input','dc-input');input.type='text';input.maxLength=22;input.value=previous?.name??'Dante';input.autocomplete='off';label.append(input);panel.append(label);
    const difficulty=node('label','','Dificuldade'),select=node('select','dc-input');for(const option of DIFFICULTY_OPTIONS){const el=node('option','',option.label);el.value=String(option.value);select.append(el);}select.value=String(previous?.difficulty??1);difficulty.append(select);panel.append(difficulty);
    if(map)panel.append(node('p','dc-footnote','Mapa canônico · seed '+map.legacy.seed+' · comparação reproduzível'));
    panel.append(node('p','','Escolha o dom inicial na próxima etapa.'));
    const advance=()=>{profile=createProfile({name:input.value,origin:previous?.origin,difficulty:Number(select.value)});close();invoke('onReset',profile);showChoose();};
    button('Avançar',()=>{if(store.read(input.value)?.checkpoint){open('confirm','Recomeçar?','CONFIRMAR');panel.append(node('p','','Ao escolher o novo dom, o checkpoint desta campanha será substituído.'));button('Retornar',()=>showProfile(previous),true);button('Recomeçar',advance);}else advance();},true);button('Voltar',showTitle);input.focus({preventScroll:true});
  }
  function showChoose(){
    open('choose','O primeiro dom','CANTO I · SELVA ESCURA');panel.append(node('p','','A escolha desperta um dom; os demais permanecem selados.'));
    STARTERS.forEach(id=>{const b=button(GIFTS[id].name,()=>{profile=createProfile({...profile,origin:id});close();invoke('onChoose',id);},true);b.prepend(giftIcon(doc,id));b.append(node('small','',GIFTS[id].description));});
  }
  function showDialogue(dialogue){
    if(screen==='dialogue'){text(panel.querySelector('.dc-dialogue-line'),dialogue.line);return;}
    open('dialogue',dialogue.who||'Virgílio','DIÁLOGO');panel.append(node('p','dc-dialogue-line',dialogue.line));dialogue.answers.forEach(answer=>button(answer.label,()=>invoke('onAnswer',answer.id)));
    button('Encerrar conversa',()=>{close();invoke('onDialogueEnd');},true);
  }
  function showScene({who,line,exit}){
    if(screen==='scene'){text(panel.querySelector('.dc-scene-speaker'),who);text(panel.querySelector('.dc-dialogue-line'),line);return;}
    open('scene',exit?'O primeiro limiar':'Selva Escura','CANTO I · INFERNO');
    panel.append(node('div','dc-scene-speaker',who),node('p','dc-dialogue-line',line));
    button('Pular cena',()=>invoke('onSkipScene'),true);
  }
  function endScene(){if(screen==='scene'){close();lastMode='';}}
  function showPanel(kind){
    if(screen)return false;invoke('onPause',true);const title={map:'Mapa',atlas:'Atlas',grimoire:'Dons',settings:'Configurações'}[kind];if(!title){invoke('onPause',false);return false;}open('panel',title,'CANTO I · SELVA ESCURA');
    if(kind==='grimoire'){const slots=latestSnapshot?.slots??[];for(const item of slots){if(!Object.hasOwn(GIFTS,item.id)||item.id==='sword')continue;const gift=GIFTS[item.id],row=node('div','dc-gift-row');row.append(giftIcon(doc,item.id),node('strong','',gift.name),node('small','',item.available?gift.description:'Selado'));if(item.available&&item.rank<3&&latestSnapshot?.memories>0&&callbacks.onImprove){const b=node('button','dc-button','Evoluir · 1 memória');b.type='button';b.addEventListener('click',()=>{close();invoke('onPause',false);invoke('onImprove',item.id);});row.append(b);}panel.append(row);}}
    else if(kind==='atlas'){panel.append(node('p','',REFERENCE_REGIONS[0].lore));
      const list=node('ol','dc-atlas-list');
      for(const [i,region] of REFERENCE_REGIONS.entries()){const row=node('li','',region.name+' · '+region.cantica+(i===0?' · disponível':' · não implementado'));if(i===0)row.setAttribute('aria-current','step');list.append(row);}panel.append(list);
      if(map){panel.append(node('p','','Seed '+map.legacy.seed+' · '+(latestSnapshot?.mission?.completed??0)+'/4 marcos'));button('Carta da Selva',()=>{close();showPanel('map');});}}
    else if(kind==='map'&&map&&latestSnapshot){
      panel.append(createSelvaChart(doc,map,latestSnapshot));
      const p=latestSnapshot.player.position;panel.append(node('p','dc-footnote','112 × 112 m · Seed '+map.legacy.seed+' · Cota '+map.heightAt(p.x,p.z).toFixed(1).replace('.',',')+' m'));
      for(const legend of ['▲ Você','● Aliado','● Faróis não acesos','● Passagem','◯ Objetivo','━ Rio e ponte'])panel.append(node('small','dc-chart-key',legend));
    }
    else if(kind==='settings'){
      const volumes=callbacks.onGetAudioVolumes?.();
      if(volumes){
        for(const [id,labelText] of Object.entries({master:'Volume geral',music:'Música',effects:'Efeitos',voices:'Vozes'})){
          const row=node('label','dc-audio-setting',labelText),value=node('span','',Math.round(volumes[id]*100)+'%'),input=node('input','');
          input.type='range';input.min='0';input.max='1';input.step='.01';input.value=String(volumes[id]);
          row.append(value,input);panel.append(row);input.addEventListener('input',()=>{
            const next=invoke('onSetAudioVolumes',{[id]:Number(input.value)});
            if(next)text(value,Math.round(next[id]*100)+'%');
          });
        }
      } else panel.append(node('p','','O áudio nativo não está disponível neste dispositivo.'));
    }else panel.append(node('p','','O mapa detalhado da Selva ainda não está disponível. Siga a distância e o objetivo no HUD.'));
    button('Voltar à jornada',()=>{close();invoke('onPause',false);},true);return true;
  }
  function showTerminal(mode){open(mode,mode==='dead'?'A sombra te alcançou':'O primeiro limiar','CANTO I · SELVA ESCURA');panel.append(node('p','',mode==='dead'?'A jornada ainda não terminou. Retome o checkpoint.':'A primeira jornada foi concluída.'));if(mode==='dead')button('Retomar checkpoint',()=>{close();invoke('onRestart');},true);button('Menu principal',()=>{invoke('onTitle');showTitle();},mode!=='dead');}
  function resource(el,data){el.setAttribute('aria-valuemax',String(data.max));el.setAttribute('aria-valuenow',String(data.value));el.firstElementChild.style.width=`${data.value/data.max*100}%`;text(el.lastElementChild,`${data.value} / ${data.max}`);}
  function renderSlots(state){
    for(const [id,b] of slots)if(!state.slots.some(s=>s.id===id)){b.remove();slots.delete(id);}
    for(const slot of state.slots){let b=slots.get(slot.id);if(!b){b=node('button','dc-slot');b.type='button';b.append(node('span','dc-slot-glyph'),node('span','dc-slot-key'));b.addEventListener('click',()=>invoke('onEquip',slot.id));q('.dc-slots').append(b);slots.set(slot.id,b);}
      b.style.setProperty('--dc-slot-color',slot.color);b.classList.toggle('dc-selected',slot.id===state.equipped);b.classList.toggle('dc-locked',slot.cooldown>0||state.mana.value<slot.cost);b.setAttribute('aria-pressed',String(slot.id===state.equipped));b.setAttribute('aria-label',`${slot.name} (${slot.key})${slot.cooldown>0?', recarga':''}`);const icon=b.firstElementChild;if(slot.cooldown>0){text(icon,String(Math.ceil(slot.cooldown)));}else if(!icon.firstElementChild){icon.replaceChildren(giftIcon(doc,slot.id));}text(b.lastElementChild,slot.key+(slot.id==='sword'?'':' · '+['','I','II','III'][slot.rank]));}
    text(q('[data-dc=active]'),state.equipped?GIFTS[state.equipped].name+' · '+GIFTS[state.equipped].description:'');
  }
  function update(snapshot,view={}){
    if(disposed)return;latestSnapshot=snapshot;const s=projectGameSnapshot(snapshot,view);const boss=snapshot.enemies?.find(e=>e.boss&&e.awake&&e.hp>0);const bossEl=q('.dc-boss');bossEl.hidden=!boss;if(boss){text(bossEl.firstElementChild,boss.kind);resource(bossEl.children[1],{value:Math.max(0,Math.ceil(boss.hp)),max:Math.max(1,boss.max)});text(bossEl.children[2],'FASE '+Math.max(1,boss.phase??1)+(boss.phaseTitle?' · '+boss.phaseTitle:''));text(bossEl.lastElementChild,boss.phaseHint??'');}const charge=q('.dc-charge');charge.hidden=!(snapshot.player?.charge>0);charge.firstElementChild.style.width=String(Math.max(0,Math.min(1,snapshot.player?.charge||0))*100)+'%';const improve=q('.dc-improve');improve.hidden=!callbacks.onImprove||!(snapshot.memories>0)||!s.slots.some(slot=>slot.id!=="sword"&&slot.rank<3);text(improve,'Evoluir dom · '+(snapshot.memories||0)+' memória(s)');resource(q('.dc-hp'),s.hp);resource(q('.dc-mp'),s.mana);resource(q('.dc-ep'),s.energy);
    const pressure=snapshot.mission?.pressure,threat=q('[data-dc=threat]');threat.hidden=!pressure;if(pressure)text(threat,pressure.count>=pressure.cap?'Limite de sombras no campo · '+pressure.wave+' por onda':'Reforços em '+Math.ceil(pressure.delay)+' s · '+pressure.wave+' por onda');
    text(q('[data-dc=objective]'),s.objective);text(q('[data-dc=distance]'),s.distance===null?'':`${s.distance} m`);q('[data-dc=cross]').hidden=!(s.firstPerson||view.aiming);q('[data-dc=cross]').classList.toggle('dc-hit',view.hit===true);
    const interact=q('[data-dc=interact]');interact.hidden=!s.interact;interact.firstElementChild.hidden=!s.interactKey;text(interact.lastElementChild,s.interact);
    const marker=q('[data-dc=marker]');marker.hidden=!s.marker;
    if(s.marker){marker.style.left=s.marker.x+'%';marker.style.top=s.marker.y+'%';text(marker.firstElementChild,s.marker.glyph);text(marker.lastElementChild,s.marker.distance+' m');}
    const enemy=q('.dc-enemy');enemy.hidden=!s.focusedEnemy;
    if(s.focusedEnemy){text(enemy.firstElementChild,s.focusedEnemy.name);resource(enemy.lastElementChild,s.focusedEnemy.health);}
    q('.dc-wound').style.opacity=String(s.hurt);renderSlots(s);
    const sub=q('[data-dc=subtitle]');sub.hidden=!s.subtitle?.line;text(sub.firstElementChild,s.subtitle?.who??'');text(sub.lastElementChild,s.subtitle?.line??'');
    const notice=q('[data-dc=notice]');notice.hidden=!s.notice;text(notice,s.notice);
    if(s.dialogue){const key=JSON.stringify(s.dialogue);if(key!==dialogueKey&&!['title','profile','profiles','scene'].includes(screen)){dialogueKey=key;showDialogue(s.dialogue);}}else dialogueKey='';
    const mode=snapshot.mode;if(mode!==lastMode){lastMode=mode;if(!['title','profile','profiles','confirm','dialogue','scene'].includes(screen)){if(mode==='choose')showChoose();else if(mode==='paused'&&!screen)showPause();else if(mode==='dead'||mode==='complete')showTerminal(mode);else if(mode==='play'&&screen==='choose')close();}}
  }
  function keyboard(e){
    if(disposed)return;
    if(!overlay.hidden){if(e.key==='Tab'){const items=[...panel.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')];if(!items.length){e.preventDefault();return;}if(e.shiftKey&&(doc.activeElement===items[0]||doc.activeElement===panel)){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&(doc.activeElement===items.at(-1)||doc.activeElement===panel)){e.preventDefault();items[0].focus();}}else if(e.key==='Escape'&&screen==='dialogue'){e.preventDefault();e.stopImmediatePropagation();close();invoke('onDialogueEnd');}else if(e.key==='Escape'&&screen==='scene'){e.preventDefault();e.stopImmediatePropagation();invoke('onSkipScene');}else if(e.key==='Escape'&&['paused','panel'].includes(screen)){e.preventDefault();e.stopImmediatePropagation();close();invoke('onPause',false);}return;}
    // The host handles native pointer-lock Escape and movement release. An unlocked Escape opens pause.
    if(e.key==='Escape'&&!doc.pointerLockElement&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();pause();}
  }
  q('.dc-pause').addEventListener('click',pause);q('.dc-improve').addEventListener('click',()=>invoke('onImprove')); doc.addEventListener('keydown',keyboard,true);
  return {update,showTitle,showPause,showChoose,showPanel,showScene,endScene,readSave:store.read,save:store.write,profile:()=>({...profile}),isModal:()=>!overlay.hidden,dispose(){disposed=true;doc.removeEventListener('keydown',keyboard,true);if(canvas)canvas.inert=false;element.remove();}};
}
