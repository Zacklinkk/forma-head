// Identify bias carried by the initial relief independently for the nose,
// upper jaw and chin. This is a post-hoc sensitivity test, not a new split.
import fs from'node:fs'
import assert from'node:assert/strict'
import {getPhoto,baseline,model,solver,labDir,getVertices,read}from'../engine/photo-lab.mjs'
import {alignVolume}from'../src/photo/field.js'
import {depthStart}from'../src/photo/start-depth.js'
const dir='build/v75/ast-relief/'
fs.mkdirSync(dir,{recursive:true})
const keys=Object.keys(read(labDir+'/results.json')).filter(k=>k.endsWith('-0')).map(k=>k.slice(0,-2)).sort()
const task=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const enabled=[true,true,true,true,true,false]
const faces=new Int32Array(Uint8Array.from(fs.readFileSync('build/v75/ast-shape/triangles')).buffer)
const cases=[['nose',1,['nose']],['maxilla',1,['maxilla']],['chin',1,['chin']],['half',.5],['flat',1],['threeHalf',.5,undefined,3]]
for(let i=task;i<keys.length;i+=jobs){
 const id=keys[i],file=dir+id+'.samples'
 if(fs.existsSync(file)&&!process.env.REPLACE)continue
 const pics=[0,-34,34].map(a=>getPhoto(id+'-'+a,false))
 if(!pics.every(Boolean))continue
 let bins=[]
 for(let [key,t,names,n=1] of cases){
   const init=depthStart(baseline,t,enabled,names)
   const fit=solver.fit(model,pics.slice(0,n),init,{start:'current',regions:enabled,asymmetry:true})
   const warp=alignVolume(model,fit,enabled,true)
   const settings=solver.mixFit(init,fit,1,enabled)
   const P=getVertices({...settings,character:warp})
   const a=Float32Array.from(faces,(_,j)=>{
      const k=j%3,i=j-k
      return (P[3*faces[i]+k]+P[3*faces[i+1]+k]+P[3*faces[i+2]+k])/3
   })
   assert.ok(a.every(Number.isFinite))
   bins.push(Buffer.from(a.buffer))
 }
 fs.writeFileSync(file,Buffer.concat(bins));console.log(task,id)
}
