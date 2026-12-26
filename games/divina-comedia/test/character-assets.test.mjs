import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const root = new URL('../public/assets/characters/', import.meta.url)
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const bytes = await readFile(new URL('knight.glb', root))
const license = await readFile(new URL('KNIGHT-LICENSE.txt', root))

function parse(bytes) {
  assert.equal(bytes.readUInt32LE(0),0x46546c67)
  assert.equal(bytes.readUInt32LE(4),2)
  assert.equal(bytes.readUInt32LE(8),bytes.length)
  const jsonBytes=bytes.readUInt32LE(12)
  assert.equal(bytes.readUInt32LE(16),0x4e4f534a)
  const doc=JSON.parse(bytes.subarray(20,20+jsonBytes).toString('utf8'))
  const binStart=20+jsonBytes
  assert.equal(bytes.readUInt32LE(binStart+4),0x004e4942)
  assert.equal(binStart+8+bytes.readUInt32LE(binStart),bytes.length)
  return {doc,bin:bytes.subarray(binStart+8)}
}
const {doc,bin}=parse(bytes)
function floats(index) {
  const a=doc.accessors[index],view=doc.bufferViews[a.bufferView]
  const width={SCALAR:1,VEC3:3,VEC4:4}[a.type]
  assert.ok(width)
  assert.equal(a.componentType,5126)
  const stride=view.byteStride??width*4,offset=(view.byteOffset??0)+(a.byteOffset??0)
  assert.equal(view.buffer,0)
  assert.ok(offset+(a.count-1)*stride+width*4 <= (view.byteOffset??0)+view.byteLength)
  return Array.from({length:a.count},(_,i)=>Array.from({length:width},(_,k)=>bin.readFloatLE(offset+i*stride+k*4)))
}

test('Knight is the exact creator GLB and CC0 license pinned to official source',()=>{
  assert.equal(sha256(bytes),'60428e3abc09ba83e595d256e3af8c5c976b46cdae599f0802fc82b4a3445168')
  assert.equal(sha256(license),'ae322141814056dda0deea7540d74c41d87aee1da319977cd1bd84ee5a923629')
  assert.match(license.toString(),/Kay Lousberg/)
  assert.match(license.toString(),/Creative Commons Zero, CC0/)
  assert.equal(doc.asset.version,'2.0')
  assert.equal(doc.buffers.length,1)
  assert.ok(!Object.hasOwn(doc.buffers[0],'uri'))
  assert.ok(doc.buffers[0].byteLength<=bin.length)
  assert.equal(doc.images.length,1)
  const image=doc.images[0]
  assert.equal(image.mimeType,'image/png')
  assert.ok(!Object.hasOwn(image,'uri'))
  const view=doc.bufferViews[image.bufferView], offset=view.byteOffset??0
  assert.equal(bin.subarray(offset,offset+8).toString('hex'),'89504e470d0a1a0a')
  assert.ok(offset+view.byteLength<=bin.length)
  assert.equal(doc.skins.length,1)
  assert.equal(doc.skins[0].joints.length,41)
  assert.equal(doc.nodes.filter(node=>node.skin===0).length,6)
  assert.equal(doc.animations.length,76)
})

test('genuine idle/walk/run clips animate the native skin with in-place horizontal root',()=>{
  const rootIndex=doc.nodes.findIndex(node=>node.name==='root')
  assert.ok(rootIndex>=0)
  for(const [name,duration] of [['Idle',1.0666667],['Walking_A',1.0666667],['Running_A',0.8]]) {
    const clip=doc.animations.find(a=>a.name===name)
    assert.ok(clip,name)
    assert.ok(clip.channels.length>=120)
    assert.ok(clip.channels.some(c=>c.target.path==='rotation'&&doc.skins[0].joints.includes(c.target.node)))
    let max=0,nonconstant=false
    for(const sampler of clip.samplers) {
      const times=floats(sampler.input).flat()
      assert.ok(times.length>0&&times.every(Number.isFinite))
      assert.ok(times.every((t,i)=>i===0||t>times[i-1]))
      max=Math.max(max,times.at(-1))
      const values=floats(sampler.output)
      assert.equal(values.length,times.length*(sampler.interpolation==='CUBICSPLINE'?3:1))
      assert.ok(values.flat().every(Number.isFinite))
      nonconstant ||= values.some(v=>v.some((n,i)=>Math.abs(n-values[0][i])>1e-5))
    }
    assert.ok(nonconstant)
    assert.ok(Math.abs(max-duration)<1e-5)
    const rootChannel=clip.channels.find(c=>c.target.node===rootIndex&&c.target.path==='translation')
    assert.ok(rootChannel)
    const rootPositions=floats(clip.samplers[rootChannel.sampler].output)
    assert.ok(rootPositions.every(([x,y,z])=>Math.abs(x)<1e-6&&Math.abs(z)<1e-6&&Math.abs(y)<=0.051))
  }
})
