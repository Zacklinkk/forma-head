// Three additional matched conditions. Read only feature tracks and, in
// the locked condition only, known yaw. No reference surface is read here.
import fs from 'node:fs'
import {pathToFileURL}from'node:url'
import path from'node:path'
import assert from'node:assert/strict'
import {model,models,rig,getPhoto,labDir,baseline,limits,solver,getVertices,read} from '../engine/photo-lab.mjs'
import {alignVolume}from '../src/photo/field.js'
const file=path.resolve('src/photo/solver.js')
let text=fs.readFileSync(file,'utf8').replace(/from\s*'(\.\.?\/[^']+)'/g,(s,k)=>"from '"+new URL(k,pathToFileURL(file)).href+"'")
const mark='const vars=variables(model,views,start,opts)'
assert.ok(text.includes(mark))
text=text.replace(mark,`if(opts.lock)for(let n=0;n<views.length;n++)views[n].cam[4]=[0,-34,34][n]*Math.PI/180
 if(opts.rim)for(const v of views)for(const i of v.ids)if(!opts.rim.has(i)){v.importance[i*2]=v.importance[i*2+1]=0}
 const vars=variables(model,views,start,opts).filter(q=>!(opts.lock&&q.component===4))`)
const probe=await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'))
const dir='build/v75/ast-extra/'
fs.mkdirSync(dir,{recursive:true})
const db=read(labDir+'/results.json')
const ids=Object.keys(db).filter(k=>k.endsWith('-0')).map(k=>k.slice(0,-2)).sort()
const task=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const rim=new Set([...models.traces.flat(),...models.primary])
const regions=[true,true,true,true,true,false]
const faces=new Int32Array(Uint8Array.from(fs.readFileSync('build/v75/ast-shape/triangles')).buffer)
for(let i=task;i<ids.length;i+=jobs){
 const id=ids[i],out=dir+id+'.samples'
 if(fs.existsSync(out)&&!process.env.REPLACE)continue
 const note=read('build/v75/ast-outputs/'+id+'.json')
 if(!note.input.every(Boolean))continue
 const pics=[0,-34,34].map(a=>getPhoto(id+'-'+a,false))
 const result=[]
 for(const [mode,n,options]of [['known',3,{lock:true}],['rim',1,{rim}],['rimThree',3,{rim}],['neutral',3,{regions:[true,true,true,true,false,false]}]]){
    const start=mode==='neutral'?{...baseline}:baseline
    if(mode==='neutral')for(const k of models.groupMap[4])start[k]=0
    const q=probe.fit(model,pics.slice(0,n),start,{start:'current',asymmetry:true,regions,...options})
    if(mode==='known')assert.deepEqual(q.post.map(c=>Math.round(c[4]*180/Math.PI)),[0,-34,34])
    const warp=alignVolume(model,q,regions,true)
    const settings=solver.mixFit(start,q,1,regions)
    const P=getVertices({...settings,character:warp})
    const Q=new Float32Array(faces.length)
    for(let j=0;j<faces.length;j+=3)for(let k=0;k<3;k++)
      Q[j+k]=(P[3*faces[j]+k]+P[3*faces[j+1]+k]+P[3*faces[j+2]+k])/3
    assert.ok(Q.every(Number.isFinite))
    result.push(Buffer.from(Q.buffer))
 }
 fs.writeFileSync(out,Buffer.concat(result))
 console.log(task,id)
}
