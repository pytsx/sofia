import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createHeadlessRuntime} from '@sofia/engine';
import {ADDRESS_REPEAT,ADDRESS_CLAMP_TO_EDGE,BLEND_ADDITIVEALPHA,PIXELFORMAT_RGBA8} from '@sofia/engine/playcanvas';
import {buildLegacySelva} from '../src/legacy-selva.js';
import {riverNormalPixels,RIVER_NORMAL_SIZE} from '../src/legacy-selva-surface.js';
import {markerGlowPixels,markerPose} from '../src/legacy-selva-markers.js';
import sources from '../assets/parity/surface/sources.json' with {type:'json'};

// Read the actual original JPEG headers without a browser or decoder. Asset
// byte integrity and dimensions are independent of GPU texture loading.
function jpegSize(b){
 assert.equal(b.readUInt16BE(0),0xffd8);
 for(let i=2;i<b.length;){
  assert.equal(b[i++],255);let m=b[i++];while(m===255)m=b[i++];
  if(m===0xd9||m===0xda)break;
  if(m===0xd8||m===0x01||(m>=0xd0&&m<=0xd7))continue;
  const size=b.readUInt16BE(i);
  if([0xc0,0xc1,0xc2,0xc3].includes(m))return [b.readUInt16BE(i+5),b.readUInt16BE(i+3)];
  i+=size;
 }
 throw Error('No JPEG dimensions');
}
test('original CC0 PBR source bytes and bounded 1K dimensions are verified',async()=>{
 assert.equal(sources.length,6);assert.equal(sources.filter(x=>x.reused).length,1);
 for(const source of sources){
  const bytes=await readFile(new URL('../assets/parity/surface/'+source.file,import.meta.url));
  assert.equal(source.license,'CC0-1.0');assert.equal(bytes.length,source.size);
  assert.equal(createHash('md5').update(bytes).digest('hex'),source.md5);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);
  assert.deepEqual(jpegSize(bytes),[1024,1024]);
 }
});
test('the periodic ripple texture is original, deterministic, normalized tangent normals and non-flat',()=>{
 const a=riverNormalPixels(),b=riverNormalPixels();
 assert.deepEqual(a,b);assert.equal(a.length,RIVER_NORMAL_SIZE**2*4);
 let minX=255,maxX=0,maxEdge=0,minZ=255;
 for(let i=0;i<a.length;i+=4){
  const v=[a[i],a[i+1],a[i+2]].map(x=>2*x/255-1);
  assert.ok(Math.abs(Math.hypot(...v)-1)<.014);assert.equal(a[i+3],255);
  minX=Math.min(minX,a[i]);maxX=Math.max(maxX,a[i]);minZ=Math.min(minZ,a[i+2]);
 }
 for(let y=0;y<RIVER_NORMAL_SIZE;y++){
  const l=y*RIVER_NORMAL_SIZE*4,r=l+(RIVER_NORMAL_SIZE-1)*4;
  maxEdge=Math.max(maxEdge,Math.abs(a[l]-a[r]),Math.abs(a[l+1]-a[r+1]));
 }
 assert.ok(maxX-minX>80&&minZ<250);assert.ok(maxEdge<9,'ripple seam is continuous across tile boundary');
 assert.throws(()=>riverNormalPixels(1024),/bounded/);
 const glow=markerGlowPixels();
 assert.equal(glow.length,64*64*4);assert.equal(glow[3],0);
 assert.ok(glow[(32*64+32)*4+3]>250);
});
test('actual native surface materials preserve geometry and advance shared-clock uniform state only',async()=>{
 for(const lowQuality of [false,true]){
  const rt=createHeadlessRuntime(),world=buildLegacySelva(rt.app,{lowQuality});
  try{
   assert.deepEqual(await world.ready,[],'headless skips only external browser image loading');
   const root=rt.app.root.findByName('Selva Escura — Travessia 234890');
   const river=root.findByName('Rio original — margem e profundidade').render.meshInstances[0];
   const mat=river.material,geo=river.mesh,pos=[],original=[];
   geo.getPositions(original);
   assert.equal(mat.normalMap.width,256);assert.equal(mat.normalMap.height,256);
   assert.equal(mat.normalMap.format,PIXELFORMAT_RGBA8);assert.equal(mat.normalMap.srgb,false);
   assert.equal(mat.normalMap.addressU,ADDRESS_REPEAT);assert.ok(mat.normalMap.mipmaps);
   assert.equal(mat.normalDetailMap,lowQuality?null:mat.normalMap);
   assert.equal(mat.useMetalness,true);assert.equal(mat.metalness,0);assert.equal(mat.glossInvert,true);
   assert.equal(mat.refraction,0);assert.equal(mat.useDynamicRefraction,false);
   const ground=root.children.filter(e=>e.name.startsWith('Relevo original — '));
   for(const e of ground){
    const m=e.render.meshInstances[0].material;
    assert.equal(m.useMetalness,true);assert.equal(m.glossInvert,true);assert.equal(m.glossMapChannel,'r');assert.ok(m.bumpiness>.6);
   }
   // Pinned native 2.25.0 prepare resolves the material transform uniforms;
   // inspecting this internal value in the test proves offsets reach the
   // shader-side transform, not merely a detached JavaScript Vec2.
   mat.prepareForRender(rt.app.graphicsDevice,rt.app.scene);
   const beforeTransform=Array.from(mat._mapTransforms._values.get('normal'));
   const previous=mat.updateVersion;
   assert.equal(world.updateSurface({time:0,rain:0}),false);
   assert.equal(world.updateSurface({time:2,rain:.5}),true);
   assert.ok(mat.updateVersion>previous,'native prepared uniform version must advance');
   assert.ok(Math.abs(mat.normalMapOffset.x-.53096)<1e-9);assert.ok(Math.abs(mat.normalMapOffset.y-.96392)<1e-9);
   mat.prepareForRender(rt.app.graphicsDevice,rt.app.scene);
   const nativeTransform=Array.from(mat._mapTransforms._values.get('normal'));
   assert.notDeepEqual(nativeTransform,beforeTransform);assert.ok(Math.abs(nativeTransform[2]-.53096)<1e-6);
   if(!lowQuality)assert.ok(Math.abs(mat.normalDetailMapOffset.x-.0876)<1e-9);
   const version=mat.updateVersion;
   assert.equal(world.updateSurface({time:2,rain:.5}),false);assert.equal(mat.updateVersion,version);
   assert.equal(world.updateSurface({time:NaN,rain:1}),false);
   assert.equal(world.updateSurface({time:3600,rain:Infinity}),true);
   assert.ok(mat.normalMapOffset.x>=0&&mat.normalMapOffset.x<1&&mat.normalMapOffset.y>=0&&mat.normalMapOffset.y<1);
   assert.ok(mat.gloss>=.19&&mat.gloss<=.27);
   geo.getPositions(pos);assert.deepEqual(pos,original,'visual ripples never change the original water mesh');
   assert.equal(world.colliders.length,224);assert.equal(world.diagnostics.terrainVertices,37249);
   // Actual native geometry, transform and glow state for the original
   // first quest rune, driven by the same absolute simulation time.
   world.update({x:0,y:2,z:28},{time:.4,rain:.5});
   const item=world.legacy.items[0],rune=root.findByName('Runa do farol 1'),aura=root.findByName('Aura do farol 1');
   const pose=markerPose(.4,item.id,{active:true});
   assert.ok(Math.abs(rune.getPosition().y-item.y-pose.y)<1e-5);
   assert.ok(Math.abs(rune.getLocalScale().x-pose.pulse)<1e-6);
   assert.equal(aura.render.meshInstances[0].material.blendType,BLEND_ADDITIVEALPHA);
   const glow=aura.render.meshInstances[0].material.opacityMap;
   assert.equal(glow.width,64);assert.equal(glow.addressU,ADDRESS_CLAMP_TO_EDGE);
   assert.equal(aura.render.meshInstances[0].material.depthWrite,false);
   assert.equal(aura.render.meshInstances[0].material.depthTest,true);
   world.setFarol(0,true);world.update({x:0,y:2,z:28},{time:.4,rain:.5});
   assert.equal(rune.getLocalScale().x,1);
   assert.ok(root.findByName('Runa do farol 2').getLocalScale().x>1);
  }finally{world.destroy();world.destroy();assert.equal(rt.app.root.children.length,0);rt.dispose();}
 }
});
