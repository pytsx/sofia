import test from 'node:test';
import assert from 'node:assert/strict';
import {createLegacyInput} from '../src/legacy-input.js';
function fixture(){
  const win=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();
  doc.defaultView=win;doc.pointerLockElement=null;canvas.ownerDocument=doc;
  let playing=true,pauses=0;const panels=[];
  const input=createLegacyInput(canvas,{isPlaying:()=>playing,onPause:()=>{pauses++;playing=false;},onPanel:id=>panels.push(id)});
  const emit=(target,type,props={})=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
  return {win,doc,canvas,emit,input,panels,get pauses(){return pauses;},play(){playing=true;input.setEnabled(true);}};
}
test('physical input edges survive a short click across fixed ticks, held controls and slots match reference',()=>{
  const f=fixture();
  try{
    f.emit(f.canvas,'pointerdown',{button:0});
    f.emit(f.win,'pointerup',{button:0});
    assert.deepEqual(f.input.drain(),{primaryPressed:true,primaryHeld:false,secondaryHeld:false,interactPressed:false,dashPressed:false});
    assert.equal(f.input.drain().primaryPressed,false);
    f.emit(f.canvas,'pointerdown',{button:0});
    f.emit(f.canvas,'pointerdown',{button:2});
    const held=f.input.drain();assert.equal(held.primaryHeld,false);assert.equal(held.secondaryHeld,true);
    f.emit(f.win,'pointerup',{button:2});
    f.emit(f.canvas,'keydown',{code:'KeyE'});f.emit(f.canvas,'keydown',{code:'KeyC'});
    f.emit(f.canvas,'wheel',{deltaY:120});f.emit(f.canvas,'keydown',{code:'Digit3'});
    const action=f.input.drain();assert.equal(action.interactPressed,true);assert.equal(action.dashPressed,true);assert.equal(action.slot,3);
    f.emit(f.canvas,'wheel',{deltaY:-120});assert.equal(f.input.drain().cycle,-1);
    f.emit(f.canvas,'keydown',{code:'KeyM'});assert.deepEqual(f.panels,['atlas']);
  }finally{f.input.dispose();}
});
test('lock release/blur pauses and clears every pending gameplay action',()=>{
  const f=fixture();
  try{
    f.doc.pointerLockElement=f.canvas;f.emit(f.doc,'pointerlockchange');
    f.emit(f.canvas,'pointerdown',{button:2});f.emit(f.canvas,'keydown',{code:'KeyE'});
    f.doc.pointerLockElement=null;f.emit(f.doc,'pointerlockchange');
    assert.equal(f.pauses,1);assert.equal(f.input.drain().interactPressed,false);
    f.play();assert.equal(f.input.drain().secondaryHeld,false);
    f.emit(f.win,'blur');assert.equal(f.pauses,2);
    f.play();f.emit(f.canvas,'keydown',{code:'KeyP'});assert.equal(f.pauses,3);
  }finally{f.input.dispose();}
});
