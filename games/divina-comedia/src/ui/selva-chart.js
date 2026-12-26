/** Game-owned read-only map. Samples the very same native terrain that the
 * movement/controller uses, without inventing a second height field. */
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function buildChartData(map,size=280){
 if(!Number.isInteger(size)||size<32||size>560||typeof map?.heightAt!=='function'||typeof map?.depthAt!=='function')throw TypeError('Invalid chart');
 const {bounds}=map,span=bounds.maxX-bounds.minX,range=bounds.maxZ-bounds.minZ;
 const bed=map.bedAt??map.heightAt,pixels=new Uint8ClampedArray(size*size*4);
 for(let j=0;j<size;j++)for(let k=0;k<size;k++){
   const x=bounds.minX+k/size*span,z=bounds.minZ+j/size*range,y=bed(x,z);
   const light=clamp(.75+(y-bed(x-.5,z-.5))*.56+.008*y,.3,1.28);
   const contour=Math.abs(y/2-Math.round(y/2))<.027?.72:1,wet=map.depthAt(x,z)>0;
   const colors=wet?[49,117,139]:[174,148,102],i=(j*size+k)*4;
   for(let b=0;b<3;b++)pixels[i+b]=colors[b]*light*(wet?1:contour);
   pixels[i+3]=255;
 }
 return {size,pixels,bounds,span,range,seed:map.legacy.seed,crossing:map.legacy.crossing};
}
export function createSelvaChart(doc,map,snapshot){
 const source=buildChartData(map),chart=doc.createElement('canvas');chart.width=chart.height=source.size;
 chart.setAttribute('aria-label','Carta topográfica: posição, rio, ponte, faróis e passagem');
 const c=chart.getContext('2d');
 if(!c)return chart;
 const image=c.createImageData(source.size,source.size);image.data.set(source.pixels);c.putImageData(image,0,0);
 c.save();c.scale(source.size/source.span,source.size/source.range);c.translate(-source.bounds.minX,-source.bounds.minZ);
 c.fillStyle='#24251e85';
 for(const o of map.colliders){c.beginPath();c.arc(o.x,o.z,o.radius,0,Math.PI*2);c.fill();}
 if(typeof map.pathAt==='function'){c.strokeStyle='#ffedbaae';c.lineWidth=.42;c.setLineDash([1,.7]);c.beginPath();for(let z=-43;z<=43;z++){const x=map.pathAt(z);if(z===-43)c.moveTo(x,z);else c.lineTo(x,z);}c.stroke();c.setLineDash([]);}
 c.fillStyle='#3b261c';c.fillRect(-2.1,source.crossing-8,4.2,16);c.fillStyle='#dcc39b';c.fillRect(-1.6,source.crossing-8,3.2,16);
 const dot=(p,color,r)=>{if(!p)return;c.beginPath();c.arc(p.x,p.z,r,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle='#181a1e';c.lineWidth=.45;c.stroke();};
 dot(snapshot.exit,'#f9f4de',1.5);for(const p of snapshot.torches??[])if(!p.lit)dot(p,'#f4cf6a',.98);dot(snapshot.guide,'#88f4d7',1);
 if(snapshot.mission?.target){const p=snapshot.mission.target;c.beginPath();c.arc(p.x,p.z,2.36,0,Math.PI*2);c.strokeStyle='#ffe287';c.lineWidth=.65;c.stroke();}
 const player=snapshot.player;if(player?.position){c.translate(player.position.x,player.position.z);c.rotate(player.yaw);c.beginPath();c.moveTo(0,-2.8);c.lineTo(1.85,2);c.lineTo(0,1.3);c.lineTo(-1.85,2);c.closePath();c.fillStyle='#fff';c.strokeStyle='#132d42';c.stroke();c.fill();}
 c.restore();c.fillStyle='#191d22';c.font='bold 12px serif';c.fillText('N',source.size/2-4,14);c.fillRect(9,source.size-9,source.size/source.span*20,2);c.fillText('20 m',20,source.size-14);
 return chart;
}
