import * as pc from '@sofia/engine/playcanvas';

// The exact canonical map geometry, heights and collisions are never edited.
// All surface effects are native PlayCanvas StandardMaterial PBR texture slots.
const urls={
  soil:{
    normal:new URL('../assets/parity/surface/rocky-terrain-normal.jpg',import.meta.url).href,
    rough:new URL('../assets/parity/surface/rocky-terrain-rough.jpg',import.meta.url).href,
  },
  trail:{
    // Already bundled by the user's layered-forest prototype: reuse its exact
    // source-verified Forest Ground 04 GL normal map, not another duplicate.
    normal:new URL('../assets/forest/forest-ground-normal.jpg',import.meta.url).href,
    rough:new URL('../assets/parity/surface/forest-ground-rough.jpg',import.meta.url).href,
  },
  rock:{
    normal:new URL('../assets/parity/surface/mossy-rock-normal.jpg',import.meta.url).href,
    rough:new URL('../assets/parity/surface/mossy-rock-rough.jpg',import.meta.url).href,
  }
};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const wrap=x=>x-Math.floor(x);
const TAU=Math.PI*2;
const frequencies=[
  // Integer wavevectors give exact periodic tiling in both UV axes. The
  // amplitude weights are physical height derivatives, not animated geometry.
  [1,2,.018,.31],[2,-1,.015,1.07],[3,1,.009,2.61],
  [1,-3,.010,.91],[4,3,.004,1.38],[5,-2,.003,2.94]
];
export const RIVER_NORMAL_SIZE=256;
export function riverNormalPixels(size=RIVER_NORMAL_SIZE){
  if(!Number.isInteger(size)||size<16||size>512)throw RangeError('Invalid bounded water normal texture size');
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    // Pixel centers avoid duplicating the edge sample; the texture's repeat
    // sampler interpolates the continuous analytic field across its seam.
    const u=(x+.5)/size,v=(y+.5)/size;
    let dx=0,dy=0;
    for(const [ku,kv,amp,phase] of frequencies){
      const slope=amp*TAU*Math.cos(TAU*(ku*u+kv*v)+phase);
      dx+=ku*slope;dy+=kv*slope;
    }
    const inv=1/Math.hypot(dx,dy,1),k=(y*size+x)*4;
    pixels[k]=Math.round((-dx*inv*.5+.5)*255);
    pixels[k+1]=Math.round((-dy*inv*.5+.5)*255);
    pixels[k+2]=Math.round((inv*.5+.5)*255);
    pixels[k+3]=255;
  }
  return pixels;
}
function waterNormal(device){
  const texture=new pc.Texture(device,{
    name:'Selva — normal de ondulação periódica (original)',
    width:RIVER_NORMAL_SIZE,height:RIVER_NORMAL_SIZE,format:pc.PIXELFORMAT_RGBA8,
    srgb:false,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT,
    anisotropy:Math.min(4,device.maxAnisotropy||1)
  });
  texture.lock().set(riverNormalPixels());texture.unlock();
  return texture;
}
const roughness={
  soil:{fallback:.86,bump:.72},
  trail:{fallback:.81,bump:.64},
  rock:{fallback:.77,bump:.88},
  masonry:{fallback:.81,bump:.48}
};
function configureGround(material,kind){
  const profile=roughness[kind];if(!profile)throw TypeError('Unknown Selva surface material');
  // Native PBR dielectric. The legacy texture image is sRGB (the original
  // Travessia marked it SRGBColorSpace); the data maps remain linear.
  material.useMetalness=true;material.metalness=0;
  material.glossInvert=true;material.gloss=profile.fallback;
  material.glossMapChannel='r';material.bumpiness=profile.bump;
  material.update();
}
function configureRiver(material,normal,lowQuality){
  material.useMetalness=true;material.metalness=0;
  material.glossInvert=true;material.gloss=.19;
  // Water IOR ~1.333; use native Fresnel dielectric response. Do not enable
  // a costly screen-grab/reflection or claim unavailable planar reflections.
  material.refractionIndex=1/1.333;material.refraction=0;material.useDynamicRefraction=false;
  material.opacity=.80;material.opacityFadesSpecular=false;
  material.normalMap=normal;material.bumpiness=.39;
  material.normalMapTiling.set(.82,.82);
  if(!lowQuality){
    material.normalDetailMap=normal;
    material.normalDetailMapTiling.set(2.2,2.2);
    material.normalDetailMapRotation=27;
    material.normalDetailMapBumpiness=.31;
  }
  material.update();
}
// Attach external material assets after app initialization. Each URL is loaded
// once, and all references are owned by this disposable surface controller.
export function createLegacySelvaSurface(app,{ground,water,masonry=[],lowQuality=false}={}){
  if(!Array.isArray(ground)||ground.length!==3||!water)throw TypeError('Selva surface materials required');
  const device=app.graphicsDevice,normal=waterNormal(device),owned=new Set(),pending=new Map();
  const configured=[...ground.map((mat,i)=>({mat,kind:['soil','trail','rock'][i]})),...masonry.map(mat=>({mat,kind:'masonry'}))];
  let disposed=false,lastTime=NaN,lastRain=NaN;
  const tasks=[];
  for(const {mat,kind} of configured)configureGround(mat,kind);
  configureRiver(water,normal,lowQuality);
  const load=url=>{
    if(!pending.has(url))pending.set(url,new Promise(resolve=>{
      app.assets.loadFromUrl(url,'texture',(error,asset)=>{
        if(error||!asset||!asset.resource){resolve(null);return;}
        if(disposed){asset.unload();app.assets.remove(asset);resolve(null);return;}
        owned.add(asset);
        const tex=asset.resource;tex.srgb=false;
        tex.addressU=pc.ADDRESS_MIRRORED_REPEAT;tex.addressV=pc.ADDRESS_MIRRORED_REPEAT;
        tex.anisotropy=Math.min(4,device.maxAnisotropy||1);
        resolve(tex);
      });
    }));
    return pending.get(url);
  };
  if(device.deviceType!==pc.DEVICETYPE_NULL)for(const entry of configured){
    const {mat,kind}=entry,source=urls[kind==='masonry'?'rock':kind];
    tasks.push(load(source.normal).then(tex=>{
      if(!tex||disposed)return false;
      mat.normalMap=tex;mat.update();return true;
    }));
    if(!lowQuality)tasks.push(load(source.rough).then(tex=>{
      if(!tex||disposed)return false;
      mat.glossMap=tex;mat.gloss=1-.22*(Number.isFinite(lastRain)?lastRain:0);
      mat.update();return true;
    }));
  }
  function update(state){
    if(disposed||!Number.isFinite(state?.time)||state.time<0)return false;
    const time=state.time,rain=clamp(Number.isFinite(state.rain)?state.rain:0,0,1);
    if(time===lastTime&&rain===lastRain)return false;
    // Use the one simulation clock supplied by the host. Absolute offsets
    // are deterministic and bounded to [0,1), including long sessions.
    // River flow is the original +.52,+.04 m/s; the map UVs repeat .55/m.
    const currentX=.52,currentZ=.04,uvScale=.55;
    water.normalMapOffset.set(wrap(-currentX*uvScale*.82*time),wrap(-currentZ*uvScale*.82*time));
    if(!lowQuality)water.normalDetailMapOffset.set(
      wrap((-currentX*uvScale*2.2+.018)*time+.31),
      wrap((-currentZ*uvScale*2.2-.024)*time+.19)
    );
    if(rain!==lastRain){
      water.bumpiness=.39+.12*rain;
      if(!lowQuality)water.normalDetailMapBumpiness=.31+.13*rain;
      water.gloss=.19+.08*rain;
      // Wet surfaces become a little smoother. No change to diffuse colors,
      // terrain support or physics; the same roughness texture remains bound.
      for(const {mat,kind} of configured){mat.gloss=(mat.glossMap?1:roughness[kind].fallback)*(1-.22*rain);mat.update();}
    }
    // Native update() increments the prepared-uniform version. Transform
    // offsets do not invalidate shader variants unless map grouping changes;
    // stable non-unit tiling keeps the same UV transform uniforms active.
    water.update();
    lastTime=time;lastRain=rain;return true;
  }
  const ready=Promise.all(tasks);
  update({time:0,rain:0});
  return {
    ready,update,
    diagnostics:Object.freeze({
      profile:lowQuality?'low':'full',riverNormalSize:RIVER_NORMAL_SIZE,
      riverNormalTextureCount:1,riverNormalSamples:lowQuality?1:2,
      externalNormalTextures:3,externalRoughnessTextures:lowQuality?0:3,
      materialCount:configured.length+1
    }),
    destroy(){
      if(disposed)return;disposed=true;
      normal.destroy();
      for(const asset of owned){asset.unload();app.assets.remove(asset);}
      owned.clear();pending.clear();
    }
  };
}
