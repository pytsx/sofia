import {Vec3} from '@sofia/engine/playcanvas';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
/** Native screen projection reproduces the old directional marker without
 * mutating the mission. Offscreen/behind target becomes a side arrow. */
export function missionMarker(camera,mission,width,height){
  if(!camera?.camera||!mission?.target||!Number.isFinite(mission.distance)||mission.distance<2.6||
     ![width,height].every(v=>Number.isFinite(v)&&v>0))return null;
  const target=mission.target;
  if(![target.x,target.y,target.z].every(Number.isFinite))return null;
  const lift=mission.stage==='exit'?3.65:mission.stage==='boss'?4.6:2.45;
  const point=new Vec3(target.x,target.y+lift,target.z);
  const relative=point.clone().sub(camera.getPosition());
  const projected=camera.camera.worldToScreen(point,new Vec3(),width,height);
  const inFront=relative.dot(camera.forward)>0;
  const inside=inFront&&projected.x>=0&&projected.x<=width&&projected.y>=0&&projected.y<=height;
  if(inside)return {x:clamp(projected.x/width*100,3,97),y:clamp((projected.y-40)/height*100,16.5,88),glyph:'◇',distance:Math.round(mission.distance)};
  const side=relative.dot(camera.right)<0?-1:1;
  return {x:side<0?clamp(4200/width,3,18):100-clamp(4200/width,3,18),y:45,glyph:side<0?'‹':'›',distance:Math.round(mission.distance)};
}
