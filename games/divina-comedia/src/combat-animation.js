// Presentation only. Game commits hits/casts and resource costs independently;
// never infer a hit from animation timing or dispatch a game input here.
const slots=['Idle','Guard','SwordIdle','SwordSlash','SwordBlock','CastReach','CastSweep'];
export function createCombatAnimationPresenter(body,arms,{legacyArms=false,animateArms=true,sharedPose=false}={}){
  const characters=animateArms&&!sharedPose?[body,arms]:[body];
  for(const character of characters)
    for(const clip of sharedPose?[...slots,'SwordWalk','SwordRun']:slots)if(!(!sharedPose&&clip==='Guard'&&character===body)&&!character.clipNames.includes(clip))throw Error('Missing authored combat clip '+clip);
  let action=null,guard=false,slot=null,guardTime=0,guardHeld=false,charging=false,locomotion='Idle';
  const play=(clip,seconds,blend=.06)=>{
    action={clip,left:seconds};
    for(const c of characters){
      const authored=!sharedPose&&legacyArms&&c===body&&clip==='CastReach'?'CastSweep':clip;
      c.setAction(authored,{speed:c.clipDuration(authored)/seconds,blend,restart:true});
    }
  };
  const event=e=>{
    if(e.type==='slot'){reset();return;}
    if(e.type==='attack'&&e.id==='player'&&e.action==='sword'){
      // Original rule applies impact immediately. Do not delay gameplay to
      // mimic the full 1.53s source clip: fit it inside the actual cooldown.
      guard=false;guardHeld=false;
      play('SwordSlash',e.combo===2?.56:.4,.035);
    }else if(e.type==='cast'){
      guard=false;guardHeld=false;
      const sweep=e.id!=='ice';
      play(sweep?'CastSweep':'CastReach',e.heavy?.64:e.id==='fire'?.33:.46,.04);
    }
    // Block/parry effects already come from rule events, not a second swing.
  };
  const idle=(nextSlot,actualSpeed)=>{
    if(sharedPose){
      // Original one-rig master owns locomotion, the weapon hand and every
      // action. Moving sword variants are authored same-gait source clips
      // with the original grip; the camera clone never animates separately.
      if(nextSlot!=='sword'){body.clearAction();return;}
      if(actualSpeed<.12){body.setAction('SwordIdle',{loop:true,blend:.12});return;}
      const walk=actualSpeed<1.7,clip=walk?'SwordWalk':'SwordRun';
      const nominal=(walk?1.45:2.53)/body.clipDuration(clip);
      body.setAction(clip,{loop:true,blend:.12,speed:Math.max(.35,Math.min(1.65,actualSpeed/nominal))});
      return;
    }
    if(nextSlot==='sword'){locomotion='Idle';
      // Native sword stance on stationary body; movement continues in normal
      // gait to avoid sliding at a different authored step cadence.
      if(actualSpeed<.12)body.setAction('SwordIdle',{loop:true,blend:.12});else body.clearAction();
      // Both arms use the actual animated sword-idle source.
      if(animateArms)arms.setAction('SwordIdle',{loop:true,blend:.12});
    }else {body.clearAction();// Native authored gait. Match the running viewmodel framing to its
      // captured ~.115m higher pelvis instead of exposing its shoulder cut.
      locomotion=legacyArms&&actualSpeed>.12?(actualSpeed>5?'Run':'Walk'):'Idle';
      if(animateArms)arms.setAction(locomotion,{loop:true,blend:.12});}
  };
  function update(snapshot,dt,actualSpeed=0){
    if(!Number.isFinite(dt)||dt<0||dt>.25)throw RangeError('Invalid presentation step');
    if(snapshot.mode!=='play'){reset();return;}
    const p=snapshot.player;
    if(slot!==null&&slot!==p.activeSlot)reset();
    slot=p.activeSlot;charging=p.charge>0;
    if(action){action.left-=dt;if(action.left>1e-7)return;action=null;}
    if(p.activeSlot==='sword'&&p.shield){
      if(!guard){
        guard=true;guardTime=0;guardHeld=false;
        for(const c of characters)c.setAction('SwordBlock',{speed:c.clipDuration('SwordBlock')/.60,blend:.035,restart:true});
      }else if(!guardHeld){
        guardTime+=dt;
        // Hold the actual middle authored defensive pose, not invented joint
        // rotations. Release lever blends the layer back to gait/sword idle.
        if(guardTime>=.30){for(const c of characters)c.freezeAnimationAt(c.clipDuration('SwordBlock')*.5);guardHeld=true;}
      }
      return;
    }
    guard=false;guardHeld=false;guardTime=0;
    if(charging&&sharedPose){body.setAction('Guard',{loop:false,blend:.12});body.freezeAnimationAt(p.charge*body.clipDuration('Guard'));return;}
    if(charging){body.clearAction();if(animateArms){arms.setAction('Guard',{loop:!legacyArms,blend:.12});
      if(legacyArms)arms.freezeAnimationAt(p.charge*arms.clipDuration('Guard'));}return;}
    idle(p.activeSlot,actualSpeed);
  }
  function reset(){action=null;guard=false;guardHeld=false;guardTime=0;slot=null;charging=false;locomotion='Idle';for(const c of characters)c.clearAction();}
  return {event,update,reset,get poseOffset(){if(!animateArms||sharedPose)return undefined;if(legacyArms)return !action&&!guard&&!charging&&locomotion==='Run'?{x:0,y:-.22,z:.21}:{x:0,y:-.12,z:.13};return slot==='sword'||guard||action?.clip==='SwordSlash'?{x:0,y:.30,z:-.42}:slot&&!charging&&!action?{x:0,y:.32,z:-.42}:undefined;}};
}
