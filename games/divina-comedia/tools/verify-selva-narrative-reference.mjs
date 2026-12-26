// Offline verification only: compare exact authorized source worktree, not
// import or execute a legacy renderer/gameplay engine in Sofia.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {REFERENCE_GIFTS,REFERENCE_NAMES,REFERENCE_REGIONS,REFERENCE_STARS} from '../src/legacy-reference.js';
import {selvaMemory,selvaDialogue,SELVA_NARRATIVE_SOURCE,SELVA_RECORDINGS,SELVA_SCENES} from '../src/selva-narrative.js';
const repo=process.argv[2];
if(!repo)throw Error('Usage: node verify-selva-narrative-reference.mjs <local authorized Travessia checkout>');
const verify=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
assert.equal(verify('rev-parse',SELVA_NARRATIVE_SOURCE+'^{tree}'),'93ac049d7f614efd02f914067018a72319b0cbe2');
const source=file=>execFileSync('git',['-C',repo,'show',SELVA_NARRATIVE_SOURCE+':games/divina-comedia/src/'+file],{encoding:'utf8'});
const text=source('memoria.js');
const original=new Function('gifts','names','regions','stars',text.slice(text.indexOf('export function count(')).replaceAll('export function','function').replaceAll('export const','const')+'\nreturn {memory,dialogue};')(REFERENCE_GIFTS,REFERENCE_NAMES,REFERENCE_REGIONS,REFERENCE_STARS);
let comparisons=0;
for(const name of ['Dante','Lia'])for(const origin of ['fire','ice','pull'])for(const starTaken of [false,true])for(const deaths of [0,1,2])for(const [blades,spells] of [[0,0],[1,2],[2,1],[1,1]])for(const [kills,assists] of [[0,0],[1,0],[2,3]]){
 const stats={kills,assists,deaths,blades,spells,parries:0},ctx={name,origin,starTaken,stats};
 const legacy={name,origin,...stats,stars:starTaken?[0]:[],chapter:0,choices:{}};
 // Explicitly request quest dialogue: original chapter 0 still has no
 // decision; every answer is an ordinary, repeatable question.
 const dialogue=original.dialogue(legacy,0,true);
 assert.equal(selvaDialogue(ctx).line,dialogue.line);
 for(const [i,answer] of dialogue.answers.entries()){
   const selected=selvaDialogue(ctx).answers[i];
   assert.equal(selected.label,answer.label);assert.equal(selvaMemory(ctx,selected.id),answer.result);assert.equal(answer.choice,undefined);comparisons+=2;
 }
 comparisons++;
}
const recordings=new Function(source('falas.js').replace('export const recordings','const recordings')+'\nreturn recordings;')();
for(const cue of Object.values(SELVA_RECORDINGS)){
 const [voice,offset,duration,line]=recordings[cue.id];
 assert.deepEqual([cue.who,cue.asset,cue.offset,cue.duration,cue.line],[voice==='v'?'Virgílio':'Beatriz',voice==='v'?'virgilio':'beatriz',offset,duration,line]);comparisons++;
}
assert.ok(source('main.js').includes("const lines = exit ? [game.i === 4 ? 'v10' : 'b6'] : game.region.scene"));
console.log('Original source exact narrative comparisons:',comparisons,'; intro/outro:',SELVA_SCENES.intro.map(s=>s.id),SELVA_SCENES.outro.map(s=>s.id));
