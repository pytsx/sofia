/** Exploration is spatial: the two landmarks are part of the same world.
 * Interacting changes only narrative state, never position or terrain. */
export const initialJourney=()=>({entranceSeen:false,lowerSeen:false});
const distance=(position,landmark)=>Math.hypot(position.x-landmark.x,position.y-landmark.y,position.z-landmark.z);
export function journeyView(journey,landmarks,position){
  const current=journey.lowerSeen?'lower':journey.entranceSeen?'lower':'entrance';
  const nearLower=distance(position,landmarks.lower)<=3;
  const nearEntrance=distance(position,landmarks.entrance)<=3;
  return {
    current,distance:distance(position,landmarks[current]),
    nearby:nearLower&&!journey.lowerSeen?'lower':nearEntrance&&!journey.entranceSeen?'entrance':null,
    title:journey.lowerSeen?'O primeiro limiar foi alcançado':journey.entranceSeen?'Siga a passagem descendente':'Encontre o vestígio de luz',
    completed:journey.lowerSeen
  };
}
export function inspectLandmark(journey,landmarks,position){
  const {nearby}=journeyView(journey,landmarks,position);
  if(nearby==='entrance')return {journey:{...journey,entranceSeen:true},message:'Além das ruínas, a pedra abre uma passagem para as profundezas. O caminho continua a pé.'};
  if(nearby==='lower')return {journey:{...journey,lowerSeen:true},message:'O limiar da descida. A floresta ficou acima, mas o caminho de volta permanece aberto.'};
  return {journey,message:null};
}
