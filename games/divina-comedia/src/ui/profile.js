/** Local Sofia Selva profile. Never reads or writes the Travessia namespace. */
export const STORAGE_KEY='sofia.divina-comedia.selva.profile.v1';
export function storageKeyForSeed(seed=234890){
  if(seed===234890)return STORAGE_KEY;
  if(seed===234891)return STORAGE_KEY+'.seed234891';
  throw RangeError('Seed de Selva não publicada');
}
export const STARTERS=Object.freeze(['fire','ice','pull']);
export const GIFTS=Object.freeze({sword:{name:'Espada',key:'1',color:'#d6c4a1',description:'Guarda glacial'},fire:{name:'Brasa',key:'2',color:'#ff904a',description:'Dispare uma chama. Contra gelo, causa ruptura.'},ice:{name:'Geada',key:'3',color:'#8de4ff',description:'Congele os inimigos em volta. Interrompe ataques.'},pull:{name:'Laço',key:'4',color:'#7bf2ce',description:'Puxe o alvo para a espada.'},heal:{name:'Alento',key:'5',color:'#ffda86',description:'Recupere vida.'},ward:{name:'Véu',key:'6',color:'#c9acff',description:'Absorva disparos.'},bolt:{name:'Raio',key:'7',color:'#83aaff',description:'Eletrocute uma sombra.'},gust:{name:'Vendaval',key:'8',color:'#9cffe2',description:'Afaste inimigos à frente.'},drain:{name:'Eclipse',key:'9',color:'#ff7ca9',description:'Absorva parte da vida roubada.'}});
export const cleanName=value=>typeof value==='string'?value.normalize('NFC').replace(/[^\p{L}\p{M}0-9 ’'-]/gu,'').trim().replace(/ +/g,' ').slice(0,22)||'Dante':'Dante';
export const DIFFICULTY_OPTIONS=Object.freeze([{value:.57,label:'Poeta · história'},{value:1,label:'Peregrino · equilibrado'},{value:1.55,label:'Exilado · difícil'}].map(Object.freeze));
const DIFFICULTIES=DIFFICULTY_OPTIONS.map(x=>x.value);
export function createProfile({name='Dante',origin='fire',difficulty=1}={}){
  return {version:1,name:cleanName(name),origin:STARTERS.includes(origin)?origin:'fire',difficulty:DIFFICULTIES.includes(difficulty)?difficulty:1};
}
export function parseProfile(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='difficulty,name,origin,version'||value.version!==1||typeof value.name!=='string'||cleanName(value.name)!==value.name||!STARTERS.includes(value.origin)||!DIFFICULTIES.includes(value.difficulty))return null;
  return createProfile(value);
}
/** A checkpoint belongs to the engine contract; the host validates before storage/restore. */
export function profileStore(storage,{validateCheckpoint=()=>null,seed=234890}={}){
  const key=storageKeyForSeed(seed),collectionKey=key+'.profiles.v1',id=name=>cleanName(name).toLocaleLowerCase('pt-BR');
  const maxProfiles=32;
  function parseRecord(value){
    if(!value||Array.isArray(value)||Object.keys(value).sort().join(',')!=='checkpoint,profile,version'||value.version!==1)return null;
    const profile=parseProfile(value.profile);if(!profile)return null;
    const checkpoint=value.checkpoint===null?null:validateCheckpoint(value.checkpoint,profile);
    if(value.checkpoint!==null&&!checkpoint)return null;
    return {profile,checkpoint};
  }
  function parse(raw){
    if(typeof raw!=='string'||raw.length>65_536)return null;
    try{return parseRecord(JSON.parse(raw));}catch{return null;}
  }
  function readLegacy(){try{return parse(storage?.getItem(key));}catch{return null;}}
  function collection(){
    try{
      const raw=storage?.getItem(collectionKey);if(raw==null)return {state:'absent',entries:[]};
      if(typeof raw!=='string'||raw.length>2_097_152)return {state:'invalid',entries:[]};
      const value=JSON.parse(raw);
      if(!value||value.version!==1||Object.keys(value).sort().join(',')!=='entries,version'||!Array.isArray(value.entries)||value.entries.length>maxProfiles)return {state:'invalid',entries:[]};
      const entries=value.entries.map(parseRecord);
      if(entries.some(e=>!e)||new Set(entries.map(e=>id(e.profile.name))).size!==entries.length)return {state:'invalid',entries:[]};
      return {state:'valid',entries};
    }catch{return {state:'invalid',entries:[]};}
  }
  function list(){
    const current=collection();
    if(current.state==='valid')return current.entries;
    const old=readLegacy();return old?[old]:[];
  }
  function read(name){
    const entries=list();return typeof name==='string'?entries.find(e=>id(e.profile.name)===id(name))??null:entries[0]??null;
  }
  function write(profile,checkpoint=null){
    try{
      if(!storage)return false;
      const record=parse(JSON.stringify({version:1,profile,checkpoint}));if(!record)return false;
      const current=collection();if(current.state==='invalid')return false; // preserve corrupt data for recovery
      const old=current.state==='absent'?readLegacy():null,prior=old?[old]:current.entries;
      const entries=[record,...prior.filter(e=>id(e.profile.name)!==id(record.profile.name))];
      if(entries.length>maxProfiles)return false; // never evict a named profile silently
      const serialized=JSON.stringify({version:1,entries:entries.map(e=>({version:1,...e}))});
      if(serialized.length>2_097_152)return false;
      // One atomic collection write owns all named slots. The previous
      // single-record key is retained as compatibility mirror, not authority.
      storage.setItem(collectionKey,serialized);
      try{storage.setItem(key,JSON.stringify({version:1,...record}));}catch{}
      return true;
    }catch{return false;}
  }
  return {read,list,write};
}
