import * as pc from '@sofia/engine/playcanvas';

// Original, seeded Selva Escura art; all geometry authored here. The renderer,
// shadow maps, materials, fog, and mesh management are native PlayCanvas.
const TAU = Math.PI * 2;
const lerp = (a,b,t) => a+(b-a)*t;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const smooth = (a,b,t) => { t=clamp((t-a)/(b-a),0,1);return t*t*(3-2*t); };
const pathX = z => 3.7*Math.sin((z-25)*.068)+2.2*Math.sin((z-25)*.132);
export const forestHeight = (x,z) => {
  const h = .72*Math.sin(x*.108+z*.041)+.66*Math.cos(z*.101-x*.073)+.27*Math.sin(x*.38)*Math.cos(z*.29);
  const edge = smooth(2.3,9,Math.abs(x-pathX(z)));
  return h*(.28+.72*edge)+edge*.18*Math.sin(x*.73+z*.59);
};
function rng(seed) { return () => { seed |= 0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const add = (a,b) => a.map((v,i)=>v+b[i]);
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const mul = (a,k) => a.map(v=>v*k);
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = v => mul(v,1/Math.max(1e-7,Math.sqrt(dot(v,v))));
const tint = (c,k) => c.map(v=>clamp(v*k,0,255));
class Batch {
  constructor(){this.p=[];this.n=[];this.uv=[];this.c=[];this.i=[];}
  vertex(p,n,uv,c) { const v=this.p.length/3;this.p.push(...p);this.n.push(...n);this.uv.push(...uv);this.c.push(...c.map(x=>Math.round(x)),255);return v; }
  tri(a,b,c) {this.i.push(a,b,c);}
  face(a,b,c,color) { const n=unit(cross(sub(b,a),sub(c,a)));this.tri(this.vertex(a,n,[0,0],color),this.vertex(b,n,[1,0],color),this.vertex(c,n,[.5,1],color)); }
  mesh(device) {
    const mesh=new pc.Mesh(device);
    mesh.setPositions(this.p);mesh.setNormals(this.n);mesh.setUvs(0,this.uv);
    // RGBA normalized Uint8: per-surface variation avoids clone materials.
    mesh.setColors32(new Uint8Array(this.c));mesh.setIndices(this.i);mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  }
}
function tube(batch,points,radii,sides,color,random,twist=0) {
  const rings=[];let dist=0;
  const irregular=Array.from({length:sides},()=>lerp(.84,1.16,random()));
  for(let i=0;i<points.length;i++) {
    const p=points[i];if(i)dist+=Math.hypot(...sub(p,points[i-1]));
    const tangent=unit(sub(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]));
    const a=unit(cross(Math.abs(tangent[1])>.94?[0,0,1]:[0,1,0],tangent));const b=cross(tangent,a);
    const ring=[];
    for(let j=0;j<=sides;j++){
      const angle=j/sides*TAU+twist*i;
      const normal=add(mul(a,Math.cos(angle)),mul(b,Math.sin(angle)));
      const q=add(p,mul(normal,radii[i]*irregular[j%sides]));
      const v=batch.vertex(q,normal,[j/sides*Math.max(.55,radii[0]*2.6),dist*.55],tint(color,lerp(.83,1.1,irregular[j%sides]-.6)));
      ring.push(v);
    }
    if(i)for(let j=0;j<sides;j++){
      const prev=rings[i-1];batch.tri(prev[j],prev[j+1],ring[j]);batch.tri(prev[j+1],ring[j+1],ring[j]);
    }
    rings.push(ring);
  }
}
// Folded pointed leaves are actual two-sided geometry, never floating opaque
// cubes or spheres. Color is per-blade; orientation and arc differ per cluster.
function leaf(b,origin,direction,length,width,color,bend=.16) {
  const d=unit(direction), side=unit(cross(d,Math.abs(d[1])>.96?[1,0,0]:[0,1,0]));
  const tip=add(add(origin,mul(d,length)),[0,-length*bend,0]);
  const mid=add(add(origin,mul(d,length*.46)),[0,length*.07,0]);
  const l=add(mid,mul(side,width)),r=add(mid,mul(side,-width));
  const ridge=add(mid,[0,width*.35,0]);
  const normal=unit(cross(sub(l,origin),sub(tip,origin)));
  const v=[b.vertex(origin,normal,[0,0],color),b.vertex(l,normal,[0,.46],color),b.vertex(ridge,normal,[.5,.46],tint(color,1.1)),b.vertex(r,normal,[1,.46],tint(color,.92)),b.vertex(tip,normal,[.5,1],color)];
  b.tri(v[0],v[1],v[2]);b.tri(v[0],v[2],v[3]);b.tri(v[2],v[1],v[4]);b.tri(v[2],v[4],v[3]);
}
function tree(bark,leaves,x,z,h,r,random,near) {
  const ground=forestHeight(x,z),base=[x,ground-.13,z];
  const barkColor=tint([139,137,119],lerp(.58,.96,random()));
  const foliageColor=tint([64,99,71],lerp(.68,1.3,random()));
  const lean=[lerp(-1.3,1.3,random()),0,lerp(-1.1,1.1,random())];
  const trunk=[base,[x,ground+h*.17,z],add([x,ground+h*.43,z],mul(lean,.28)),add([x,ground+h*.72,z],mul(lean,.82)),add([x,ground+h,z],lean)];
  tube(bark,trunk,[r*1.5,r*.84,r*.64,r*.40,.035],near?12:8,barkColor,random,.055);
  for(let k=0;k<(near?6:3);k++){
    const a=k*TAU/(near?6:3)+random()*.6, dx=Math.cos(a),dz=Math.sin(a);
    const len=r*lerp(2.6,5.4,random()),px=x+dx*len,pz=z+dz*len;
    tube(bark,[[x+dx*r*.3,ground+r*.8,z+dz*r*.3],[x+dx*r*1.1,ground+r*.26,z+dz*r*1.1],[px,forestHeight(px,pz)-.025,pz]],[r*.55,r*.28,.03],near?6:4,barkColor,random);
  }
  const branches=near?8:5;
  for(let k=0;k<branches;k++){
    const a=k*2.399963+random()*.7,t=lerp(.43,.91,k/(branches-1));
    const y=ground+h*t,reach=h*lerp(.15,.26,random())*(1-t*.38);
    const p=[x+lean[0]*t,y,z+lean[2]*t],dir=[Math.cos(a),.37+random()*.32,Math.sin(a)];
    const end=add(p,mul(dir,reach));const elbow=add(p,mul(dir,reach*.51));elbow[1]-=.35;
    tube(bark,[p,elbow,end],[r*.32*(1-t*.4),r*.16,.02],near?7:5,barkColor,random);
    for(let sprig=0;sprig<(near?4:3);sprig++){
      const sa=a+(sprig-2)*.53, p0=add(elbow,mul(sub(end,elbow),lerp(.15,.95,random())));
      const vec=[Math.cos(sa),lerp(.18,.6,random()),Math.sin(sa)];const length=reach*lerp(.27,.55,random());
      const p1=add(p0,mul(vec,length));
      if(near)tube(bark,[p0,p1],[r*.07,.009],4,barkColor,random);
      for(let j=0;j<(near?12:7);j++){
        const theta=random()*TAU,t0=random(),center=add(lerpVec(p0,p1,t0),[lerp(-.65,.65,random()),lerp(-.35,.4,random()),lerp(-.65,.65,random())]);
        leaf(leaves,center,[Math.cos(theta),lerp(-.5,.5,random()),Math.sin(theta)],lerp(.58,1.32,random())*(near?1:1.36),lerp(.22,.45,random()),tint(foliageColor,lerp(.66,1.44,random())));
      }
    }
  }
}
const lerpVec=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
function fern(batch,x,z,s,random) {
  const base=[x,forestHeight(x,z)+.02,z], count=5+Math.floor(random()*3);
  const color=tint([61,108,65],lerp(.65,1.28,random()));
  for(let k=0;k<count;k++){
    const angle=k*TAU/count+random()*.5, dx=Math.cos(angle),dz=Math.sin(angle),len=s*lerp(.67,1.12,random());
    const point=t=>add(base,[dx*len*t,len*(.82*t-.48*t*t),dz*len*t]);
    for(let i=1;i<=7;i++){
      const t=i/8,p=point(t),size=len*Math.sin(t*Math.PI)*.26;
      for(const sign of [-1,1])leaf(batch,p,[dx*.34-dz*sign,.16,dz*.34+dx*sign],size,Math.max(.02,size*.18),tint(color,lerp(.8,1.3,random())),.12);
    }
    leaf(batch,point(.84),[dx,.12,dz],len*.21,len*.049,color);
  }
}
function stone(batch,x,y,z,sx,sy,sz,random,color=[105,115,107]) {
  // irregular scanned-stone-inspired silhouette, flat multi-faceted shading
  const n=7, rings=[];
  for(let r=0;r<3;r++){
    const ring=[];const radius=[.69,1,.58][r],height=[-.12,.37,.86][r];
    for(let i=0;i<n;i++){
      const a=i/n*TAU+.18*r, f=radius*lerp(.82,1.18,random());
      ring.push([x+Math.cos(a)*sx*f,y+height*sy+lerp(-.07,.07,random())*sy,z+Math.sin(a)*sz*f]);
    }rings.push(ring);
  }
  for(let r=0;r<2;r++)for(let i=0;i<n;i++){const j=(i+1)%n,c=tint(color,lerp(.75,1.24,random()));batch.face(rings[r][i],rings[r+1][i],rings[r][j],c);batch.face(rings[r][j],rings[r+1][i],rings[r+1][j],c);}
  const top=[x,y+sy,z];for(let i=0;i<n;i++)batch.face(rings[2][i],top,rings[2][(i+1)%n],tint(color,lerp(.9,1.2,random())));
}
function block(batch,cx,cy,cz,w,h,d,angle,color,random) {
  const c=Math.cos(angle),s=Math.sin(angle),p=[];
  for(const [x,y,z] of [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]){
    const a=x*w*.5,b=y*h*.5;
    p.push([cx+c*a-s*b,cy+s*a+c*b,cz+z*d*.5]);
  }
  for(const [a,b,c,d] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]){
    const t=tint(color,lerp(.82,1.16,random()));batch.face(p[a],p[b],p[c],t);batch.face(p[a],p[c],p[d],t);
  }
}
function makeMaterial(name,color,rough=.92, twoSided=false){
  const material=new pc.StandardMaterial();material.name=name;
  material.diffuse=new pc.Color(...color);material.diffuseMapVertexColor=true;
  material.specular=new pc.Color(.035,.035,.035);material.gloss=1-rough;
  material.cull=twoSided?pc.CULLFACE_NONE:pc.CULLFACE_BACK;
  material.twoSidedLighting=twoSided;
  material.update();return material;
}
export function buildForest(app) {
  const random=rng(0x51f0a);const root=new pc.Entity('Selva Escura — ambiente');app.root.addChild(root);
  const meshes=[],materials=[],assets=[],colliders=[];let disposed=false;
  const scene=app.scene;
  scene.ambientLight=new pc.Color(.22,.28,.30);scene.fog.type=pc.FOG_EXP2;scene.fog.color=new pc.Color(.105,.155,.17);scene.fog.density=.027;
  const sun=new pc.Entity('Luar entre copas');sun.addComponent('light',{type:'directional',color:new pc.Color(.81,.90,1),intensity:1.55,castShadows:true,shadowDistance:62,shadowResolution:2048,shadowBias:.14,normalOffsetBias:.06});sun.setEulerAngles(36,-28,30);root.addChild(sun);
  const fill=new pc.Entity('Reflexo âmbar');fill.addComponent('light',{type:'directional',color:new pc.Color(.99,.74,.43),intensity:.48,castShadows:false});fill.setEulerAngles(58,151,-20);root.addChild(fill);
  const floorMat=makeMaterial('Terra úmida e serrapilheira',[1,1,1]);const barkMat=makeMaterial('Casca antiga',[1,1,1]);const leafMat=makeMaterial('Folhas da selva',[1,1,1],.84,true);const rockMat=makeMaterial('Pedra coberta de líquen',[1,1,1]);
  materials.push(floorMat,barkMat,leafMat,rockMat);
  const mount=(name,batch,material,shadows=true)=>{
    if(!batch.i.length)return;const m=batch.mesh(app.graphicsDevice),entity=new pc.Entity(name);
    entity.addComponent('render',{meshInstances:[new pc.MeshInstance(m,material)],castShadows:shadows,receiveShadows:true});
    root.addChild(entity);meshes.push(m);
  };
  // Fine terrain grid; slope normals derived from the same height function as
  // character queries. Twenty-five geographic vegetation batches aid culling.
  const min=-86,max=86,step=1.075,N=Math.round((max-min)/step);
  const ground=new Batch();
  for(let iz=0;iz<=N;iz++)for(let ix=0;ix<=N;ix++){
    const x=min+(max-min)*ix/N,z=min+(max-min)*iz/N,y=forestHeight(x,z);
    const n=unit([forestHeight(x-.05,z)-forestHeight(x+.05,z),.1,forestHeight(x,z-.05)-forestHeight(x,z+.05)]);
    const along=Math.abs(x-pathX(z)),p=1-smooth(1.6,4.1,along+.22*Math.sin(z*.94));
    const hue=lerpVec([105,126,98],[181,165,132],p),variance=.90+.10*Math.sin(x*1.35+z*.51)*Math.cos(z*2.1);
    ground.vertex([x,y,z],n,[x*.54,z*.54],tint(hue,variance));
  }
  for(let iz=0;iz<N;iz++)for(let ix=0;ix<N;ix++){const a=iz*(N+1)+ix,b=a+N+1;ground.tri(a,b,a+1);ground.tri(a+1,b,b+1);}
  mount('Solo e caminho sinuoso',ground,floorMat,false);
  const spacing=34.4;
  for(let rz=0;rz<5;rz++)for(let rx=0;rx<5;rx++){
    const b=new Batch(),l=new Batch(),r=new Batch();
    const left=min+rx*spacing,top=min+rz*spacing;
    const near=Math.abs(left+spacing*.5)<40 && Math.abs(top+spacing*.5)<58;
    for(let i=0;i<(near?39:30);i++){
      const x=left+random()*spacing,z=top+random()*spacing;
      if(Math.abs(x-pathX(z))<3.35+random()*.5 || Math.hypot(x-pathX(-48),z+48)<9)continue;
      if(colliders.some(c=>Math.hypot(x-c.x,z-c.z)<2.6+c.radius))continue;
      const h=lerp(10.5,22,random()),radius=lerp(.31,.9,random())*(random()<.11?1.75:1);
      tree(b,l,x,z,h,radius,random,near);colliders.push({x,z,radius:radius*1.24});
    }
    for(let i=0;i<(near?68:28);i++){
      const x=left+random()*spacing,z=top+random()*spacing,d=Math.abs(x-pathX(z));
      if(d<1.9 || Math.hypot(x-pathX(-48),z+48)<4.2)continue;
      fern(l,x,z,lerp(.46,1.52,random()),random);
    }
    for(let i=0;i<16;i++){
      const x=left+random()*spacing,z=top+random()*spacing;
      if(Math.abs(x-pathX(z))<2.25)continue;
      const s=lerp(.2,1.3,random());stone(r,x,forestHeight(x,z)-.08,z,s,s*lerp(.45,.95,random()),s*lerp(.6,1.3,random()),random);if(s>.85)colliders.push({x,z,radius:s*.75});
    }
    mount('Troncos e raízes '+rx+' / '+rz,b,barkMat,near);
    mount('Copas e samambaias '+rx+' / '+rz,l,leafMat,near);
    mount('Rochas '+rx+' / '+rz,r,rockMat,near);
  }
  // Authored foreground landmarks: the massive split tree flanking the
  // opening, continuous edge ferns, fallen branches and ancient portal.
  const heroBark=new Batch(),heroLeaf=new Batch(),stonework=new Batch();
  for(const [offset,z,h,rad] of [[-5.4,17,19.4,1.22],[6.1,9,18.3,1.1],[-6.1,-11,23,1.35],[5.9,-27,21,1]]){
    const x=pathX(z)+offset;
    tree(heroBark,heroLeaf,x,z,h,rad,random,true);colliders.push({x,z,radius:rad*1.3});
  }
  for(let z=29;z>-48;z-=1.35)for(const sign of [-1,1]){
    const x=pathX(z)+sign*lerp(2.25,4.2,random());
    fern(heroLeaf,x,z,lerp(.55,1.18,random()),random);
    if(random()<.55){const s=lerp(.13,.43,random());stone(stonework,x,forestHeight(x,z)-.01,z,s,s*.6,s*.87,random);}
  }
  for(const [x,z] of [[-8,8],[8,-18],[-8,-32]]){
    const endx=x*1.35,endz=z-6;
    tube(heroBark,[[x,forestHeight(x,z)+.53,z],[(x+endx)*.5,forestHeight((x+endx)*.5,z-3)+.36,z-3],[endx,forestHeight(endx,endz)+.28,endz]],[.45,.37,.25],10,[117,124,99],random,.04);
  }
  const rz=-48,rx=pathX(rz),ry=forestHeight(rx,rz);
  // A broken stone arch with real individual, irregularly tinted voussoirs.
  // It is a destination landmark, not borrowed from any commercial game.
  const grey=[105,126,116],wallZ=rz-.65;
  for(const sign of [-1,1]){
    const x=rx+sign*3.1;
    for(let i=0;i<5;i++)block(stonework,x+random()*.1-.05,ry+.45+i*.88,wallZ,1.4,.83,1.6,lerp(-.035,.035,random()),grey,random);
    block(stonework,x,ry+.18,wallZ,1.95,.38,2.2,0,grey,random);
    colliders.push({x,z:wallZ,radius:.95});
    for(let i=0;i<5;i++){
      const s=lerp(.38,.76,random()),bx=x+sign*lerp(.8,3.2,random()),bz=rz+lerp(-2.1,2.4,random());
      stone(stonework,bx,forestHeight(bx,bz)-.05,bz,s,s*.88,s*.9,random,grey);
    }
  }
  for(let i=0;i<=12;i++){
    const a=i*Math.PI/12; if(i===3||i===4)continue;
    block(stonework,rx+3.1*Math.cos(a),ry+4.28+3.1*Math.sin(a),wallZ,.77,1.07,1.5,a-Math.PI/2,grey,random);
  }
  for(let i=0;i<8;i++){
    const z=rz+6-i*.91;
    block(stonework,rx,forestHeight(rx,z)+.055,z,3.5,.13,.81,0,[93,118,109],random);
  }
  mount('Árvores sentinelas',heroBark,barkMat);mount('Margem do caminho',heroLeaf,leafMat);mount('Ruína das testemunhas',stonework,rockMat);
  // A gently illuminated silhouette beyond the arch. No artificial camera
  // raymarch, procedural sky, or secondary graphics engine.
  const beacon=new pc.Entity('Luz através das ruínas');beacon.addComponent('light',{type:'omni',color:new pc.Color(1,.64,.31),intensity:4.3,range:13,castShadows:false});beacon.setLocalPosition(rx,ry+4,rz-3);root.addChild(beacon);

  const loadTexture=(file,material,property)=>new Promise(resolve=>{
    const url=file;
    app.assets.loadFromUrl(url,'texture',(error,asset)=>{
      if(error || !asset){resolve(false);return;}
      if(disposed){asset.unload();app.assets.remove(asset);resolve(false);return;}
      assets.push(asset);const tex=asset.resource;
      tex.addressU=pc.ADDRESS_REPEAT;tex.addressV=pc.ADDRESS_REPEAT;tex.anisotropy=Math.min(8,app.graphicsDevice.maxAnisotropy||1);
      material[property]=tex;if(property==='normalMap')material.bumpiness=.75;material.update();resolve(true);
    });
  });
  const ready=app.graphicsDevice.deviceType===pc.DEVICETYPE_NULL?Promise.resolve([]):Promise.all([
    loadTexture(new URL('../assets/forest/forest-ground-diff.jpg',import.meta.url).href,floorMat,'diffuseMap'),loadTexture(new URL('../assets/forest/forest-ground-normal.jpg',import.meta.url).href,floorMat,'normalMap'),
    loadTexture(new URL('../assets/forest/bark-diff.jpg',import.meta.url).href,barkMat,'diffuseMap'),loadTexture(new URL('../assets/forest/bark-normal.jpg',import.meta.url).href,barkMat,'normalMap')
  ]);
  const spawnZ=25,spawnX=pathX(spawnZ);
  return {
    spawn:{x:spawnX,y:forestHeight(spawnX,spawnZ),z:spawnZ},
    bounds:{minX:-82,maxX:82,minZ:-82,maxZ:82},
    objective:{x:rx,y:ry,z:rz+1.5},heightAt:forestHeight,colliders,ready,
    destroy(){if(disposed)return;disposed=true;root.destroy();for(const mesh of meshes)mesh.destroy();for(const mat of materials)mat.destroy();for(const asset of assets){asset.unload();app.assets.remove(asset);}}
  };
}
