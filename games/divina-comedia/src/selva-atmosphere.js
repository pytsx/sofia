// Selva-specific art and night lighting. Scene authority remains game-owned.
// Original seed and hour from Travessia f23870a9; native graphical settings
// tuned separately from other worlds. This slice stays at night.
const urls=Object.freeze([
 new URL('../assets/atmosphere/night-px.png',import.meta.url).href,
 new URL('../assets/atmosphere/night-nx.png',import.meta.url).href,
 new URL('../assets/atmosphere/night-py.png',import.meta.url).href,
 new URL('../assets/atmosphere/night-ny.png',import.meta.url).href,
 new URL('../assets/atmosphere/night-pz.png',import.meta.url).href,
 new URL('../assets/atmosphere/night-nz.png',import.meta.url).href
]);
export function selvaAtmosphereProfile(seed=234890){return {
 seed,hour:23,faces:urls,faceSize:512,skyIntensity:.88,
 fog:{color:'#223e49',stormColor:'#3b5668',density:.021},
 ambient:{color:'#91aab7',intensity:.48},
 light:{color:'#a2dafa',intensity:1.95,angles:[45,-26,21]},
 fill:{color:'#a3b7cc',intensity:.42,angles:[30,154,-10]},
 ridges:[
  {innerRadius:87,depth:68,height:66,colorNear:'#122632',colorFar:'#274458'},
  {innerRadius:146,depth:98,height:97,colorNear:'#284154',colorFar:'#40677d'}
 ]
};}
