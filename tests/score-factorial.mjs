// Score every prediction on one frozen rig, including conditions after a rest-mesh edit.
import fs from'node:fs'
import {alignVolume}from'../src/photo/field.js'
import {projectedVolume}from'../src/lib/registration.js'
import {baseline,model,read,solver,head,shell,getPhoto,recover}from'../engine/photo-lab.mjs'
const set=process.env.CAPTURE||'hold'
const out='qa/v75/'+(process.env.TAG||'study')+'-'+set+'/'
fs.mkdirSync(out,{recursive:true})
const {variants,plan}=read('qa/v75/'+set+'/plan.json')
process.env.LABBASE='build/portable74'
const old=await import('../engine/photo-lab.mjs?metrics')
const {getVertices,areas,score,dimensions}=old
const ref=getVertices(),W=areas(ref)
const jobs=+(process.env.JOBS||1),job=+(process.env.JOB||0)
const truth=new Map()
const pics=plan.filter(([id])=>!process.env.LIST||process.env.LIST.split(',').includes(id))
for(let i=job;i<pics.length;i+=jobs){
 const [id,spec]=pics[i],src=spec.v
 if(fs.existsSync(out+id+'.json')&&!process.env.REPLACE)continue
 const p=getPhoto(id)
 if(!p){fs.writeFileSync(out+id+'.json',JSON.stringify({id,error:'no face'}));continue}
 const q=solver.fit(model,[p],baseline,{start:'current',asymmetry:false,regions:Array(5).fill(true)})
 const candidates={}
 for(const [tag,prior,hairPrior]of [['visible',true,false],['proposed',true,true]]){
  const h=head.solveHead(model,shell,q,[p],baseline,{rest:shell.base,prior,hairPrior})
  candidates[tag]={settings:solver.mixFit(baseline,q,1,Array(6).fill(true)),visible:h.after[0],prior:h.views[0]?.prior}
 }
 const f=old.recover([{...p,appearance:undefined,plane:undefined}],baseline)
 candidates.v74={settings:f.settings,visible:f.h.after[0]}
 candidates.mean={settings:baseline}
 if(process.env.WITH_FIELD){
  const enabled=Array(6).fill(true)
  const study=recover([p],baseline,{enabled,asymmetry:true})
  candidates.default={settings:study.settings,visible:study.h.after[0],warp:alignVolume(model,study.q,enabled,true)}
 }
 // No label accessible to the estimators.
 const k=JSON.stringify(src)
 if(!truth.has(k))truth.set(k,getVertices({...baseline,...src}))
 const T=truth.get(k),t=dimensions(T)
 const stats={id,truth:src,style:spec.groom,angle:spec.angle,hair:spec.flags.hair,sc:p.appearance?.scalp?.state,
  match:p.appearance?.ranked?.[0],prior:candidates.proposed.prior,result:{}}
 for(const [tag,z]of Object.entries(candidates)){
   const values=z.settings,P=tag==='mean'?ref:getVertices(values)
   if(z.warp)projectedVolume(P,old.rig.rest,z.warp)
   const d=dimensions(P)
   const diff=Object.fromEntries(Object.keys(t).map(k=>[k,+(d[k]-t[k]).toFixed(4)]))
   const solution=Object.fromEntries(['crown','skullWidth','occiput','earUp','foreheadHeight'].map(k=>[k,+((values[k]||0)-(baseline[k]||0)).toFixed(4)]))
   stats.result[tag]={diff,solution,errors:score(P,T,ref,W),contour:z.visible}
 }
 fs.writeFileSync(out+id+'.json',JSON.stringify(stats,null,1))
 console.log(id,stats.match?.id,stats.sc,stats.prior?.hairWeight,Object.values(stats.result).map(k=>k.errors.upper.mean).join('/'))
}
