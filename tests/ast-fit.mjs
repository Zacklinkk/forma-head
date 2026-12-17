// Frozen image-only fit. The capture contains detections from clay renders
// with no complete scalp or neck. Ignore non-facial pixels and accessories.
// Capture, fitting and geometric scoring use separate processes and inputs.
import fs from 'node:fs'
import {model,models,rig,getPhoto,labDir,baseline,limits,solver,getVertices,read} from '../engine/photo-lab.mjs'
import {alignVolume}from '../src/photo/field.js'
import {Motion}from'../src/motion.js'
const output='build/v75/'+(process.env.SET||'ast-outputs')+'/'
fs.mkdirSync(output,{recursive:true})
const enabled=[true,true,true,true,true,false]
const db=read(labDir+'/results.json')
const ids=Object.keys(db).filter(k=>k.endsWith('-0')).map(k=>k.slice(0,-2)).sort()
const task=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const save=(key,P)=>fs.writeFileSync(output+key,Buffer.from(P.buffer,P.byteOffset,P.byteLength))
const starter=process.env.START==='generic'?{}:baseline
if(!task){
 save('seed.f32',getVertices(starter))
 save('conn.i32',new Uint32Array(rig.conn));save('rest.f32',rig.rest)
}
for(let i=task;i<ids.length;i+=jobs){
 const id=ids[i],dest=output+id+'.json'
 if(fs.existsSync(dest)&&!process.env.REPLACE)continue
 const pics=[0,-34,34].map(a=>getPhoto(id+'-'+a,false))
 const note={input:pics.map(x=>!!x),modes:{}}
 if(pics[0])for(const [mode,count]of [['frontal',1],['three',3]]){
    if(count===3&&pics.some(x=>!x))continue
    const In=pics.slice(0,count)
    const q=solver.fit(model,In,starter,{start:'current',asymmetry:true,regions:enabled})
    const warp=alignVolume(model,q,enabled,true)
    if(!task&&i===0&&mode==='frontal')fs.writeFileSync(output+'probe.json',JSON.stringify({vars:q.vars,warp,starter}))
    const settings=solver.mixFit(starter,q,1,enabled)
    if(mode==='frontal')save(id+'-rig.f32',getVertices(settings))
    const c={...settings,character:warp}
    save(id+'-'+mode+'.f32',getVertices(c))
    if(process.env.POSED){
      rig.pose(new Motion().evaluate(0,{...settings,vitality:0},null,0,false))
      save(id+'-'+mode+'Pose.f32',rig.pos)
    }
    note.modes[mode]={controls:q.vars.length,settings,warp:!!warp,angles:q.post.map(cam=>cam[4]*180/Math.PI),data:q.after[0].averages}
 }
 console.log(id,JSON.stringify(note.input),note.modes.three?.controls)
 fs.writeFileSync(dest,JSON.stringify(note))
}

