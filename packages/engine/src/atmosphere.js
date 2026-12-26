import {Texture,PIXELFORMAT_SRGBA8,TEXTUREPROJECTION_CUBE,FILTER_LINEAR,FILTER_LINEAR_MIPMAP_LINEAR,ADDRESS_CLAMP_TO_EDGE,EnvLighting,Entity,Vec3,Curve,CurveSet,Color,FOG_EXP2,Mesh,MeshInstance,StandardMaterial,CULLFACE_NONE,PRIMITIVE_TRIANGLES,BLEND_NORMAL,LAYERID_WORLD,calculateNormals} from 'playcanvas';
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const blend=(a,b,t)=>a+(b-a)*t;
const random=seed=>()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const color=hex=>new Color().fromString(hex);
const modes=['auto','clear','rain','storm','fog'];
const fronts={clear:[0,0,0],rain:[.58,.24,0],storm:[1,.48,1],fog:[0,1,0]};
/** Generic deterministic fronts: one simulation time, no wall-time or render-pass clock. */
export function createAtmosphereWeather({seed=0,hour=23}={}){
  if(!Number.isFinite(hour)||hour<0||hour>=24||!Number.isInteger(seed))throw new TypeError('Invalid atmosphere seed/hour');
  const rng=random(seed),span=30+6*rng(),phase=7*rng(),interval=9+4*rng();let mode='auto',time=0,from=[0,0,0],transition=-Infinity,state;
  function sample(){const slot=time/span,index=Math.floor(slot)%4,route=['clear','rain','storm','fog'],first=fronts[mode==='auto'?route[index]:mode],second=fronts[mode==='auto'?route[(index+1)%4]:mode],amount=ease(((slot%1)-.53)/.47),k=ease((time-transition)/2.4);const [rain,fog,storm]=first.map((v,i)=>blend(from[i],blend(v,second[i],amount),k));const gust=.5+.3*Math.sin(time*1.42+phase)+.2*Math.sin(time*2.03),age=(time+phase)%interval;state={time,hour,mode,rain,fog,storm,wind:1+rain*.38+storm*(.5+gust*.66),flash:storm*ease(age/.075)*(1-ease((age-.075)/.59)),thunder:storm*ease((age-1.25)/.13)*(1-ease((age-1.4)/3.8))};return {...state};}
  sample();return {get state(){return {...state};},update(dt){if(!Number.isFinite(dt)||dt<0||dt>.25)throw new RangeError('Invalid weather tick');time+=dt;return sample();},set(modeName){if(!modes.includes(modeName))throw new RangeError('Unknown weather');from=[state.rain,state.fog,state.storm];transition=time;mode=modeName;return sample();}};
}
// Value noise and closed ridge ring geometry. Data-only adaptation of authored legacy terrain silhouette.
function noise(seed){const lattice=(x,z)=>{let v=seed^Math.imul(x,1597334677)^Math.imul(z,3812015801);v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b);return ((v^(v>>>16))>>>0)/2147483648-1;};return(x,z)=>{const i=Math.floor(x),j=Math.floor(z),u=ease(x-i),v=ease(z-j);return blend(blend(lattice(i,j),lattice(i+1,j),u),blend(lattice(i,j+1),lattice(i+1,j+1),u),v);};}
export function buildRidgeGeometry({seed=0,innerRadius,depth,height,segments=256,rows=12,colorNear='#172938',colorFar='#344f62',layer=0}){
 if(![innerRadius,depth,height].every(x=>Number.isFinite(x)&&x>0)||!Number.isInteger(segments)||segments<32||segments>512||!Number.isInteger(rows)||rows<4||rows>18)throw new RangeError('Invalid distant ridge dimensions');
 const field=noise(seed+layer*231),rng=random(seed^0x71c8),pos=[],indices=[];
 for(let k=0;k<segments;k++){const a=2*Math.PI*k/segments;for(let j=0;j<=rows;j++){const u=j/rows,r=innerRadius+u*depth,x=r*Math.cos(a),z=r*Math.sin(a),ridge=(l,b)=>1-Math.abs(field(x/l+b,z/l)),rough=.52*ridge(39,8)+.28*ridge(18,1)+.14*ridge(8,6)+.06*ridge(4,2),peak=.74+field(x/51,z/51)*.46;const y=-10+Math.sin(Math.PI*u)*(.82*height*rough*peak+12)+(rng()-.5)*2.2;pos.push(x,y,z);if(j<rows){const a=k*(rows+1)+j,b=((k+1)%segments)*(rows+1)+j;indices.push(a,b,a+1,b,b+1,a+1);}}}
 const normals=calculateNormals(pos,indices),from=color(colorNear),to=color(colorFar),colors=new Uint8Array(pos.length/3*4);
 for(let k=0;k<pos.length/3;k++){const y=pos[k*3+1],n=normals[k*3]*-.59+normals[k*3+1]*.42+normals[k*3+2]*-.67,c=blend(.1,ease(y/26),.8),shade=clamp(.8+n*.23,.55,1.1);colors.set([Math.round(clamp(blend(from.r,to.r,c)*shade)*255),Math.round(clamp(blend(from.g,to.g,c)*shade)*255),Math.round(clamp(blend(from.b,to.b,c)*shade)*255),255],4*k);}
 return {positions:new Float32Array(pos),indices:new Uint32Array(indices),normals:new Float32Array(normals),colors};
}
export async function loadNativeSkyCube(device,urls,{size=512}={}){
 if(!Array.isArray(urls)||urls.length!==6||!urls.every(x=>typeof x==='string')||!Number.isInteger(size)||size<64||size>1024)throw new TypeError('Expected six local cubemap faces');
 const images=await Promise.all(urls.map(async url=>{const image=new Image();image.src=url;await image.decode();if(image.width!==size||image.height!==size)throw Error('Unexpected cubemap dimensions');return image;}));
 const sky=new Texture(device,{name:'Atmosphere cube',width:size,height:size,cubemap:true,projection:TEXTUREPROJECTION_CUBE,format:PIXELFORMAT_SRGBA8,mipmaps:true,minFilter:FILTER_LINEAR_MIPMAP_LINEAR,magFilter:FILTER_LINEAR,addressU:ADDRESS_CLAMP_TO_EDGE,addressV:ADDRESS_CLAMP_TO_EDGE});sky.setSource(images);return sky;
}
/** Native scene environment. Pass preowned skybox only for native fixtures; real browser loads validated local faces. */
export async function attachAtmosphere(app,{profile,background=null,light=null,camera=null,lowQuality=false,skybox=null,environmentLighting=true}={}){
 if(!profile||!Array.isArray(profile.ridges)||!profile.fog||!profile.ambient||!profile.light)throw new TypeError('Atmosphere profile required');
 const scene=app.scene,device=app.graphicsDevice,weather=createAtmosphereWeather(profile),owned=!skybox,original={skybox:scene.skybox,envAtlas:scene.envAtlas,prefiltered:scene.prefilteredCubemaps.slice(),skyboxIntensity:scene.skyboxIntensity,fogType:scene.fog.type,fogColor:scene.fog.color.clone(),fogDensity:scene.fog.density,ambient:scene.ambientLight.clone(),background:background?.enabled,lightColor:light?.light?.color.clone(),lightIntensity:light?.light?.intensity,lightAngles:light?.getLocalEulerAngles().clone()};
 const root=new Entity('Atmosphere environment'),meshes=[],materials=[];let env=null,lightingSource=null,disposed=false,rain=null,fill=null,state=weather.state;
 const baseFog=color(profile.fog.color),baseAmbient=color(profile.ambient.color).mulScalar(profile.ambient.intensity),baseLight=color(profile.light.color),haze=color(profile.fog.stormColor??profile.fog.color);
 function dispose(){if(disposed)return;disposed=true;root.destroy();for(const m of materials)m.destroy();for(const mesh of meshes){mesh.decRefCount();mesh.destroy();}scene.skybox=original.skybox;if(env&&scene.envAtlas===env){if(original.prefiltered.length===6)scene.prefilteredCubemaps=original.prefiltered;else scene.envAtlas=original.envAtlas;}scene.skyboxIntensity=original.skyboxIntensity;scene.fog.type=original.fogType;scene.fog.color.copy(original.fogColor);scene.fog.density=original.fogDensity;scene.ambientLight.copy(original.ambient);if(background)background.enabled=original.background;if(light?.light){light.light.color=original.lightColor;light.light.intensity=original.lightIntensity;light.setLocalEulerAngles(original.lightAngles.x,original.lightAngles.y,original.lightAngles.z);}env?.destroy();lightingSource?.destroy();if(owned)skybox?.destroy();}
 try{
  skybox??=await loadNativeSkyCube(device,profile.faces,{size:profile.faceSize});if(!skybox.cubemap)throw Error('Expected native cubemap');
  if(environmentLighting&&device.deviceType!=='null'){lightingSource=EnvLighting.generateLightingSource(skybox,{size:64});env=EnvLighting.generateAtlas(lightingSource,{size:512,numReflectionSamples:128,numAmbientSamples:256});scene.envAtlas=env;lightingSource.destroy();lightingSource=null;}
  scene.skybox=skybox;scene.skyboxIntensity=profile.skyIntensity??1;scene.fog.type=FOG_EXP2;scene.fog.color.copy(baseFog);scene.fog.density=profile.fog.density;scene.ambientLight.copy(baseAmbient);
  if(light?.light){light.light.color=baseLight.clone();light.light.intensity=profile.light.intensity;if(profile.light.angles)light.setLocalEulerAngles(...profile.light.angles);}
  app.root.addChild(root);
  // A low, shadow-free bounce fill keeps PBR shadows readable even when
  // native IBL replaces the constant ambient term. Not a second sun.
  if(profile.fill){fill=new Entity('Atmosphere bounce fill');fill.addComponent('light',{type:'directional',color:color(profile.fill.color),intensity:profile.fill.intensity,castShadows:false});fill.setLocalEulerAngles(...profile.fill.angles);root.addChild(fill);}
  for(const [i,config] of profile.ridges.entries()){
    const data=buildRidgeGeometry({...config,seed:profile.seed,layer:i,segments:lowQuality?128:256,rows:lowQuality?8:12});const mesh=new Mesh(device);mesh.setPositions(data.positions);mesh.setNormals(data.normals);mesh.setColors32(data.colors);mesh.setIndices(data.indices);mesh.update(PRIMITIVE_TRIANGLES);mesh.incRefCount();meshes.push(mesh);const mat=new StandardMaterial();mat.name='Distant ridge '+i;mat.useLighting=false;mat.useFog=false;mat.diffuse=new Color(0,0,0);mat.emissive=new Color(1,1,1);mat.emissiveMapVertexColor=true;mat.cull=CULLFACE_NONE;mat.update();const node=new Entity('Distant ridge '+i);node.addComponent('render',{meshInstances:[new MeshInstance(mesh,mat)],castShadows:false,receiveShadows:false});root.addChild(node);materials.push(mat);
  }
  // Native local weather emitter: bounded world-space wrapping, actual depth testing.
  if(app.systems.particlesystem&&device.deviceType!=='null'){
    rain=new Entity('Atmosphere rainfall');rain.enabled=false;root.addChild(rain);const count=lowQuality?240:640;
    rain.addComponent('particlesystem',{numParticles:count,lifetime:1.35,rate:1.35/count,loop:true,preWarm:true,autoPlay:true,lighting:false,depthWrite:false,emitterExtents:new Vec3(20,14,20),wrap:true,wrapBounds:new Vec3(10,7,10),localSpace:false,alignToMotion:true,stretch:.2,velocityGraph:new CurveSet([[0,1.9,1,1.9],[0,-13,1,-13],[0,.817,1,.817]]),scaleGraph:new Curve([0,.016,1,.016]),colorGraph:new CurveSet([[0,.52,1,.52],[0,.72,1,.72],[0,.9,1,.9]]),alphaGraph:new Curve([0,0,.12,.42,.85,.26,1,0]),blendType:BLEND_NORMAL,layers:[LAYERID_WORLD]});
  }
  if(background)background.enabled=false;
 }catch(error){dispose();throw error;}
 function update(dt,eye=camera){if(disposed)return state;state=weather.update(dt);const cloud=clamp(state.rain*.69+state.fog*.48+state.storm*.15);scene.fog.color.lerp(baseFog,haze,cloud*.72);scene.fog.density=profile.fog.density*(1+state.fog*2.25+state.rain*.42);scene.ambientLight.copy(baseAmbient).mulScalar(1-cloud*.22+state.flash*.18);scene.skyboxIntensity=(profile.skyIntensity??1)*(1-cloud*.36+state.flash*.14);if(light?.light)light.light.intensity=profile.light.intensity*(1-cloud*.56+state.flash*.35);if(fill)fill.light.intensity=profile.fill.intensity*(1-cloud*.20+state.flash*.25);for(const m of materials){const strength=Math.round((1-cloud*.40)*40)/40;if(m.emissiveIntensity!==strength){m.emissiveIntensity=strength;m.update();}}if(rain){const p=eye?.getPosition?.()??eye;if(p&&[p.x,p.y,p.z].every(Number.isFinite))rain.setPosition(p.x,p.y+1,p.z);rain.enabled=state.rain>.02;}return {...state};}
 return {update,setWeather:mode=>weather.set(mode),get state(){return {...state};},get diagnostics(){return {skybox:scene.skybox===skybox,environmentLighting:!!env,ridges:meshes.length,bounceFill:!!fill,nativeParticles:!!rain,rainEnabled:!!rain?.enabled};},dispose};
}
