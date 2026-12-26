import {legacySelvaBed} from './legacy-selva.js';

/** World queries belong to the native scene adapter, not the combat rules. */
export function createLegacyWorldPorts(map){
  const {bounds,colliders,heightAt,legacy}=map;
  const inside=(x,z,r)=>x>=bounds.minX+r&&x<=bounds.maxX-r&&z>=bounds.minZ+r&&z<=bounds.maxZ-r;
  const canOccupy=(x,z,r=.28)=>[x,z,r].every(Number.isFinite)&&r>=0&&inside(x,z,r)&&
    !colliders.some(o=>(x-o.x)**2+(z-o.z)**2<(o.radius+r)**2);
  const isBridge=(x,z)=>Math.abs(x)<=2.05&&Math.abs(z-legacy.crossing)<=8;
  const waterSurface=x=>-.012*x; // original source /relevo.js, seed geometry supplied by map
  const canSpawn=(x,z,r=.28)=>canOccupy(x,z,r)&&!isBridge(x,z)&&waterSurface(x)-legacySelvaBed(x,z)<=.08;
  const canSee=(a,b)=>{
    const eye=p=>p.y-heightAt(p.x,p.z)<.15?p.y+1.2:p.y;
    const ay=eye(a),by=eye(b);
    const distance=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(distance/.15));
    for(let i=1;i<n;i++){
      const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=ay+(by-ay)*t;
      if(!canOccupy(x,z,.05)||y<heightAt(x,z)-.03)return false;
    }
    return true;
  };
  return {heightAt,canOccupy,canSpawn,canSee};
}
