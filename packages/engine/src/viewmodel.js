import {Entity,Layer,Color} from 'playcanvas';

/** Native skinned first-person asset in its own PlayCanvas render layer.
 * The world camera and the actual body shadow remain untouched. Drawing a
 * second camera's depth-only overlay prevents real arm geometry disappearing
 * into terrain, while the original world depth/color stays intact. */
export function attachFirstPersonViewmodel(runtime,worldCamera,character,{
  offset={x:0,y:-1.52,z:-.25},fov=62
}={}){
  const app=runtime.app,composition=app.scene.layers;
  const layer=new Layer({name:'Sofia — first-person native arms'});
  composition.push(layer);
  const overlay=new Entity('Sofia first-person viewmodel camera');
  overlay.addComponent('camera',{
    priority:worldCamera.camera.priority+1,layers:[layer.id],
    fov,nearClip:.025,farClip:5,clearColorBuffer:false,clearDepthBuffer:true,
    clearStencilBuffer:false,toneMapping:worldCamera.camera.toneMapping
  });
  worldCamera.addChild(overlay);
  overlay.addChild(character.root);
  const assignLayer=node=>{
    if(node.render){
      node.render.castShadows=false;
      node.render.receiveShadows=false;
      node.render.layers=[layer.id];
    }
    for(const child of node.children)assignLayer(child);
  };
  assignLayer(character.visual);
  // Dedicated native lighting only touches the viewmodel layer, not the
  // forest. A cool directional key and dim warm fill preserve readable hands.
  const key=new Entity('Viewmodel key');
  key.addComponent('light',{type:'directional',color:new Color(.83,.9,1),intensity:1.15,castShadows:false,layers:[layer.id]});
  key.setLocalEulerAngles(30,-35,0);overlay.addChild(key);
  const fill=new Entity('Viewmodel fill');
  fill.addComponent('light',{type:'directional',color:new Color(1,.73,.46),intensity:.32,castShadows:false,layers:[layer.id]});
  fill.setLocalEulerAngles(-20,145,0);overlay.addChild(fill);
  let visible=true,phase=0,amplitude=0,lastYaw=null,sway=0,disposed=false;
  const framing={x:0,y:0,z:0};
  character.root.setLocalPosition(offset.x,offset.y,offset.z);
  const setVisible=next=>{
    if(disposed||Boolean(next)===visible)return;
    visible=Boolean(next);
    // Only the camera owns this exclusive render layer. Keep its entity and
    // rig alive: changing view must not stop or restart native animation.
    overlay.camera.enabled=visible;lastYaw=null;
  };
  const update=({view,actualSpeed,yaw,dt,poseOffset})=>{
    setVisible(view==='first');
    if(!visible)return;
    if(![actualSpeed,yaw,dt].every(Number.isFinite))return;
    dt=Math.max(0,Math.min(.1,dt));
    // Whole rig framing only; not a fabricated joint pose. Bounded offset
    // accommodates authored attacks whose world-relative reach is wider.
    for(const axis of ['x','y','z']){
      const value=poseOffset?.[axis]??0;
      if(!Number.isFinite(value)||Math.abs(value)>.65)throw RangeError('Invalid viewmodel framing');
      framing[axis]+=(value-framing[axis])*(1-Math.exp(-32*dt));
    }
    const movement=Math.max(0,Math.min(1,actualSpeed/7.35));
    amplitude+=(movement-amplitude)*(1-Math.exp(-12*dt));
    phase=(phase+Math.max(0,actualSpeed)*dt*2.7)%(Math.PI*2);
    const delta=lastYaw===null?0:Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw));
    lastYaw=yaw;
    const targetSway=Math.max(-.025,Math.min(.025,delta*.25));
    sway+=(targetSway-sway)*(1-Math.exp(-16*dt));
    // Only transform the complete real skinned viewmodel. No invented joint
    // transforms, no replicated arms on the world body, no artificial hands.
    character.root.setLocalPosition(
      offset.x+framing.x+Math.sin(phase)*.012*amplitude-sway,
      offset.y+framing.y+Math.cos(phase*2)*.018*amplitude,
      offset.z+framing.z+Math.sin(phase*2)*.012*amplitude
    );
    character.root.setLocalEulerAngles(Math.sin(phase)*.65*amplitude,0,sway*18);
  };
  const dispose=()=>{
    if(disposed)return;disposed=true;
    character.dispose();overlay.destroy();composition.remove(layer);
  };
  runtime.defer(dispose);
  return {layer,camera:overlay,setVisible,update,get visible(){return visible;},dispose};
}
