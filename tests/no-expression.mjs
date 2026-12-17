// Deliberately assume a neutral expression, even when the target is expressive.
// Compare separately with unposed AST meshes and the normal photo results.
// Compare repeated automatic predictions against independent manual
// annotations. No head mask or annotation is fed to the surface fit here.
// These images were cropped around the labelled subject in a prior step.
import fs from'node:fs'
import {model,models,solver,baseline,read,getPhoto}from '../engine/photo-lab.mjs'
import {alignVolume}from '../src/photo/field.js'
const rows=read('qa/v75/subject-300W.json').items
const shortlist=Object.keys(rows).sort().filter(k=>rows[k].state==='aligned'&&Math.abs(rows[k].angle)<=15)
const job=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const dir='build/v75/'+(process.env.SET||'assumeRest')
fs.mkdirSync(dir,{recursive:true})
const dest=dir+'/results-'+job+'.jsonl'
if(!fs.existsSync(dest)||!process.env.RESUME)fs.writeFileSync(dest,'')
const done=new Set(fs.readFileSync(dest,'utf8').split('\n').filter(Boolean).map(k=>JSON.parse(k).id))
for(let i=job;i<shortlist.length;i+=jobs){
 const id=shortlist[i]
 if(done.has(id))continue
 const p=getPhoto(id,false)
 const c={...baseline};for(const k of models.groupMap[4])c[k]=0
 const q=solver.fit(model,[p],c,{start:'current',asymmetry:true,regions:[true,true,true,true,false,false]})
 const form=alignVolume(model,q,Array(6).fill(true),true)
 const output={id}
 for(const [k,v]of [['neutral',solver.inspect(model,q,q.solution,1,form)[0]]]){
   const xy=v.xy.filter(Boolean).map(pt=>pt.map(x=>+x.toFixed(3)))
   output[k]={xy,n:q.vars.length,obs:q.views[0].ids.filter(j=>q.views[0].importance[j*2]>0).length,active:q.changed.length}
 }
 fs.appendFileSync(dest,JSON.stringify(output)+'\n')
 if(i%(jobs*12)<jobs)console.log(job,i,shortlist.length)
}
