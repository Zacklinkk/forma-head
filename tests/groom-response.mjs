// Train the forward response of the salon presets on a predeclared 2^3-1
// fractional factorial design. No holdout label or image enters this step.
import {getPhoto,read}from'../engine/photo-lab.mjs'
import {hairSectors,facialSpans}from'../src/photo/head-evidence.js'
import fs from'node:fs'
import {hairStyles}from'../src/lib/groom-styles.js'
const series=process.env.SERIES||'v76'
if(process.env.CAPTURE!==(series==='v75'?'calib':'../'+series+'/calib'))throw Error('Requires the independent calibration split.')
const rows=[],stats={}
const {variants,plan}=read('qa/'+series+'/calib/plan.json')
for(let g=0;g<(series==="v75"?12:hairStyles.length);g++){
 const a=[]
 for(const k of Object.keys(variants)){
   const id=k+'g'+g,p=getPhoto(id)
   if(!p?.plane)throw Error('missing '+id)
   const scalp=p.appearance.scalp,r=p.appearance.ranked[0]
   const spans=facialSpans(p,p.pose.yaw,p.pose.pitch)
   a.push({id,...variants[k],shape:hairSectors(scalp),spans,state:scalp?.state,match:r?.id,similarity:r?.score})
 }
 const means=k=>a.reduce((t,q)=>t+q[k],0)/a.length
 const fit=(kind,i)=>{
   if(a.some(r=>r[kind][i]==null))return null
   const mean=a.reduce((t,q)=>t+q[kind][i],0)/a.length
   return [mean,...['crown','skullWidth','occiput'].map(k=>a.reduce((t,q)=>t+(q[k]-means(k))*(q[kind][i]-mean),0)/a.reduce((t,q)=>t+(q[k]-means(k))**2,0))].map(t=>+t.toFixed(3))
 }
 const shape=Array.from({length:6},(_,i)=>fit('shape',i))
 const spans=Array.from({length:7},(_,i)=>fit('spans',i)?.[0]??null)
 rows.push({shape,spans})
 stats[g]=a
 console.log(g,a.map(q=>q.match??q.state).join('/'),shape.map(q=>q?q.slice(0,3).map(x=>x.toFixed(0)).join('/'):'-').join(' '))
}
fs.writeFileSync('qa/'+series+'/radial-fit.json',JSON.stringify(stats,null,1))
fs.writeFileSync('src/lib/groom-sensitivity.json',JSON.stringify(rows)+'\n')
