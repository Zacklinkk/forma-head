// Instrument ONLY the observation weights, retaining the identical image,
// face crop, expression prior, calibration, optimizer and deformation graph.
import fs from 'node:fs'
import path from'node:path'
import {pathToFileURL}from'node:url'
import assert from'node:assert/strict'
import {read,getPhoto,baseline,model,models,solver}from '../engine/photo-lab.mjs'
import {alignVolume}from'../src/photo/field.js'
const file=path.resolve('src/photo/solver.js')
let text=fs.readFileSync(file,'utf8').replace(/from\s*'(\.\.?\/[^']+)'/g,(s,f)=>"from '"+new URL(f,pathToFileURL(file)).href+"'")
const mark='const vars=variables(model,views,start,opts)'
assert.ok(text.includes(mark))
text=text.replace(mark,`for(const v of views)for(const i of v.ids){
    const w=opts.keep&&!opts.keep.has(i)?0:opts.boost&&!opts.primary.has(i)?5:1
    v.importance[i*2]*=w;v.importance[i*2+1]*=w
 }
 `+mark)
const probe=await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'))
const labels=read('qa/v75/subject-300W.json').items
const ids=Object.keys(labels).sort().filter(k=>labels[k].state==='aligned'&&Math.abs(labels[k].angle)<=15)
const landmarks=models.primary,edge=new Set([...landmarks,...models.traces.flat()])
const grouped=new Set([...edge,50,280,101,330,205,425,116,345,123,352,199,175,18,200,32,262,57,287,212,432])
const sets={pins:new Set(landmarks),inner:new Set([...landmarks,14]),rim:edge,groups:grouped,default:null,boost:null}
const modes=process.env.MODES?.split(',')||Object.keys(sets)
const job=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const dir='build/v75/'+(process.env.SET||'finalDensity')
fs.mkdirSync(dir,{recursive:true})
const dest=dir+'/results-'+job+'.jsonl'
if(!fs.existsSync(dest)||!process.env.RESUME)fs.writeFileSync(dest,'')
const done=new Set(fs.readFileSync(dest,'utf8').split('\n').filter(Boolean).map(r=>JSON.parse(r).id))
const enabled=Array(6).fill(true)
for(let j=job;j<Math.min(ids.length,Number(process.env.LIMIT||ids.length));j+=jobs){
 const id=ids[j]
 if(done.has(id))continue
 const p=getPhoto(id,false)
 const row={id}
 for(const label of modes){
    const q=probe.fit(model,[p],baseline,{start:'current',asymmetry:true,keep:sets[label],primary:edge,boost:label==='boost'})
    const warp=alignVolume(model,q,enabled,true)
    const v=solver.inspect(model,q,q.solution,1,warp)[0]
    const xy=v.xy.filter(Boolean).map(pt=>pt.map(x=>+x.toFixed(3)))
    row[label]={xy,n:q.vars.length,active:q.changed.length,obs:q.views[0].ids.filter(i=>q.views[0].importance[2*i]>0).length}
 }
 fs.appendFileSync(dest,JSON.stringify(row)+'\n')
 if(j%(jobs*8)<jobs)console.log(job,j,ids.length)
}

