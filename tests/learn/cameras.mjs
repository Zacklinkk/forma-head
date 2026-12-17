// Compare the geometric residual and the per-camera prior separately.
// Development inputs are whole-person deletion predictions. Recheck uses
// the frozen estimator and the exact same inference path as the web dialog.
import {read,model,solver,baseline,shell,getPhoto,getVertices,head}from '../../engine/photo-lab.mjs'
import {proposals,consensus,averaged}from './averaging.mjs'
import {soften,fitSet,corrections}from '../../src/lib/view-consensus.js'
import {strategyFor}from '../../src/photo/strategy.js'
import {mergedVolume}from '../../src/photo/field.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const d='build/v76/cameras/'
const tag=process.argv[2],mode=process.argv[3]||'dev'
const dev=mode==='dev'
const {plan,labels}=dev?read(d+tag+'.json'):{plan:read('build/v76/blind/'+tag+'-new.json').filter(x=>x.extra).map(x=>[x.name,...x.extra])}
const folder='build/v76/'+mode+'Views-'+tag+'/'
fs.mkdirSync(folder,{recursive:true})
for(let j=Number(process.env.JOB||0);j<plan.length;j+=Number(process.env.JOBS||1)){
 const keys=plan[j],name=keys[0]
 const list=keys.map(key=>getPhoto(key))
 if(!list.every(Boolean))throw Error(name+' image missing')
 const enabled=[true,true,true,true,true,tag==='studio'||tag==='photo'||tag==='real']
 const opts=n=>({...strategyFor(0,n),regions:enabled,asymmetry:true,start:'current'})
 const ext=dev?keys.map(k=>labels[k]):null
 if(dev)assert(ext.every(Boolean))
 const start=performance.now()
 const results={}
 function save(q,ims,label){
    const r=structuredClone({...q,views:undefined,learned:undefined})
    r.views=q.views;r.learned=q.learned
    if(enabled[5])head.solveHead(model,shell,r,ims,baseline,{rest:shell.at(baseline),enabled:true,prior:true,hairPrior:true,asymmetry:true})
    const warp=mergedVolume(model,r,enabled,true,...corrections(r,true))
    const v=solver.mixFit(baseline,r,1,enabled)
    const mesh=getVertices({...v,character:warp})
    if(!mesh.every(Number.isFinite))throw Error(name+' '+label)
    const f=folder+name+'_'+label
    fs.writeFileSync(f+'.f32',Buffer.from(mesh.buffer,mesh.byteOffset,mesh.byteLength))
    results[label]={ms:performance.now()-start,n:r.merged?.n,weights:r.merged?.weights,delta:r.after.map(t=>t.averages)}
 }
 const n=keys.length
 const conditioned=dev?averaged(model,list,baseline,opts(n),ext):fitSet(model,list,baseline,opts(n))
 assert(conditioned.merged)
 save(conditioned,list,'chosen')
 if(dev){
    const main=list.slice(0,1)
    const first=solver.fit(model,main,baseline,{...opts(1),proposal:ext[0]})
    save(first,main,'single')
    const original=solver.fit(model,list,baseline,{...opts(n),proposal:ext[0]})
    save(original,list,'unrestricted')
    save(soften(model,original,.09,.062),list,'limit')
    const group=proposals(model.regression,list,ext)
    const estimate=consensus(model.regression,group)
    const q=solver.fit(model,list,baseline,{...opts(n),proposal:estimate})
    save(q,list,'fuse')
    save(soften(model,q,.24,.10),list,'moderate')
    save(soften(model,q,.0,.0),list,'meanPose')
    save(soften(model,q,.045,.027),list,'weak')
    const v=consensus(model.regression,group,.31)
    const z=solver.fit(model,list,baseline,{...opts(n),proposal:v})
    save(soften(model,z,.09,.062),list,'front')
 }
 console.log(name,conditioned.merged.n,conditioned.merged.weights?.map(w=>w.toFixed(3)),Math.round(performance.now()-start))
 fs.writeFileSync(folder+name+'.json',JSON.stringify(results))
}
