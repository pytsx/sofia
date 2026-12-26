import {moveIntent} from '@sofia/engine';

/** World queries belong to the native scene adapter, not the combat rules.
 * Match the canonical map's circle-clearance and 2D sight authority; no
 * sampled ray or implicit eye-height heuristic can change the legacy rules.
 * Physical vertical character support remains the native movement contract.
 */
export function createLegacyWorldPorts(map){
  const {bounds,colliders,heightAt,depthAt,legacy}=map;
  if(typeof depthAt!=='function')throw TypeError('Legacy map must expose its authoritative river depth');
  const inside=(x,z,r)=>x>=bounds.minX+r&&x<=bounds.maxX-r&&z>=bounds.minZ+r&&z<=bounds.maxZ-r;
  // Travessia's player actor has radius .38. Explicit nonplayer radii remain
  // the responsibility of the simulation.
  const canOccupy=(x,z,r=.38)=>[x,z,r].every(Number.isFinite)&&r>=0&&inside(x,z,r)&&
    !colliders.some(o=>(x-o.x)**2+(z-o.z)**2<(o.radius+r)**2);
  const isBridge=(x,z)=>Math.abs(x)<=2.05&&Math.abs(z-legacy.crossing)<=8;
  const canSpawn=(x,z,r=.38)=>canOccupy(x,z,r)&&!isBridge(x,z)&&depthAt(x,z)<=.08;
  const canSee=(a,b)=>{
    if(![a?.x,a?.z,b?.x,b?.z].every(Number.isFinite))return false;
    const dx=b.x-a.x,dz=b.z-a.z,denom=dx*dx+dz*dz||1;
    // Original blocked() tests the closed segment against every candidate
    // circle at sight radius .06, including the endpoints. A horizontal
    // tangent does not intersect unless the strict distance test succeeds.
    return !colliders.some(o=>{
      const t=Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.z-a.z)*dz)/denom));
      return (a.x+dx*t-o.x)**2+(a.z+dz*t-o.z)**2<(o.radius+.06)**2;
    });
  };
  // Original Selva traversal authority: uphill and wading reduce speed,
  // downhill gives a small boost. Airborne movement does not sample ground
  // pace. These are authored game/map rules, not part of the camera engine.
  const movementScale=(position,{strafe=0,forward=0,yaw=0,grounded=true}={})=>{
    if(!grounded)return 1;
    const {x,z}=position,{x:dx,z:dz}=moveIntent(strafe,forward,yaw);
    const surface=-.012*x,depth=Math.max(0,Math.min(depthAt(x,z),surface-heightAt(x,z)));
    const t=Math.min(1,depth/.57);
    const water=isBridge(x,z)||Math.abs(z-legacy.crossing)>20?1:1-.43*t*t*(3-2*t);
    const rise=heightAt(x+.45*dx,z+.45*dz)-heightAt(x,z);
    return water*Math.max(.58,Math.min(1.06,1-rise*.85));
  };
  return {heightAt,canOccupy,canSpawn,canSee,movementScale};
}
