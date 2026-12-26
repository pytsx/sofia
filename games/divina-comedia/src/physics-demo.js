import {Entity,StandardMaterial,Color} from '@sofia/engine/playcanvas';

/** Explicit diagnostic only. This sphere is not an original game asset or a
 * quest object. Its native dynamic transform is owned solely by Rapier. */
export function createPhysicsDemo(app,physics,forest){
  const radius=.25,x=forest.spawn.x,z=forest.spawn.z-2;
  const position={x,y:forest.heightAt(x,z)+.8,z};
  const material=new StandardMaterial();material.name='Physics test marker';
  material.diffuse=new Color(.82,.42,.075);material.roughness=.85;material.update();
  const entity=new Entity('Esfera de teste físico — experimental');
  entity.addComponent('render',{type:'sphere',material,castShadows:true,receiveShadows:true});
  entity.setLocalScale(radius*2,radius*2,radius*2);app.root.addChild(entity);
  let body=null,disposed=false;
  function reset(){if(disposed)return;body?.dispose();body=physics.addDynamicSphere(entity,{position,radius,mass:2});}
  function dispose(){if(disposed)return;disposed=true;body?.dispose();entity.destroy();material.destroy();}
  try{reset();}catch(error){dispose();throw error;}
  return {reset,dispose,entity,position:()=>body?.position??null};
}
