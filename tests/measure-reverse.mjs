import {rig,read,getVertices,baseline,getPhoto,recover,areas,score,dimensions,projection}from'../engine/photo-lab.mjs'
import fs from 'node:fs'
import {alignVolume}from '../src/photo/field.js'
import {model}from '../engine/photo-lab.mjs'
import {projectedVolume}from '../src/lib/registration.js'
const studio=!!process.env.WITH_FIELD
const frozen=process.env.METRIC_BASE
if(frozen)process.env.LABBASE=frozen
const metric=frozen?await import('../engine/photo-lab.mjs?frozen'):null
const construct=metric?.getVertices||getVertices
const {variants}=read('qa/v75/oracle/plan.json')
const ref=construct(),W=areas(ref)
const group=process.env.GROUP||'reverse74'
const base='qa/v75/'+group
fs.mkdirSync(base,{recursive:true})
const modes={prior:[],single:['front'],synth:['front','img0','img1'],synthScalp:['front','img2','img3'],generatedAsPhoto:['front','img2','img3'],render:['front','left','right'],renderScalp:['front','bareLeft','bareRight'],clear:['bare','bareLeft','bareRight']}
if(process.env.STUDY)Object.assign(modes,{visible:['front'],visibleGen:['front','img2','img3'],original:['front']})
const all={},format=x=>+x.toFixed(4)
const fp=process.argv.slice(2)
for(const [id,target]of Object.entries(variants)){
 if(fp.length&&!fp.includes(id))continue
 const data=all[id]={},photos={}
 for(const [mode,labels]of Object.entries(modes)){
   const images=labels.map(k=>({...photos[k]??(photos[k]=getPhoto(id+'-'+k)),synthetic:(mode.startsWith('synth')||mode==='visibleGen')&&k.startsWith('img')}))
   const fit=images.length?recover(images,baseline,{asymmetry:studio,enabled:studio?Array(6).fill(true):undefined,prior:mode!=='original',hairPrior:!mode.startsWith('visible')}):{settings:baseline,views:[]}
   const result=fit.settings
   const diff=Object.fromEntries(projection.headKeys.map(k=>[k,format((result[k]||0)-(baseline[k]||0))]))
   data[mode]={diff,warp:studio&&fit.q?alignVolume(model,fit.q,Array(6).fill(true),true):null,views:fit.views,settings:result,prior:fit.h?.views[0]?.prior}
 }
 // Compare to truth only after all estimates for this head are complete.
 const truth=construct({...baseline,...target})
 for(let [mode,item]of Object.entries(data)){
  const pred=construct(item.settings)
  if(item.warp)projectedVolume(pred,metric?.rig.rest||rig.rest,item.warp)
  const d=dimensions(pred),t=dimensions(truth)
  item.error=score(pred,truth,ref,W)
  item.dimensions=d;item.targetDimensions=t;item.target=target
  item.delta=Object.fromEntries(Object.keys(d).map(k=>[k,format(d[k]-t[k])]))
  console.log(id,mode,item.diff.crown,item.diff.skullWidth,item.diff.occiput,item.error.upper.mean,item.error.face.mean)
 }
 fs.writeFileSync(base+'/'+id+'.json',JSON.stringify(data,null,1))
}
for(const id of Object.keys(variants))if(!all[id]&&fs.existsSync(base+'/'+id+'.json'))all[id]=read(base+'/'+id+'.json')
const avg=f=>format(Object.values(all).reduce((s,d)=>s+Math.abs(f(d)),0)/Object.keys(all).length)
const agg=Object.keys(modes).map(m=>({mode:m,n:Object.keys(all).length,cap:avg(d=>d[m].error.cap.mean),back:avg(d=>d[m].error.behind.mean),upper:avg(d=>d[m].error.upper.mean),face:avg(d=>d[m].error.face.mean),ear:avg(d=>d[m].error.ear.mean),height:avg(d=>d[m].delta.top),width:avg(d=>d[m].delta.breadth),depth:avg(d=>d[m].delta.back)}))
fs.writeFileSync(base+'/results.json',JSON.stringify({modes,agg,all},null,1))
console.table(agg)
