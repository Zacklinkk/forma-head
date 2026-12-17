// Portable checks. Rebuilds neither third-party test datasets nor the
// experiment cache. Optionally provide the private case folder for GLB checks.
import fs from'node:fs'
import path from'node:path'
import assert from'node:assert/strict'
import {createHash}from'node:crypto'
import {model,models,rig,baseline,getVertices,solver,read}from'../engine/photo-lab.mjs'
import {depthStart}from'../src/photo/start-depth.js'
const q=read('qa/v75/summary/study.json')
assert.equal(q.schema,'forma/validation/7.5.0')
function finite(o){
 if(o&&typeof o==='object')for(let k of Object.keys(o))finite(o[k])
 else if(typeof o==='number')assert.ok(Number.isFinite(o))
}
finite(q)
assert.equal(q.coverage.unique,399)
assert.equal(q.coverage.targets,600)
assert.equal(q.coverage.auto.atLeastOne,357)
assert.equal(q.coverage.subject.targets.states.aligned,570)
assert.equal(q.realLabels.n,379)
assert.equal(q.updatedSampling.n,379)
assert.equal(q.updatedSampling.images,300)
assert.equal(q.verifiedSolutions,758)
assert.equal(q.updatedSampling.summary.default.core[0],q.realLabels.summary.sharedFinal.shared.core[0])
assert.equal(q.touch.tests.length,4)
assert.equal(q.synthetics['synthFinal-holdout'].all.n,880)
assert.equal(q.ears.E.poses,102)
assert.equal(q.ears.E.nonfinite,0)
assert.equal(q.ears.E.opposite,0)
assert.equal(q.lipKinematics.now.anchors.length,9)
assert.ok(q.lipKinematics.now.anchors[4].jaw[0]-q.lipKinematics.now.anchors[4].jaw[1]>16)
assert.ok(q.lipRegions.field.opening1.metrics.mouth[0]<q.lipRegions.initial.opening1.metrics.mouth[0])
assert.equal(q.redetected.n,24)
assert.equal(q.knownShapes.v75.single.n,5)
assert.equal(q.shapes.unseen.hair.n,48)
assert.equal(q.shapes.hold.hair.n,72)
assert.deepEqual(q.realABC.R1.size,[420,420])
assert.deepEqual(q.realABC.R2.size,[192,260])
assert.equal(q.realABC.R1.single.n,138)
for(const [k,x] of Object.entries(q.realABC)){
 assert.equal(x.single.n,q.redetected.cases[k].n)
 assert.ok(x.grid.length>=3)
 assert.ok(x.meanDisplacement.face>0)
}
assert.equal(Object.keys(q.models).length,9)
assert.equal(new Set(Object.values(q.models).map(m=>m.sha256)).size,9)
if(!process.env.PREVIEW){
 const ast=q.independentGeometry
 assert.equal(ast.full.attempted,98)
 assert.equal(ast.validation.attempted,90)
 assert.equal(ast.pilot.attempted,8)
 assert.equal(ast.validation.paired,q.depth.n)
 assert.equal(q.relief.n,q.depth.n)
 assert.equal(q.poseEffects.all.n,379)
 assert.equal(q.poseEffects.open.n,94)
 for(let v of Object.values(q.depth.grid.maps)){
    for(let a of Object.values(v))assert.equal(a.length,q.depth.grid.key.length)
 }
 assert.ok(q.depth.grid.key.length>400)
 assert.equal(ast.validation.measures.volume.n,q.depth.n)
}
const ids=new Set([...models.primary,...models.traces.flat()])
assert.equal(ids.size,139)
assert.equal([...ids].filter(models.isRim).length,ids.size)
assert.ok(ids.has(14)&&ids.has(13)&&!ids.has(50))
const old=JSON.stringify(baseline)
const B=getVertices(baseline)
assert.equal(B.length,125234*3)
assert.deepEqual(getVertices(depthStart(baseline,0)),B)
assert.ok(B.every(Number.isFinite))
const upper=depthStart(baseline,{maxilla:1})
assert.ok(upper.maxilla===0)
for(const k in baseline)if(k!=='maxilla')assert.equal(baseline[k],upper[k])
const protect=depthStart(baseline,1,[true,false,true,false])
assert.deepEqual(protect,baseline)
const compare=getVertices(upper)
assert.ok(compare.some((v,i)=>Math.abs(v-B[i])>.25))
assert.equal(old,JSON.stringify(baseline))
const root=process.argv[2]
if(root){
 for(const [tag,record]of Object.entries(q.models)){
   const [name,version]=tag.split('-')
   const dir=path.join(root,'模型',{single:'单图',fused:'多视图'}[version]||'')
   const b=fs.readFileSync(path.join(dir,name+'-三维快照.glb'))
   assert.equal(b.length,record.bytes);assert.equal(b.readUInt32LE(8),b.length)
   assert.equal(b.toString('ascii',0,4),'glTF')
   assert.equal(createHash('sha256').update(b).digest('hex'),record.sha256)
   const doc=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))
   assert.equal(doc.meshes.length,record.meshes)
   assert.ok([...doc.buffers,...doc.images].every(x=>!x.uri))
   const c=read(path.join(dir,name+'-可编辑参数.json'))
   assert.ok(c.atlas.length>10000&&c.settings?.character?.nodes.length>30)
   assert.ok(getVertices({...c.settings.values,character:c.settings.character}).every(Number.isFinite))
 }
}
console.log('Validated aggregate counts, contact, deformation and landmark sets'+(root?', plus nine independent GLB digests and editable parameters.':'.'))
