// Engine-neutral, test-only event dispatcher. A real Sofia adapter supplies
// its public intent/action/tick API and reports checkpoints. Do not set player
// position, hp, mission progress or cooldowns to make a comparison pass.
export function replayReference(replay, driver, compare = ()=>{}){
 if(replay.dt!==1/60||!Array.isArray(replay.trace)||!Array.isArray(replay.checkpoints))
  throw new TypeError('Unsupported reference replay');
 let ticks=0,at=0;
 const checkpoints=[...replay.checkpoints,replay.outcome].filter(Boolean);
 function observe(eventIndex){
  while(at<checkpoints.length&&checkpoints[at].eventIndex===eventIndex){
   const expected=checkpoints[at++];
   if(expected.ticks!==ticks)throw Error('Reference tick index mismatch');
   compare(driver.snapshot(),expected);
  }
 }
 observe(0);
 for(const [index,event] of replay.trace.entries()){
  const [kind,...args]=event;
  switch(kind){
   case 'aim':driver.aim(...args);break;
   case 'equip':if(driver.equip(args[0])!==args[1])throw Error('Reference equipment decision diverged at event '+index);break;
   case 'action':driver.action(args[0]);break;
   case 'tick':driver.tick(replay.dt,args[0]);ticks++;break;
   case 'advance':driver.advance();break;
   default:throw Error('Unknown reference event '+kind);
  }
  observe(index+1);
 }
 if(at!==checkpoints.length)throw Error('Reference replay skipped a checkpoint');
 return driver.snapshot();
}
