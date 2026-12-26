// One native animator owns the pose. Separate render roots may use different
// camera framing/layers but never separate action clocks or inferred poses.
const matrixEqual=(a,b)=>a.length===b.length&&Array.from(a).every((v,i)=>
  Number.isFinite(v)&&Number.isFinite(b[i])&&Math.abs(v-b[i])<1e-5);

function rigBones(visual){
  const bones=new Map();
  const visit=node=>{
    for(const mesh of node.render?.meshInstances??[]){
      const skinInstance=mesh.skinInstance;
      if(!skinInstance)continue;
      const {skin,bones:resolved}=skinInstance;
      const {boneNames,inverseBindPose}=skin;
      if(boneNames.length!==resolved.length||boneNames.length!==inverseBindPose.length)
        throw Error('Unresolved native rig skeleton');
      for(let i=0;i<boneNames.length;i++){
        const name=boneNames[i],bone=resolved[i],bind=inverseBindPose[i]?.data;
        if(!bone||bone.name!==name||!bind)throw Error('Invalid resolved native joint: '+name);
        const previous=bones.get(name);
        if(previous&&(previous.node!==bone||!matrixEqual(previous.bind,bind)))
          throw Error('Ambiguous native joint: '+name);
        bones.set(name,{node:bone,bind});
      }
    }
    for(const child of node.children)visit(child);
  };
  visit(visual);
  if(!bones.size)throw Error('A native skinned rig is required');
  for(const {node} of bones.values()){
    // All joints must belong to this character hierarchy, not a fallback
    // entity or a joint belonging to a different rendered character.
    let parent=node;while(parent&&parent!==visual)parent=parent.parent;
    if(parent!==visual)throw Error('Native joint outside character: '+node.name);
  }
  return bones;
}
const boneParent=(map,node)=>node.parent&&map.get(node.parent.name)?.node===node.parent?node.parent.name:null;

/** Share the evaluated native master pose, not a second animator or a scene
 * world transform. Same joints, same hierarchy and same inverse bind pose
 * are mandatory. Follower can be an original arm-only mesh of that rig.
 * Camera framing is owned by the caller and master physical root is untouched.
 * PlayCanvas fires runtime frame listeners after animationUpdate, so even a
 * hidden overlay copies this exact evaluated pose before it renders again. */
export function attachSharedRigPose(runtime,master,follower){
  if(!runtime?.onFrame||!runtime?.defer||master===follower||
     master?.visual===follower?.visual||!master?.visual?.anim||!follower?.visual?.anim)
    throw TypeError('Distinct native animated characters are required');
  const a=rigBones(master.visual),b=rigBones(follower.visual);
  if(a.size!==b.size)throw Error('Shared rig joint count mismatch');
  const pairs=[];
  for(const [name,source] of a){
    const target=b.get(name);
    if(!target||boneParent(a,source.node)!==boneParent(b,target.node)||
       !matrixEqual(source.bind,target.bind))
      throw Error('Shared rig bind/hierarchy mismatch: '+name);
    pairs.push([source.node,target.node]);
  }
  const anim=follower.visual.anim,wasEnabled=anim.enabled;
  // Do not evaluate another independent native clock on the copied joints.
  // Master AnimComponent continues even if its color meshes are hidden.
  anim.enabled=false;
  let disposed=false;
  function sync(){
    if(disposed)return;
    for(const [source,target] of pairs){
      target.setLocalPosition(source.getLocalPosition());
      target.setLocalRotation(source.getLocalRotation());
      target.setLocalScale(source.getLocalScale());
    }
  }
  sync();
  const off=runtime.onFrame(sync);
  const dispose=()=>{
    if(disposed)return;
    disposed=true;off();
    if(follower.visual.anim===anim)anim.enabled=wasEnabled;
  };
  runtime.defer(dispose);
  return {
    sync,dispose,jointCount:pairs.length,
    get animationState(){return master.animationState;},
    get animationTime(){return master.animationTime;},
    get animationDuration(){return master.actionDuration;},
    get normalizedTime(){
      const duration=master.actionDuration,time=master.animationTime;
      if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(time))return 0;
      // Looping native states may expose monotonic time. An action at its
      // endpoint must not wrap to a misleading unrelated phase.
      const loop=master.animationState?.endsWith(':loop')||!master.action;
      return loop?((time%duration)+duration)%duration/duration:Math.max(0,Math.min(1,time/duration));
    }
  };
}
