// Compute how MediaPipe reports the actual model after rasterization.
// Only the existing camera-calibration renders are used here, before any
// search in source photos or in reversal experiments.
import {model,baseline,artist,solver,getPhoto}from '../engine/photo-lab.mjs'
import fs from'node:fs'
if(process.env.CAPTURE!=='calibrate')throw Error('CAPTURE must be calibrate')
const out={}
const versions={3:baseline,0:{},4:artist.alt.values}
for(const [k,v]of Object.entries(versions)){
 const rows=[]
 for(let yaw of [-61,-46,-30,-15,0,15,30,46,61]){
  const left=getPhoto('headPlain-c'+k+'_'+yaw+'_0',false),right=getPhoto('headCameras-c'+k+'_'+yaw+'_0',false)
  if(!left||!right)throw Error('missing camera observations')
  const parts=[left,right].map(p=>solver.calibrate(model,v,p,yaw,1))
  const mean=Array.from(parts[0],(u,i)=>Math.round(12*(.5*u+.5*parts[1][i])))
  rows.push({yaw,delta:mean})
  if(!yaw)console.log(k,'rms',Math.sqrt(mean.reduce((s,x)=>s+x*x,0)/mean.length)/12,'max',Math.max(...mean.map(Math.abs))/12)
 }
 out[k]=rows
}
fs.writeFileSync('src/lib/camera-response.json',JSON.stringify(out)+'\n')

