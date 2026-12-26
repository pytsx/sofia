import * as pc from '@sofia/engine/playcanvas';

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const gradient=[[0,1],[.09,1],[.25,.52],[.52,.11],[1,0]];
// Original Travessia's authored radial glow profile, expressed as a native
// texture. No copied shader and no generated image/download required.
export function markerGlowPixels(size=64){
  const out=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const d=clamp(Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2)),0,1);
    let i=1;while(i<gradient.length-1&&d>gradient[i][0])i++;
    const [a,b]=gradient[i-1],[c,e]=gradient[i],opacity=b+(e-b)*(d-a)/(c-a);
    const k=(y*size+x)*4;out[k]=out[k+1]=out[k+2]=255;out[k+3]=Math.round(opacity*255);
  }
  return out;
}
export function createSelvaMarkerGlow(device){
  const texture=new pc.Texture(device,{name:'Selva — brilho radial original',width:64,height:64,format:pc.PIXELFORMAT_RGBA8,
    srgb:false,mipmaps:true,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE,
    minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR});
  texture.lock().set(markerGlowPixels());texture.unlock();
  return texture;
}
export function markerPose(time,id,{active=false}={}){
  if(!Number.isFinite(time)||time<0||!Number.isInteger(id))return null;
  return {y:1.52+.12*Math.sin(2*time+id),yaw:(1.41*time*180/Math.PI)%360,pulse:active?1+.14*Math.sin(3*time):1};
}
