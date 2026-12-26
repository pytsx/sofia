import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
const root=new URL('../public/assets/characters/',import.meta.url)
const load=async name=>readFile(new URL(name,root))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
function parse(b) {
  assert.equal(b.readUInt32LE(0),0x46546c67)
  assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length)
  const n=b.readUInt32LE(12);assert.equal(b.readUInt32LE(16),0x4e4f534a)
  const doc=JSON.parse(b.subarray(20,20+n));assert.equal(b.readUInt32LE(24+n),0x004e4942)
  assert.equal(28+n+b.readUInt32LE(20+n),b.length)
  assert.equal(doc.buffers.length,1);assert.ok(!doc.buffers[0].uri)
  return {doc,bin:b.subarray(28+n)}
}
const bodyBytes=await load('humanoid.glb'),armBytes=await load('first-person-arms.glb')
const body=parse(bodyBytes),arm=parse(armBytes)
const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},size={5121:1,5123:2,5125:4,5126:4}
function rows({doc,bin},i) {
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],n=width[a.type]*size[a.componentType]
  const o=(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??n
  assert.ok(o+(a.count-1)*stride+n<=(v.byteOffset??0)+v.byteLength)
  return Array.from({length:a.count},(_,k)=>bin.subarray(o+k*stride,o+k*stride+n))
}
const floats=row=>Array.from({length:row.length/4},(_,i)=>row.readFloatLE(i*4))
function meshNode(doc){return doc.nodes.find(n=>n.name==='SuperHero_Male')}
test('official pinned CC0 derived humanoid and arms are local, exact and native rigged',async()=>{
  assert.equal(sha(bodyBytes),'87cba330e9aae0841ee4886ee68955c7fe5a486df1b0686fab000353434485c3')
  assert.equal(sha(armBytes),'5c6a1d266195b85c8e8930cd6a17cd3ebc70113e5a3d1f7f28cf9556a5d8148e')
  const license=await load('HUMANOID-LICENSE.txt')
  assert.equal(sha(license),'52b2a2ad3ffd1dc670b56fc175d83d71124e8f926af9c176d0509ba2ee208170')
  assert.match(license.toString(),/CC0 1.0/)
  assert.equal(body.doc.nodes.filter(n=>n.mesh!==undefined).length,3)
  assert.equal(arm.doc.nodes.filter(n=>n.mesh!==undefined).length,1)
  const skin=body.doc.skins[meshNode(body.doc).skin]
  assert.equal(skin.joints.length,66)
  assert.deepEqual(arm.doc.skins[meshNode(arm.doc).skin],skin)
  assert.deepEqual(body.doc.animations.map(a=>a.name),['Idle','Walk','Run','SwordIdle','SwordSlash','SwordBlock','CastReach','CastSweep'])
  assert.deepEqual(arm.doc.animations.slice(0,3),body.doc.animations.slice(0,3))
  assert.deepEqual(arm.doc.animations.map(a=>a.name),['Idle','Walk','Run','Guard','SwordIdle','SwordSlash','SwordBlock','CastReach','CastSweep'])
})
test('the arms render only original forearm/hand faces with unchanged weights and material-only trim',()=>{
  const n=meshNode(body.doc),src=body.doc.meshes[n.mesh].primitives[0]
  const dst=arm.doc.meshes[meshNode(arm.doc).mesh].primitives
  assert.equal(dst.length,3)
  const jointNames=body.doc.skins[n.skin].joints.map(i=>body.doc.nodes[i].name)
  const allowed=new Set(jointNames.map((name,i)=>/^(lowerarm_|hand_|index_|middle_|ring_|pinky_|thumb_)/.test(name)?i:-1).filter(i=>i>=0))
  const js=rows(body,src.attributes.JOINTS_0),ws=rows(body,src.attributes.WEIGHTS_0).map(floats)
  const armVertex=js.map((j,i)=>[...j].reduce((sum,id,k)=>sum+(allowed.has(id)?ws[i][k]:0),0)>=.5)
  const srcIndices=rows(body,src.indices).map(v=>v.readUInt16LE(0))
  const keep=[]
  for(let i=0;i<srcIndices.length;i+=3){const face=srcIndices.slice(i,i+3);if(face.every(v=>armVertex[v]))keep.push(face)}
  const used=[...new Set(keep.flat())].sort((a,b)=>a-b)
  assert.equal(used.length,2528);assert.equal(keep.length,3992)
  const expectedFaces=keep.map(face=>face.join(',')).sort()
  const actualFaces=[]
  for(const primitive of dst){
    assert.deepEqual(primitive.attributes,dst[0].attributes)
    const material=arm.doc.materials[primitive.material].name
    assert.match(material,/^Arms_(skin|navy|bronze)$/)
    const indices=rows(arm,primitive.indices).map(v=>used[v.readUInt16LE(0)])
    for(let i=0;i<indices.length;i+=3)actualFaces.push(indices.slice(i,i+3).join(','))
  }
  assert.deepEqual(actualFaces.sort(),expectedFaces)
  for(const [key,sourceIndex] of Object.entries(src.attributes)){
    const source=rows(body,sourceIndex),target=rows(arm,dst[0].attributes[key])
    assert.equal(target.length,used.length)
    for(let i=0;i<used.length;i++)assert.ok(target[i].equals(source[used[i]]),key+' original vertex '+i)
  }
})
test('native locomotive clips contain changing rotations and closed horizontal pelvis travel; Guard is a held source pose',()=>{
  for(const clip of body.doc.animations){
    assert.equal(clip.channels.length,67)
    assert.equal(clip.channels.filter(c=>c.target.path==='rotation').length,66)
    let changing=false
    for(const sampler of clip.samplers){
      const data=rows(body,sampler.output).map(floats)
      assert.ok(data.flat().every(Number.isFinite))
      changing ||= data.some(v=>v.some((x,i)=>Math.abs(x-data[0][i])>1e-5))
    }
    assert.ok(changing)
    if(clip.name!=='Idle'){
      const c=clip.channels.find(c=>c.target.path==='translation')
      assert.equal(body.doc.nodes[c.target.node].name,'pelvis')
      const values=rows(body,clip.samplers[c.sampler].output).map(floats)
      assert.ok([0,1].every(i=>Math.abs(values[0][i]-values.at(-1)[i])<1e-6))
    }
  }
  const guard=arm.doc.animations.find(a=>a.name==='Guard')
  assert.equal(guard.extras.source,'GLB/Punch_jab_left_2.glb')
  assert.equal(guard.channels.length,67)
  assert.equal(guard.channels.filter(c=>c.target.path==='rotation').length,66)
  for(const sampler of guard.samplers){
    const time=rows(arm,sampler.input).map(floats).flat()
    assert.deepEqual(time,[0,1])
    const values=rows(arm,sampler.output)
    assert.equal(values.length,2);assert.ok(values[0].equals(values[1]))
  }
})
