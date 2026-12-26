import {Entity,Mesh,MeshInstance,TorusGeometry,SphereGeometry,PlaneGeometry,BoxGeometry,CylinderGeometry,StandardMaterial,Texture,Color,Curve,CurveSet,Vec3,PIXELFORMAT_RGBA8,FILTER_LINEAR,ADDRESS_CLAMP_TO_EDGE,BLEND_ADDITIVEALPHA,CULLFACE_NONE,LAYERID_WORLD} from 'playcanvas';
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
export const validPoint=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
/** A small native texture, shared by all local emissive effects. It is not a screen-space bloom pass. */
export function createSoftVfxTexture(device,{flame=false,size=64}={}){
 const height=flame?size*2:size,texture=new Texture(device,{name:flame?'Soft flame':'Soft radiance',width:size,height,format:PIXELFORMAT_RGBA8,mipmaps:false,minFilter:FILTER_LINEAR,magFilter:FILTER_LINEAR,addressU:ADDRESS_CLAMP_TO_EDGE,addressV:ADDRESS_CLAMP_TO_EDGE});const bytes=texture.lock();
 for(let y=0;y<height;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size*2-1,v=(y+.5)/height*2-1;let a;if(flame){const h=(v+1)/2;const width=.23+.77*Math.sin(Math.PI*Math.pow(h,.72));const r=(u+.10*Math.sin(h*8)*h)/Math.max(.08,width);a=Math.pow(clamp(1-r*r-v*v),1.7)*clamp(h*6)*clamp((1-h)*7);}else{const r=Math.hypot(u,v);a=Math.pow(clamp(1-r),2.55);}const i=(y*size+x)*4;bytes[i]=bytes[i+1]=bytes[i+2]=255;bytes[i+3]=Math.round(clamp(a)*255);
 }
 texture.unlock();return texture;
}
/** Native additive meshes and emitters. Resources are shared, entities are pooled by the caller. */
export function createVfxResources(app,{name='Native VFX'}={}){
 const root=new Entity(name);app.root.addChild(root);const device=app.graphicsDevice,soft=createSoftVfxTexture(device),flame=createSoftVfxTexture(device,{flame:true});
 const geom={ring:new TorusGeometry({ringRadius:1,tubeRadius:.045,segments:36,sides:6,sectorAngle:310}),circle:new TorusGeometry({ringRadius:1,tubeRadius:.035,segments:32,sides:5}),core:new SphereGeometry({radius:1,latitudeBands:8,longitudeBands:12}),shard:new BoxGeometry({halfExtents:new Vec3(.5,.5,.5)}),beam:new CylinderGeometry({baseRadius:1,peakRadius:1,height:1,capSegments:8,heightSegments:1}),plane:new PlaneGeometry({halfExtents:{x:.5,y:.5},widthSegments:1,lengthSegments:1})};
 const meshes=new Map(Object.entries(geom).map(([id,geo])=>{const m=Mesh.fromGeometry(device,geo);m.incRefCount();return [id,m];})),materials=new Map();let disposed=false;
 function material(hex,kind='solid'){
  const key=hex+':'+kind;if(materials.has(key))return materials.get(key);const m=new StandardMaterial();m.name=`VFX ${key}`;m.useLighting=false;m.useFog=true;m.diffuse=new Color(0,0,0);m.emissive=new Color().fromString(hex);m.emissiveIntensity=kind==='solid'?2.6:1.8;m.cull=CULLFACE_NONE;m.blendType=BLEND_ADDITIVEALPHA;m.depthWrite=false;m.depthTest=true;m.opacity=.8;
  if(kind==='halo'||kind==='flame'){m.opacityMap=kind==='halo'?soft:flame;m.opacityMapChannel='a';}m.update();materials.set(key,m);return m;
 }
 function meshEntity(name,shape,hex,{kind='solid',layers=[LAYERID_WORLD],parent=root}={}){
  if(disposed||!meshes.has(shape))throw new RangeError('Unknown/disposed VFX shape');const entity=new Entity(name),instance=new MeshInstance(meshes.get(shape),material(hex,kind));entity.addComponent('render',{meshInstances:[instance],layers,castShadows:false,receiveShadows:false});parent.addChild(entity);return {entity,instance,shape,kind,setColor(hex){instance.material=material(hex,kind);},setOpacity(opacity){instance.setParameter('material_opacity',clamp(opacity));},setScale(x,y=x,z=x){entity.setLocalScale(x,y,z);},face(camera){const p=camera?.getPosition?.()??camera;if(validPoint(p)){entity.lookAt(p.x,p.y,p.z);entity.rotateLocal(90,0,0);}}};
 }
 function emitter(name,{parent=root,layers=[LAYERID_WORLD],color='#ff8b32',count=24,localSpace=true,loop=true,lifetime=.7,velocity=[0,.16,0],spread=.02,scale=.035,flameSprite=false,stretch=0}={}){
  const entity=new Entity(name);entity.enabled=false;parent.addChild(entity);if(!app.systems.particlesystem||device.deviceType==='null')return {entity,native:false,setColor(){},setEnabled(){},restart(){},burst(){}};
  const graph=hex=>{const c=new Color().fromString(hex);return new CurveSet([[0,c.r,1,c.r],[0,c.g,1,c.g],[0,c.b,1,c.b]]);};
  count=Math.floor(clamp(count,1,96));lifetime=clamp(lifetime,.15,3);const v=velocity.map(x=>Number.isFinite(x)?clamp(x,-8,8):0);
  entity.addComponent('particlesystem',{layers,numParticles:count,lifetime,rate:lifetime/count,loop,autoPlay:true,preWarm:loop,localSpace,lighting:false,depthWrite:false,colorMap:flameSprite?flame:soft,blendType:BLEND_ADDITIVEALPHA,emitterExtents:new Vec3(spread,spread,spread),velocityGraph:new CurveSet(v.map(x=>[0,x,1,x])),velocityGraph2:new CurveSet(v.map((x,i)=>[0,x+(i===1?.12:.18),1,x*.6])),colorGraph:graph(color),scaleGraph:new Curve([0,scale*.45,.18,scale,1,scale*.15]),alphaGraph:new Curve([0,0,.1,.8,.65,.45,1,0]),stretch,alignToMotion:stretch>0});let last=color;
  return {entity,native:true,setColor(hex){if(hex!==last){last=hex;entity.particlesystem.colorGraph=graph(hex);}},setEnabled(on){if(entity.enabled!==!!on)entity.enabled=!!on;},restart(){if(entity.enabled){entity.particlesystem.reset();entity.particlesystem.play();}},burst(){entity.enabled=true;entity.particlesystem.reset();entity.particlesystem.play();}};
 }
 return {root,meshEntity,emitter,material,get nativeParticles(){return !!app.systems.particlesystem&&device.deviceType!=='null';},dispose(){if(disposed)return;disposed=true;root.destroy();for(const m of materials.values())m.destroy();for(const mesh of meshes.values()){mesh.decRefCount();mesh.destroy();}soft.destroy();flame.destroy();}};
}
