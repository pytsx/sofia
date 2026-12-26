import * as pc from '@sofia/engine/playcanvas';
import {createLegacySelvaSurface} from './legacy-selva-surface.js';
import {createSelvaMarkerGlow,markerPose} from './legacy-selva-markers.js';
import canonicalSnapshot from '../assets/parity/selva-layout.json' with {type:'json'};
import {REFERENCE_SOURCE,REFERENCE_MAP} from './legacy-reference.js';
import floraGeometry from '../assets/parity/flora-geometry.json' with {type:'json'};

// Parity scene from two verified Travessia seeds, not a new randomly
// designed forest. Coordinates, terrain samples and authored model data come
// from the original game; all rendering below is native PlayCanvas.
const radians=180/Math.PI, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const typed=(data,Type=Float32Array)=>new Type(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
export const LEGACY_SELVA_SEEDS=Object.freeze([REFERENCE_MAP.sampleSeed,REFERENCE_MAP.alternativeSeed]);
const snapshots=new Map([[canonicalSnapshot.seed,canonicalSnapshot]]);
let alternateLoad;
function assertSeed(seed){
 if(!LEGACY_SELVA_SEEDS.includes(seed))throw RangeError('Unsupported Selva seed (only 234890 and 234891 are pre-baked)');
}
/** Load the optional alternate snapshot separately; canonical startup does
 * not download or parse a second 2.3 MB data file. No fallback seed. */
export async function prepareLegacySelvaSeed(seed=REFERENCE_MAP.sampleSeed){
 assertSeed(seed);
 if(!snapshots.has(seed)){
  alternateLoad??=import('../assets/parity/selva-layout-234891.json',{with:{type:'json'}})
    .then(({default:snapshot})=>{
     if(snapshot.seed!==seed)throw Error('Selva seed payload mismatch');
     snapshots.set(seed,snapshot);
    }).catch(error=>{alternateLoad=undefined;throw error;});
  await alternateLoad;
 }
 return getLegacySelvaInfo(seed);
}
const models=new Map();
function getModel(seed){
 assertSeed(seed);
 if(!snapshots.has(seed))throw Error('Prepare alternate Selva seed before construction');
 if(models.has(seed))return models.get(seed);
 const snapshot=snapshots.get(seed);
 if(!snapshot||snapshot.source.commit!==REFERENCE_SOURCE.commit||snapshot.source.tree!==REFERENCE_SOURCE.tree||
    snapshot.extent!==REFERENCE_MAP.extent||snapshot.resolution!==REFERENCE_MAP.resolution||
    snapshot.limit!==REFERENCE_MAP.limit)throw Error('Selva map source mismatch');
 const heights=typed(snapshot.terrain),N=snapshot.resolution,E=snapshot.extent,S=N+1,step=2*E/N;
 const crossing=snapshot.crossing;
 const deck=z=>.89+.44*Math.cos((z-crossing)*Math.PI/16);
 function legacySelvaBed(x,z){
   const u=clamp((x+E)/step,0,N),v=clamp((z+E)/step,0,N);
   const i=Math.min(N-1,Math.floor(u)),j=Math.min(N-1,Math.floor(v)),f=u-i,g=v-j,k=j*S+i;
   const a=heights[k],b=heights[k+1],c=heights[k+S],d=heights[k+S+1];
   return f+g<=1?a+(b-a)*f+(c-a)*g:d+(c-d)*(1-f)+(b-d)*(1-g);
 }
 function legacySelvaHeight(x,z){
   if(Math.abs(x)<=2.05&&Math.abs(z-crossing)<=8)return deck(z);
   const land=legacySelvaBed(x,z);
   const offset=Math.abs(z-crossing)<8?Math.max(0,Math.abs(x)-2.05):4;
   if(offset<2.8)return Math.max(land,deck(z)-1.99*(Math.floor(offset/.35)+.5)/8);
   return land;
 }
 // Neutral, exact river parameters from the original canonical relief. The
 // map's depth is zero away from the river bank even if a valley is below the
 // extended mathematical water plane. No Travessia runtime dependency.
 function smooth01(t){t=clamp(t,0,1);return t*t*(3-2*t);}
 function lattice(x,z){
  let v=snapshot.seed^Math.imul(x,1597334677)^Math.imul(z,3812015801);
  v=Math.imul(v^(v>>>16),0x7feb352d);
  v=Math.imul(v^(v>>>15),0x846ca68b);
  return ((v^(v>>>16))>>>0)/2147483648-1;
 }
 const mix=(a,b,t)=>a+(b-a)*t;
 function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=smooth01(x-i),v=smooth01(z-j);
  return mix(mix(lattice(i,j),lattice(i+1,j),u),mix(lattice(i,j+1),lattice(i+1,j+1),u),v);
 }
 const riverA=(snapshot.seed%65536)*.000096,riverB=(snapshot.seed>>>16)*.000096;
 function legacySelvaRiver(x){
  return crossing+smooth01((Math.abs(x)-3)/14)*(6*Math.sin(x*.113+riverA)+4*noise(x/17,7)+2.2*Math.cos(x*.21+riverB));
 }
 function legacySelvaPath(z){return smooth01((Math.abs(z-crossing)-6)/14)*smooth01((43-Math.abs(z))/12)*4.8*Math.sin(z*.134+riverB);}
 function legacySelvaRadius(x){
  return 3.45+smooth01((Math.abs(x)-3)/6)*(1.15*noise(x/8,22)+.54*noise(x/2.8,3)+.27*noise(x/.96,4));
 }
 function legacySelvaBank(x,z){return Math.abs(z-legacySelvaRiver(x))-legacySelvaRadius(x);}
 function legacySelvaDepth(x,z){return legacySelvaBank(x,z)<2?Math.max(0,-.012*x-legacySelvaBed(x,z)):0;}
 const legacySelvaInfo=Object.freeze({
   seed:snapshot.seed,source:Object.freeze({...snapshot.source}),crossing,
   items:Object.freeze(snapshot.items.map(o=>Object.freeze({...o}))),
   star:Object.freeze({...snapshot.star}),spawns:Object.freeze(snapshot.spawns.map(a=>Object.freeze([...a]))),
   start:Object.freeze({...snapshot.start}),exit:Object.freeze({...snapshot.exit}),
   bounds:Object.freeze({minX:-snapshot.limit,maxX:snapshot.limit,minZ:-snapshot.limit,maxZ:snapshot.limit}),
   floraCounts:Object.freeze({...snapshot.floraCounts}),region:Object.freeze({...snapshot.region})
 });
 const colliders=snapshot.obstacles.map(({x,z,r,h,kind,stepHeight})=>Object.freeze({x,z,radius:r,kind,height:stepHeight||h||1.2,...(stepHeight===undefined?{}:{stepHeight})}));
 const model={snapshot,heights,N,E,S,step,crossing,deck,colliders:Object.freeze(colliders),
  legacySelvaInfo,legacySelvaBed,legacySelvaHeight,legacySelvaRiver,legacySelvaPath,legacySelvaRadius,legacySelvaBank,legacySelvaDepth};
 models.set(seed,model);return model;
}
export function getLegacySelvaInfo(seed=REFERENCE_MAP.sampleSeed){return getModel(seed).legacySelvaInfo;}
export function getLegacySelvaQueries(seed=REFERENCE_MAP.sampleSeed){
 const {legacySelvaInfo,legacySelvaBed,legacySelvaHeight,legacySelvaRiver,legacySelvaPath,legacySelvaRadius,legacySelvaBank,legacySelvaDepth,colliders}=getModel(seed);
 return Object.freeze({legacy:legacySelvaInfo,bedAt:legacySelvaBed,heightAt:legacySelvaHeight,riverAt:legacySelvaRiver,
  pathAt:legacySelvaPath,radiusAt:legacySelvaRadius,bankAt:legacySelvaBank,depthAt:legacySelvaDepth,colliders,bounds:legacySelvaInfo.bounds});
}
// Existing baseline named exports remain strictly bound to seed 234890.
export const {legacySelvaInfo,legacySelvaBed,legacySelvaHeight,legacySelvaRiver,legacySelvaPath,legacySelvaRadius,legacySelvaBank,legacySelvaDepth}=getModel(REFERENCE_MAP.sampleSeed);
const rgb=hex=>new pc.Color().fromString(hex);
const terrainUrls={
  terrain:new URL('../assets/parity/rocky_terrain_02.webp',import.meta.url).href,
  trail:new URL('../assets/parity/forest_ground_04.webp',import.meta.url).href,
  stone:new URL('../assets/parity/mossy_rock.webp',import.meta.url).href,
  wood:new URL('../assets/parity/flora-wood.webp',import.meta.url).href,
  leaf:new URL('../assets/parity/flora-leaf.webp',import.meta.url).href,
  rock:new URL('../assets/parity/flora-stone.webp',import.meta.url).href,
  grass:new URL('../assets/parity/flora-grass.webp',import.meta.url).href,
  bush:new URL('../assets/parity/flora-bush.webp',import.meta.url).href,
};
function gridIndices(cols,rows){
 const out=new Uint32Array(cols*rows*6);let k=0;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=j*(cols+1)+i,c=a+cols+1;out[k++]=a;out[k++]=c;out[k++]=a+1;out[k++]=a+1;out[k++]=c;out[k++]=c+1;}
 return out;
}
const colorArray=(r,g,b)=>[Math.round(clamp(r,0,1)*255),Math.round(clamp(g,0,1)*255),Math.round(clamp(b,0,1)*255),255];
const random=seed=>()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
function terrainGeometry({snapshot,heights,N,E,S,step}){
 const pos=new Float32Array(S*S*3),uv=new Float32Array(S*S*2),mask=typed(snapshot.mask),colors=new Uint8Array(S*S*4);
 const indices=gridIndices(N,N),zones=new Uint8Array(S*S);
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){
  const k=j*S+i,x=-E+i*step,z=-E+j*step;
  pos.set([x,heights[k],z],k*3);uv.set([x/5,z/5],k*2);
 }
 const normal=pc.calculateNormals(pos,indices);
 for(let k=0;k<S*S;k++){
  const x=pos[3*k],z=pos[3*k+2],bank=mask[2*k],path=mask[2*k+1];
  const trail=1-clamp((path-1.14+.23*Math.sin(x*4.2+z*1.6))*.83,0,1);
  const cliff=clamp((.977-normal[3*k+1])*3.5,0,1);
  const damp=clamp((bank+.3)*.85,0,1);
  const rock=Math.max(cliff,1-clamp((bank-.5)/2.8,0,1));
  const grain=.86+.25*trail+.1*Math.cos(z*.41+x*.38);
  const dry=.40+.60*damp;
  zones[k]=rock>.66?2:trail>.62?1:0;
  // Preserve the legacy warm trail/cool water bank and cliff mask
  // without importing its Three.js shader and terrain-rendering engine.
  colors.set(colorArray((.74+.18*trail-.18*rock)*dry*grain,(.70+.11*trail-.07*rock)*dry*grain,(.57-.07*trail+.12*rock)*dry*grain),k*4);
 }
 const groups=[[],[],[]];
 for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.subarray(i,i+3),zone=zones[a]===zones[b]||zones[a]===zones[c]?zones[a]:zones[b]===zones[c]?zones[b]:zones[a];groups[zone].push(a,b,c);}
 return groups.map(indices=>({pos,uv,normal,indices:new Uint32Array(indices),colors}));
}
function waterGeometry(snapshot){
 const raw=typed(snapshot.water),count=raw.length/4,pos=new Float32Array(count*3),uv=new Float32Array(count*2),colors=new Uint8Array(count*4);
 for(let i=0;i<count;i++){
  const [x,y,z,depth]=raw.subarray(i*4,i*4+4),d=clamp(depth/.8,0,1);
  pos.set([x,y,z],i*3);uv.set([x*.55,z*.55],i*2);
  colors.set(colorArray(.32-.27*d,.58-.35*d,.56-.31*d),i*4);
 }
 const indices=gridIndices(396,48);
 return {pos,uv,indices,colors,normal:pc.calculateNormals(pos,indices)};
}
function skyGeometry(){
 const cols=64,rows=24,rad=140,pos=[],uv=[],colors=[];
 const horizon=[.21,.34,.40],zenith=[.027,.075,.129],nadir=[.115,.19,.23];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const theta=Math.PI*j/rows,phi=2*Math.PI*i/cols,y=Math.cos(theta);
  pos.push(rad*Math.sin(theta)*Math.cos(phi),rad*y,rad*Math.sin(theta)*Math.sin(phi));uv.push(i/cols,j/rows);
  const t=Math.abs(y)**.54,end=y>=0?zenith:nadir;
  colors.push(...colorArray(horizon[0]+(end[0]-horizon[0])*t,horizon[1]+(end[1]-horizon[1])*t,horizon[2]+(end[2]-horizon[2])*t));
 }
 const indices=gridIndices(cols,rows);
 return {pos,uv,colors:new Uint8Array(colors),indices,normal:pc.calculateNormals(pos,indices)};
}
function floraMeshData(lod){
 const raw=typed(lod.data),pos=new Float32Array(raw.length/5*3),uv=new Float32Array(raw.length/5*2),indices=typed(lod.indices,Uint32Array);
 for(let i=0;i<raw.length/5;i++){pos.set(raw.subarray(i*5,i*5+3),i*3);uv.set(raw.subarray(i*5+3,i*5+5),i*2);}
 return {pos,uv,indices,normal:pc.calculateNormals(pos,indices)};
}
export function buildLegacySelva(app,{lowQuality=false,seed=REFERENCE_MAP.sampleSeed}={}){
 const model=getModel(seed);
 const {snapshot,heights,N,crossing,deck,colliders,legacySelvaInfo:parityInfo,
  legacySelvaHeight,legacySelvaBed,legacySelvaPath,legacySelvaBank,legacySelvaDepth}=model;
 const root=new pc.Entity('Selva Escura — Travessia '+seed);app.root.addChild(root);
 const device=app.graphicsDevice,materials=[],meshes=[],buffers=[],assets=[],textureTasks=[],foliageCells=[],torchLights=[];
 let disposed=false;
 const fogColor=rgb('#223e49'),scene=app.scene;
 scene.fog.type=pc.FOG_EXP2;scene.fog.color=fogColor;scene.fog.density=.024;scene.ambientLight=rgb('#91aab7');scene.ambientLight.mulScalar(.31);
 const light=new pc.Entity('Luar entre copas');light.addComponent('light',{type:'directional',color:rgb('#a2dafa'),intensity:2.35,castShadows:true,shadowResolution:lowQuality?1024:2048,shadowDistance:46,normalOffsetBias:.06,shadowBias:.12});light.setEulerAngles(45,-26,21);root.addChild(light);
 const fill=new pc.Entity('Reflexo quente');fill.addComponent('light',{type:'directional',color:rgb('#ffca9d'),intensity:.55});fill.setEulerAngles(54,140,-18);root.addChild(fill);
 function material(name,hex,{vertex=false,texture,alpha=false,glow=false,unlit=false,water=false}={}){
  const m=new pc.StandardMaterial();m.name=name;m.diffuse=rgb(hex);m.diffuseMapVertexColor=vertex;
  m.gloss=water ? .67 : .15;m.specular=rgb(water?'#668c93':'#272b29');m.cull=alpha?pc.CULLFACE_NONE:pc.CULLFACE_BACK;
  m.twoSidedLighting=alpha;m.alphaTest=alpha ? .31 : 0;
  if(glow||unlit){m.useLighting=false;m.useFog=!unlit;m.emissive=rgb(hex);m.emissiveIntensity=glow?1.6:1;}
  if(water){m.opacity=.83;m.blendType=pc.BLEND_NORMAL;m.depthWrite=false;}
  m.update();materials.push(m);
  if(texture&&device.deviceType!==pc.DEVICETYPE_NULL)textureTasks.push(new Promise(resolve=>{
   app.assets.loadFromUrl(texture,'texture',(error,asset)=>{
    if(error||!asset){resolve(false);return;}
    if(disposed){asset.unload();app.assets.remove(asset);resolve(false);return;}
    assets.push(asset);const t=asset.resource;
    if(texture===terrainUrls.terrain||texture===terrainUrls.trail||texture===terrainUrls.stone)t.srgb=true;
    t.addressU=pc.ADDRESS_MIRRORED_REPEAT;t.addressV=pc.ADDRESS_MIRRORED_REPEAT;t.anisotropy=Math.min(4,device.maxAnisotropy||1);
    m.diffuseMap=t;if(alpha)m.opacityMap=t;
    if(alpha)m.opacityMapChannel='a';
    m.update();resolve(true);
   });
  }));
  return m;
 }
 function ownMesh(mesh){mesh.incRefCount();meshes.push(mesh);return mesh;}
 function mesh(data){
  const m=new pc.Mesh(device);m.setPositions(data.pos);m.setNormals(data.normal);m.setUvs(0,data.uv);if(data.colors)m.setColors32(data.colors);m.setIndices(data.indices);m.update(pc.PRIMITIVE_TRIANGLES);return ownMesh(m);
 }
 function mount(name,m,mat,cast=true,parent=root){
  const e=new pc.Entity(name),instance=new pc.MeshInstance(m,mat);
  e.addComponent('render',{meshInstances:[instance],castShadows:cast,receiveShadows:true});parent.addChild(e);return {e,instance};
 }
 const skyMat=material('Firmamento noturno nativo','#ffffff',{unlit:true});
 skyMat.diffuse=new pc.Color(0,0,0);skyMat.emissiveMapVertexColor=true;skyMat.cull=pc.CULLFACE_NONE;skyMat.depthWrite=false;skyMat.update();
 const sky=mount('Firmamento',mesh(skyGeometry()),skyMat,false).e;sky.render.receiveShadows=false;sky.render.meshInstances[0].drawOrder=-100;
 const groundMats=[material('Solo Selva — textura original','#ffffff',{vertex:true,texture:terrainUrls.terrain}),material('Trilha original','#ffffff',{vertex:true,texture:terrainUrls.trail}),material('Margens rochosas','#ffffff',{vertex:true,texture:terrainUrls.stone})];
 terrainGeometry(model).forEach((part,i)=>mount('Relevo original — '+['solo','trilha','rochas'][i],mesh(part),groundMats[i],false));
 const waterMat=material('Afluente — superfície nativa','#ffffff',{vertex:true,water:true});
 mount('Rio original — margem e profundidade',mesh(waterGeometry(snapshot)),waterMat,false);
 const shapeMesh={
  box:ownMesh(pc.createBox(device,{halfExtents:new pc.Vec3(.5,.5,.5)})),
  rod:ownMesh(pc.createCylinder(device,{radius:1,height:1,capSegments:12,heightSegments:1})),
  cone:ownMesh(pc.createCone(device,{baseRadius:1,peakRadius:0,height:1,capSegments:9,heightSegments:1})),
  tapered:ownMesh(pc.createCone(device,{baseRadius:1,peakRadius:.68,height:1,capSegments:9,heightSegments:1})),
  ring:ownMesh(pc.createTorus(device,{ringRadius:1,tubeRadius:.026,segments:48,sides:6})),
  sphere:ownMesh(pc.createSphere(device,{radius:1,latitudeBands:10,longitudeBands:14})),
 };
 const stoneMat=material('Pedra antiga','#908887',{texture:terrainUrls.stone});
 const dark=material('Pedra escura','#504b49',{texture:terrainUrls.stone});
 const surface=createLegacySelvaSurface(app,{ground:groundMats,water:waterMat,masonry:[stoneMat,dark],lowQuality});
 const brass=material('Latão','#ba8951'),fire=material('Brasa','#ffad43',{glow:true}),ember=material('Chama','#ff6f1c',{glow:true});
 const inactive=material('Farol adormecido','#bd7038',{glow:true}),starMat=material('Estrela','#98f6ff',{glow:true});
 const pieceGroups=new Map(),p=new pc.Vec3(),q=new pc.Quat(),scale=new pc.Vec3(),transform=new pc.Mat4(),aabbScratch=new pc.BoundingBox();
 const defaultInstancing=pc.VertexFormat.getDefaultInstancingFormat(device);
 function matrix(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){p.set(x,y,z);q.setFromEulerAngles(rx,ry,rz);scale.set(sx,sy,sz);return Array.from(transform.setTRS(p,q,scale).data);}
 function queue(name,type,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,cast=true){
  const key=name+':'+type+':'+mat.id+':'+cast;
  if(!pieceGroups.has(key))pieceGroups.set(key,{name,type,mat,cast,mats:[]});
  pieceGroups.get(key).mats.push(matrix(x,y,z,sx,sy,sz,rx,ry,rz));
 }
 function instanced(name,mats,lods,mat,cast=true){
  const matrices=new Float32Array(mats.length*16);let bounds;
  for(let i=0;i<mats.length;i++){
   matrices.set(mats[i],16*i);
   transform.data.set(mats[i]);aabbScratch.setFromTransformedAabb(lods[0].aabb,transform);
   if(bounds)bounds.add(aabbScratch);else bounds=aabbScratch.clone();
  }
  const buffer=new pc.VertexBuffer(device,defaultInstancing,mats.length,{usage:pc.BUFFER_STATIC,data:matrices.buffer});buffers.push(buffer);
  const {e,instance}=mount(name,lods[0],mat,cast);
  instance.setInstancing(buffer,true);instance.setCustomAabb(bounds);
  return {e,instance,lods,count:mats.length,bounds};
 }
 // The exact old bridge deck and all eight side stair treads; the support
 // function above, not an approximated flat collider, controls foot height.
 for(const x of [-1.78,1.78])for(let k=-6;k<6;k+=3){
  for(const z of [crossing+k,crossing+k+3]){
   const endZ=crossing+k+1.5,endY=deck(endZ)-.27;
   beam('Ponte','rod',stoneMat,[x,-.34,z],[x,endY,endZ],.112);
  }
 }
 function beam(name,type,mat,a,b,r){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
  // Align local +Y to segment, via native quaternion, including arbitrary 3D.
  q.setFromDirections(pc.Vec3.UP,new pc.Vec3(dx,dy,dz).normalize());
  const euler=q.getEulerAngles();
  queue(name,type,mat,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,len,r,euler.x,euler.y,euler.z);
 }
 for(let j=0;j<32;j++){
  const z=crossing-7.75+j*.5,rx=Math.atan((deck(z-.25)-deck(z+.25))*2)*radians;
  for(let k=0;k<8;k++){
   const cap=deck(z)-1.99*(k+.5)/8;
   if(cap>=-.19)queue('Degraus da ponte','box',k%2?stoneMat:dark,0,cap-.21,z,4.1+.7*(k+1),.42,.497,rx);
  }
  queue('Tabuleiro da ponte','box',j%3?stoneMat:dark,0,deck(z)-.19,z,4.15,.38,.493,rx);
  for(const side of [-1,1]){
   const x=side*2;
   queue('Guarda da ponte','box',dark,x,deck(z)+.065,z,.18,.16,.51,rx);
   if(j%6===0){queue('Apoio da ponte','rod',stoneMat,x,deck(z)-1.02,z,.19,3.33,.19);queue('Latão da ponte','rod',brass,x,deck(z)+.59,z,.22,.079,.22);}
  }
 }
 function column(x,y,z,h,r){
  queue('Arcada','rod',stoneMat,x,y+h/2,z,r*.75,h,r*.75);
  for(const [offset,w,t] of [[.15,1.38,.3],[.39,1.14,.2],[.6,1,.16],[h-.35,.94,.19],[h-.1,1.26,.28]])queue('Capitéis','rod',offset===.6||offset===h-.35?brass:stoneMat,x,y+offset,z,w*r,t,w*r);
  for(let j=0;j<8;j++){const a=Math.PI*j/4;queue('Nervuras','rod',stoneMat,x+Math.cos(a)*r*.73,y+h*.5,z+Math.sin(a)*r*.73,r*.108,h-.48,r*.108);}
 }
 const door=parityInfo.exit;
 for(const sign of [-1,1]){
  const x=door.x+2.96*sign,h=4.3,z=door.z,y=door.y;
  column(x,y,z,h,.58);
  queue('Pináculos','cone',dark,x,y+h+1.47,z,.66,3,.66);queue('Pináculos','cone',brass,x,y+h+3.36,z,.12,.9,.12);
  let prev=[x,y+h,z];
  for(let j=1;j<=9;j++){
   const t=Math.PI*.5*j/9,next=[door.x+2.96*sign*Math.cos(t),y+h+2.96*(Math.sin(t)+.38*t),z];
   beam('Abóbada gótica','rod',stoneMat,prev,next,.48);
   beam('Filete gótico','rod',brass,[prev[0],prev[1]-.28,prev[2]+.32],[next[0],next[1]-.28,next[2]+.32],.075);prev=next;
  }
 }
 for(let j=0;j<3;j++){const r=2.48-j*.21;queue('Anéis do arco','ring',j?fire:brass,door.x,door.y+3,door.z,r,r,.6,90,0,0,false);}
 for(const o of snapshot.scenery){
  if(o.foundation){const f=o.foundation;queue('Fundações','box',stoneMat,o.x,f.y,o.z,f.width,f.height,f.depth);}
  if(o.kind!=='torch')continue;
  const {x,y,z}=o;
  queue('Tocha','rod',dark,x,y+.9,z,.14,1.8,.14);
  queue('Taça de latão','tapered',brass,x,y+1.78,z,.46,.48,.46,0,0,180);
  queue('Base','rod',brass,x,y+.18,z,.45,.36,.45);
  for(const h of [1.54,1.94,2])queue('Cinta','rod',brass,x,y+h,z,h<1.7?.32:.465,.033,h<1.7?.32:.465);
  for(let j=0;j<8;j++){const a=j*Math.PI/4+o.spin,dx=Math.cos(a),dz=Math.sin(a);beam('Filigrana','cone',brass,[x+dx*.3,y+1.57,z+dz*.3],[x+dx*.54,y+2.17,z+dz*.54],.048);}
  queue('Brasa','cone',ember,x,y+2.24,z,.23,.53,.23,0,0,0,false);
  const lamp=new pc.Entity('Tocha '+x.toFixed(2)+' '+z.toFixed(2));lamp.addComponent('light',{type:'omni',color:rgb('#ff6f1c'),intensity:6,range:8,castShadows:false});lamp.setPosition(x,y+2.34,z);lamp.enabled=false;root.addChild(lamp);torchLights.push({lamp,x,y:y+2.34,z});
 }
 const markerLights=[],markerRunes=[],markerVisuals=[];
 const markerGlow=createSelvaMarkerGlow(device);
 const markerGlowMat=material('Aura do farol — radial','#ffad43',{glow:true});
 markerGlowMat.diffuse=new pc.Color(0,0,0);markerGlowMat.opacityMap=markerGlow;
 markerGlowMat.opacityMapChannel='a';markerGlowMat.opacity=.7;markerGlowMat.blendType=pc.BLEND_ADDITIVEALPHA;
 markerGlowMat.depthWrite=false;markerGlowMat.cull=pc.CULLFACE_NONE;markerGlowMat.emissiveIntensity=1;
 markerGlowMat.update();
 const glowMesh=mesh({pos:new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),
  uv:new Float32Array([0,0,1,0,1,1,0,1]),normal:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),
  indices:new Uint32Array([0,1,2,0,2,3])});
 for(const item of parityInfo.items){
  const {x,y,z,id}=item;
  queue('Pedestal do farol','rod',stoneMat,x,y+.28,z,.51,.56,.51);
  queue('Aro de latão','rod',brass,x,y+.62,z,.64,.11,.64);
  const rune=new pc.Entity('Runa do farol '+(id+1));root.addChild(rune);rune.setPosition(x,y+1.52,z);
  const {e,instance}=mount('Farol '+(id+1),shapeMesh.cone,inactive,false,rune);
  e.setLocalScale(.18,.61,.18);
  const ring=mount('Aro do farol '+(id+1),shapeMesh.ring,fire,false,rune).e;ring.setLocalScale(.48,.48,.48);ring.setLocalEulerAngles(90,0,0);
  const aura=mount('Aura do farol '+(id+1),glowMesh,markerGlowMat,false).e;
  aura.render.receiveShadows=false;aura.setPosition(x,y+1.52,z);aura.setLocalScale(2.8,2.8,1);
  markerRunes[id]=instance;markerVisuals[id]={rune,aura,item};
  const lamp=new pc.Entity('Luz do farol '+(id+1));lamp.addComponent('light',{type:'omni',color:rgb('#ffad43'),intensity:3.5,range:6,castShadows:false});lamp.setPosition(x,y+1.6,z);lamp.enabled=false;root.addChild(lamp);markerLights[id]=lamp;
 }
 const starNode=new pc.Entity('Estrela — O primeiro passo');root.addChild(starNode);starNode.setPosition(parityInfo.star.x,parityInfo.star.y+1.15,parityInfo.star.z);
 for(let n=0;n<4;n++){const e=mount('Raio da estrela',shapeMesh.cone,starMat,false,starNode).e;e.setLocalScale(.08,n%2?.35:.52,.08);e.setLocalEulerAngles(0,0,n*45);}
 // Distant legacy skyline: same seed, tower axes, widths, roof heights,
 // annexes, flying arches and warm narrow window pattern.
 const skyline=random(snapshot.seed^0xa33c),city=material('Cidadela','#1a2d37',{unlit:true}),edge=material('Cidadela — contrafortes','#294854',{unlit:true}),lit=material('Cidadela — janelas','#86664a',{unlit:true}),windowDark=material('Cidadela — vãos','#111e27',{unlit:true});
 const vault=24,spacing=13;
 for(let i=-5;i<=5;i++){
  const x=i*spacing,z=-72-skyline()*5,h=vault+6+skyline()*12+(i===0?12:0),r=i===0?3.8:2.1+skyline();
  const tower=(offset,y,w,height,d,mat)=>queue('Cidadela','box',mat,x+offset,y,z+d,w,height,w,0,0,0,false);
  tower(0,h/2-4,2*r,h+8,0,city);
  for(const y of [vault-2,vault,h-4,h-.4]){tower(0,y,2.25*r,.65,0,edge);tower(0,y-.55,2.12*r,.22,0,edge);}
  const peak=i===0?17:6+skyline()*7;queue('Telhados da cidadela','cone',city,x,h+peak*.5,z,r*1.38,peak,r*1.38,0,0,0,false);tower(0,h+peak,.23,4,0,edge);
  for(let j=0;j<4;j++){
   const y=h-j*3.4-8.1;tower(0,y,2*r+.12,.38,0,edge);
   for(const sign of [-1,1]){const col=x+sign*.44*r;queue('Vãos','box',windowDark,col,y-1.57,z+r,.9,2.7,.12,0,0,0,false);queue('Janelas','box',skyline()<.25?lit:edge,col,y-1.69,z+r+.08,.24,2,.15,0,0,0,false);}
  }
  for(const sign of [-1,1]){
   tower(r*sign,h/2,r*.34,h+4,r,edge);tower(.76*r*sign,h*.5,.27,h,r,edge);tower(r*sign,h,r*.49,1.1,r,city);tower(r*sign,h+1.5,r*.47,.24,r,edge);
   const annex=skyline()*9+vault;tower(r*1.48*sign,annex*.5,r*.69,annex,0,city);tower(r*1.48*sign,annex,r*.8,.64,0,edge);
   queue('Telhado lateral','cone',edge,x+r*1.48*sign,annex+3,z,r*.51,6,r*.51,0,0,0,false);
   queue('Janela lateral','box',lit,x+r*1.49*sign,annex-2,z+.36*r,.19,2.35,.14,0,0,0,false);
   const span=r*.48,rise=h-4-annex;
   queue('Contraforte','box',edge,x+r*1.24*sign,annex+rise*.5,z,.58,Math.hypot(span,rise),1,0,0,sign*Math.atan2(span,rise)*radians,false);
   queue('Pináculo','cone',city,x+sign*r,h+4,z+r,r*.33,6,r*.33,0,0,0,false);
   for(let j=0;j<3;j++){const dx=x+sign*(.15+j*.28)*r;queue('Janela alta','box',lit,dx,h-2,z+r+.02,.18,2,.1,0,0,0,false);if(skyline()>.25)queue('Janela alta','box',lit,dx,h-7,z+r+.02,.16,3.2,.1,0,0,0,false);}
   if(Math.abs(i+sign*.5)>5)continue;
   let px=x,py=vault-8;
   for(let j=1;j<=8;j++){const u=j/8,nx=x+sign*spacing*.5*u*u,ny=vault-8+u*9,dx=nx-px,dy=ny-py;queue('Arcobotantes','box',city,(nx+px)/2,(ny+py)/2,-71,.96,Math.hypot(dx,dy)+.16,1.6,0,0,-Math.atan2(dx,dy)*radians,false);px=nx;py=ny;}
  }
  queue('Muralha','box',city,x,vault+1.6,-71,spacing,1.36,2,0,0,0,false);queue('Muralha','box',edge,x,vault+2.4,-71,spacing,.32,2.3,0,0,0,false);
 }
 for(const group of pieceGroups.values())instanced(group.name,group.mats,[shapeMesh[group.type]],group.mat,group.cast);
 const colors={wood:'#b8a490',leaf:'#b58d56',stone:'#998780',grass:'#b58d56',bush:'#b58d56'};
 for(const [kind,packed] of Object.entries(snapshot.flora)){
  const raw=typed(packed),asset=kind==='stone'?'rock':kind;
  const mat=material('Flora original — '+kind,colors[kind],{texture:terrainUrls[asset],alpha:kind==='grass'||kind==='leaf'||kind==='bush'});
  mat.cull=pc.CULLFACE_NONE;mat.twoSidedLighting=true;mat.update();
  const lods=floraGeometry[kind].map(lod=>mesh(floraMeshData(lod)));
  const cells=new Map(),size=kind==='grass'?8:16;
  for(let i=0;i<raw.length;i+=7){
   const [x,y,z,sx,sy,sz,angle]=raw.subarray(i,i+7),cx=Math.floor(x/size)*size+size*.5,cz=Math.floor(z/size)*size+size*.5,key=cx+':'+cz;
   if(!cells.has(key))cells.set(key,{cx,cz,mats:[]});
   cells.get(key).mats.push(matrix(x,y,z,sx,sy,sz,0,angle*radians));
  }
  for(const cell of cells.values()){
   const result=instanced('Flora '+kind,cell.mats,lods,mat,kind!=='grass');
   foliageCells.push({...result,kind,cx:cell.cx,cz:cell.cz});
  }
 }
 function update(camera,climate){
  if(climate)surface.update(climate);
  const pos=camera?.getPosition?.()??camera;
  if(!pos||disposed)return;
  sky.setPosition(pos.x,pos.y??0,pos.z);
  // Like the original Selva, enable only the closest native torch lights.
  // All visual flames remain on their authored anchors; distant torches
  // never allocate a new light or compete inside the clustered-light grid.
  const nearest=new Set([...torchLights].sort((a,b)=>
    (a.x-pos.x)**2+(a.z-pos.z)**2-((b.x-pos.x)**2+(b.z-pos.z)**2)
  ).slice(0,lowQuality?2:3).map(t=>t.lamp));
  for(const {lamp} of torchLights){const active=nearest.has(lamp);if(lamp.enabled!==active)lamp.enabled=active;}

  // The native visible rune follows the same authored bob/spin/pulse from
  // Travessia, and a depth-tested additive quad faces the actual camera.
  const time=Number.isFinite(climate?.time)&&climate.time>=0?climate.time:0;
  const target=markerLights.findIndex(lamp=>!lamp.enabled);
  for(const {rune,aura,item} of markerVisuals){
   const pose=markerPose(time,item.id,{active:item.id===target});
   rune.setPosition(item.x,item.y+pose.y,item.z);rune.setEulerAngles(0,pose.yaw,0);rune.setLocalScale(pose.pulse,pose.pulse,pose.pulse);
   aura.setPosition(item.x,item.y+pose.y,item.z);aura.setLocalScale(2.8*pose.pulse,2.8*pose.pulse,1);
   if(Math.hypot(pos.x-item.x,(pos.y??item.y)-item.y-pose.y,pos.z-item.z)>.01)
    aura.lookAt(new pc.Vec3(pos.x,pos.y??item.y+pose.y,pos.z));
  }
  for(const c of foliageCells){
   const d=Math.hypot(c.cx-pos.x,c.cz-pos.z),range=c.kind==='grass'?(lowQuality?18:26):c.kind==='bush'?45:115;
   const active=d<=range+8;
   if(c.e.enabled!==active)c.e.enabled=active;
   if(!active)continue;
   const near=c.kind==='bush'?6:lowQuality?13:20,mid=c.kind==='bush'?15:lowQuality?32:43;
   const lod=c.lods[Math.min(c.lods.length-1,d<near?0:d<mid?1:2)];
   if(c.instance.mesh!==lod)c.instance.mesh=lod;
  }
 }
 update(parityInfo.start);
 return {
  spawn:parityInfo.start,bounds:parityInfo.bounds,heightAt:legacySelvaHeight,bedAt:legacySelvaBed,pathAt:legacySelvaPath,bankAt:legacySelvaBank,depthAt:legacySelvaDepth,colliders:Object.freeze(colliders.slice()),
  objective:parityInfo.items[0],legacy:parityInfo,fogColor,sceneryTorches:Object.freeze(torchLights.map(({x,y,z})=>Object.freeze({x,y,z}))),ready:Promise.all([Promise.all(textureTasks),surface.ready]).then(([base,details])=>[...base,...details]),update,updateSurface:surface.update,
  setFarol(id,on){if(!Number.isInteger(id)||!markerRunes[id])return false;markerRunes[id].material=on?fire:inactive;markerLights[id].enabled=Boolean(on);return true;},
  setStarTaken(on){starNode.enabled=!on;},
  diagnostics:{terrainVertices:heights.length,terrainTriangles:2*N*N,sceneryCount:snapshot.scenery.length,foliageCells:foliageCells.length,floraCounts:parityInfo.floraCounts,surface:surface.diagnostics},
  destroy(){if(disposed)return;disposed=true;root.destroy();surface.destroy();markerGlow.destroy();for(const buffer of buffers)buffer.destroy();for(const m of meshes){m.decRefCount();m.destroy();}for(const m of materials)m.destroy();for(const a of new Set(assets)){a.unload();app.assets.remove(a);}}
 };
}
