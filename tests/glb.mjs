import fs from 'node:fs'
import {strict as assert}from'node:assert'
for(const file of process.argv.slice(2)){
 const b=fs.readFileSync(file)
 assert.equal(b.readUInt32LE(0),0x46546c67)
 assert.equal(b.readUInt32LE(4),2)
 assert.equal(b.readUInt32LE(8),b.length)
 assert.equal(b.readUInt32LE(16),0x4e4f534a)
 const bin=20+b.readUInt32LE(12)
 const doc=JSON.parse(b.toString('utf8',20,bin))
 assert.equal(b.readUInt32LE(bin),b.length-bin-8)
 assert.equal(b.readUInt32LE(bin+4),0x004e4942)
 const decode=i=>{
  const a=doc.accessors[i],t=doc.bufferViews[a.bufferView]
  const N=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type]
  const C=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array,5121:Uint8Array})[a.componentType]
  assert.ok(a.count>0&&t.byteLength>=N*a.count*C.BYTES_PER_ELEMENT)
  return new C(b.buffer,b.byteOffset+bin+8+(t.byteOffset||0)+(a.byteOffset||0),N*a.count)
 }
 for(let view of doc.bufferViews){
   assert.ok(view.byteLength>0&&(view.byteOffset||0)+view.byteLength<=b.length-bin-8)
 }
 let triangles=0,verts=0,parts=[]
 for(let obj of doc.meshes){
  parts.push(obj.name)
  for(let prim of obj.primitives){
   const n=doc.accessors[prim.attributes.POSITION].count
   for(let [k,v]of Object.entries(prim.attributes)){
    assert.equal(doc.accessors[v].count,n)
    const a=decode(v)
    assert.ok(a.every(Number.isFinite),obj.name+' '+k+' nonfinite')
   }
   const idx=decode(prim.indices)
   assert.equal(idx.length%3,0);assert.ok(idx.every(k=>k>=0&&k<n))
   triangles+=idx.length/3;verts+=n
  }
 }
 for(let data of doc.images??[]){
   assert.equal(data.uri,undefined)
   const i=doc.bufferViews[data.bufferView],at=bin+8+i.byteOffset
   assert.ok(b[at]===255&&b[at+1]===216||b[at]===137&&b[at+1]===80,data.mimeType)
 }
 console.log(file,JSON.stringify({meshes:parts.length,verts,triangles,textures:doc.images?.length,names:parts.slice(0,25)}))
}
