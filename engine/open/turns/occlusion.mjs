// Build a self-contained plot from paired JPEGs and the saved 3D shapes.
// The camera and hidden model measurements never enter the photo fitter.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const label=process.argv[2]||'pairs'
assert(/^[\w-]+$/.test(label))
const extra=process.argv[3]||'stress'
assert(/^[\w-]+$/.test(extra))
function study(folder){
const dir='qa/turns/'+folder+'/'
const read=f=>JSON.parse(fs.readFileSync(dir+f+'.json','utf8'))
const on=read('contours'),off=read('contours-off')
assert.equal(on.version,off.version)
assert.equal(on.qa,off.qa)
assert.equal(on.contours.length,54)
assert.equal(off.contours.length,54)
assert.equal(new Set(on.contours.map(p=>p.id+'-'+p.key)).size,54)
const studies=on.contours.map((r,i)=>{
 const q=off.contours[i]
 const photo=fs.readFileSync(dir+r.id+'-'+r.key+'.jpg')
 assert.equal(q.id,r.id)
 assert.equal(q.key,r.key)
 assert.equal(typeof r.base,'boolean')
 assert.equal(q.base,r.base)
 assert.equal(q.style,r.style)
 assert.deepEqual(q.evidence,{used:false,outer:0,inner:0})
 assert.equal(typeof r.evidence.used,'boolean')
 assert(!r.evidence.used||r.evidence.outer>=3)
 assert.deepEqual(q.target,r.target)
 assert.equal(q.hash,r.hash)
 assert.equal(createHash('sha256').update(photo).digest('hex'),r.hash)
 for(const s of [r.target,q.fit,r.fit]){
   assert(s.rim.length>6&&s.width>80&&s.width<220&&s.top>65&&s.top<168)
   assert(s.rim.every(a=>a.every(Number.isFinite)))
 }
 return {id:r.id,key:r.key,hair:hairStyles[r.id][0],photo:photo.toString('base64'),
  base:r.base,predicted:r.style,evidence:r.evidence,ref:r.target,off:q.fit,on:r.fit}
})
return {studies,version:on.version,qa:on.qa,off:read('report-off'),on:read('report')}
}
const primary=study(label),secondary=study(extra)
assert.equal(primary.qa,secondary.qa)
assert.equal(primary.version,secondary.version)
const studies=[...primary.studies,...secondary.studies]
assert.equal(new Set(studies.map(r=>r.id+'-'+r.key)).size,108)
const join=k=>({subsets:{...primary[k].subsets,...secondary[k].subsets}})
const data={studies,on:join('on'),off:join('off')}
const summary={format:1,editorSha256:primary.version,sourceSha256:primary.qa,
 test:'synthetic',size:studies.length,uniqueInputs:new Set(studies.map(s=>s.photo)).size,
 reference:'model space, upper skin, not physical units',
 default:data.on.subsets,withoutVolumePrior:data.off.subsets}
assert.equal(summary.uniqueInputs,studies.length)
for(const group of ['ab','cd','gh','ij','ef','kl']){
 const a=summary.default[group],b=summary.withoutVolumePrior[group]
 assert.equal(a.n,18)
 assert.equal(b.n,18)
 for(const key of ['top','width']){
   assert.equal(a[key].target,b[key].target)
   assert(Number.isFinite(a[key].absolutePairError)&&Number.isFinite(b[key].absolutePairError))
 }
}
fs.writeFileSync('qa/turns/paired.json',JSON.stringify(summary,null,2)+'\n')
const src=fs.readFileSync(new URL('occlusion.template.html',import.meta.url),'utf8')
fs.writeFileSync('qa/turns/Forma-Headshape.html',src.replace('/*RECORDS*/',()=>JSON.stringify(data).replace(/</g,'\\u003c')))
console.log('Paired plots compiled for',studies.length,'synthetic inputs')
