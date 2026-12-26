import {moveIntent} from '@sofia/engine';
// Original three f32 physical wave components (relevo.js + waves.js at
// f23870a9). Gameplay current is independent of native PBR UV animation.
const waveCoefficients=new Float32Array([1.3,.86,2,.052,2.8,-.82,2.6,.023,-.45,1.58,1.94,.027]);
const ease=value=>{const t=Math.min(1,Math.max(0,value));return t*t*(3-2*t);};

/** World queries belong to the native scene adapter, not the combat rules.
 * Match the canonical map's circle-clearance and 2D sight authority; no
 * sampled ray or implicit eye-height heuristic can change the legacy rules.
 * Physical vertical character support remains the native movement contract.
 */
export function createLegacyWorldPorts(map){
  const {bounds,colliders,heightAt,bankAt,depthAt,legacy}=map;
  if(typeof depthAt!=='function'||typeof bankAt!=='function')throw TypeError('Legacy map must expose its authoritative river depth');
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
  // Legacy bodies express y relative to terrain; Sofia exposes absolute
  // feet height. Translate at this boundary and keep water force in m/s.
  // The original permits shallow immersion while jumping (<.95m above bed).
  const currentVelocity=(position,{time=0,swell=1}={})=>{
    const {x,y,z}=position;
    if(![x,y,z,time,swell].every(Number.isFinite)||time<0||swell<0||swell>2)throw RangeError('Invalid water current sample');
    const ground=heightAt(x,z),relativeY=Math.max(0,y-ground),depth=-.012*x-ground;
    if(isBridge(x,z)||bankAt(x,z)>1||relativeY>.95||depth<=0)return {x:0,z:0};
    let h=0;
    for(let i=0;i<waveCoefficients.length;i+=4){
      const s=Math.sin(x*waveCoefficients[i]+z*waveCoefficients[i+1]-time*waveCoefficients[i+2]);
      h+=waveCoefficients[i+3]*(s+.18*(s*s-.5));
    }
    const immersed=Math.max(0,depth+h*swell*ease((depth-.01)/.37)-relativeY);
    const fraction=Math.min(1,immersed/.62);
    return {x:.52*fraction*fraction,z:.04*fraction*fraction};
  };
  return {heightAt,canOccupy,canSpawn,canSee,movementScale,currentVelocity};
}
