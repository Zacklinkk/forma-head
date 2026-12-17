// Verify the released switch against the original diagnostic, point by point.
import fs from'node:fs'
import assert from'node:assert/strict'
import {getPhoto,baseline,model,solver}from'../engine/photo-lab.mjs'
import {alignVolume}from'../src/photo/field.js'
const base='build/v75/finalDensity/'
const task=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const keys=fs.readdirSync(base).filter(x=>/^results-\d+\.jsonl$/.test(x)).sort()
const cases=keys.flatMap(f=>fs.readFileSync(base+f,'utf8').trim().split('\n').map(r=>JSON.parse(r)))
assert.equal(cases.length,379)
let checked=0
for(let j=task;j<cases.length;j+=jobs){
 const a=cases[j],p=getPhoto(a.id,false)
 for(const mode of ['default','rim']){
   const expected=a[mode]
   const q=solver.fit(model,[p],baseline,{start:'current',asymmetry:true,rimOnly:mode==='rim'})
   const warp=alignVolume(model,q,Array(6).fill(true),true)
   const v=solver.inspect(model,q,q.solution,1,warp)[0]
   const xy=v.xy.filter(Boolean).map(pt=>pt.map(x=>+x.toFixed(3)))
   assert.deepEqual(xy,expected.xy,a.id+' '+mode)
   assert.equal(q.views[0].ids.filter(i=>q.views[0].importance[2*i]>0).length,expected.obs)
   checked++
 }
 if(j%(jobs*16)<jobs)console.log(task,j,cases.length)
}
fs.writeFileSync(base+'check-'+task+'.json',JSON.stringify({jobs,task,checked}))
console.log(task,checked,'matched')
