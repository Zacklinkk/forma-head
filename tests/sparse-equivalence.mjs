// Benchmark old and optimized arithmetic on identical cached observations.
// No image decoding, pose segmentation, UI/render or texture work is timed.
// Keep original (pre-optimization) JS in build/v75/slow/{model,solver}.js.
import {model,models,solver,baseline,read,getPhoto}from'../engine/photo-lab.mjs'
import {strict as assert}from 'node:assert'
import fs from 'node:fs'
import {pathToFileURL}from 'node:url'
import path from 'node:path'
const legacy=key=>{
 const raw=fs.readFileSync('build/v75/slow/'+key+'.js','utf8')
 const src=raw.replace(/from\s*'(\.\.?\/[^']+)'/g,(s,f)=>"from '"+(f==='./model.js'?legacy('model'):pathToFileURL(path.resolve('src/photo',f)).href)+"'")
 return 'data:text/javascript;base64,'+Buffer.from(src).toString('base64')
}
const reference=await import(legacy('solver'))
const noise=(()=>{let r=141;return ()=>((r=Math.imul(r,1664525)+1013904223>>>0)/2147483648)-1})()
for(let j=0;j<71;j++){
 const c={...baseline}
 for(let k of Object.keys(model.columns)){c[k]=noise();c[k+'Bias']=noise()*.34}
 assert.deepEqual(solver.evaluate(model,c),reference.evaluate(model,c))
}
const rows=[],frames=[]
const total=+(process.env.LIMIT||3)
for(const k of ['R1','R2','R3']){
 const main=getPhoto(k)
 const other=[1,2].map(i=>getPhoto(k+'-img'+i,true,true))
 frames.push([main],[main,...other])
}
const opts={start:'current',asymmetry:true}
for(const engine of [reference,solver])engine.fit(model,[frames[0][0]],baseline,opts)
function measure(engine,images){
 const cpu=process.cpuUsage(),start=performance.now()
 const result=engine.fit(model,images,baseline,opts)
 const elapsed=performance.now()-start,u=process.cpuUsage(cpu)
 return {result,cpu:(u.user+u.system)*.001,wall:elapsed}
}
for(let t=0;t<total;t++)for(let [j,images]of frames.entries()){
 const flip=(t+j)%2===0
 const pair=(flip?[solver,reference]:[reference,solver]).map(e=>measure(e,images))
 if(flip)pair.reverse()
 const [a,b]=pair
 for(const key of ['solution','changed','before','after','post','fitPath'])assert.deepEqual(a.result[key],b.result[key])
 const row={mode:images.length,id:images[0].id,pass:t,cpu:pair.map(v=>+v.cpu.toFixed(1)),wall:pair.map(v=>+v.wall.toFixed(1))}
 rows.push(row);console.log(row.id,row.mode,row.cpu,'identical')
}
function summarize(mode){
 const data=rows.filter(r=>r.mode===mode)
 const sums=[0,1].map(i=>data.reduce((n,t)=>n+t.cpu[i],0))
 return {pairs:data.length,oldCpuMs:sums[0],currentCpuMs:sums[1],ratio:sums[0]/sums[1]}
}
const summary=[summarize(1),summarize(3)]
console.log(summary)
fs.writeFileSync('qa/v75/sparse.json',JSON.stringify({equivalent:71,summary,rows},null,2))

