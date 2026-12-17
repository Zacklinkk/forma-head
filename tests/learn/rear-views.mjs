// Additional controlled comparison. The five shapes are historical v7.5
// experiments. No side or target vertex is passed into the single-view solve.
import fs from 'node:fs'
import {createRequire}from 'node:module'
import {getPhoto,read,baseline,model,solver,shell,head,dimensions,getVertices}from'../../engine/photo-lab.mjs'
import {suggestProfile}from'../../src/photo/profile.js'
import {fitSet,corrections}from'../../src/lib/view-consensus.js'
import {strategyFor}from'../../src/photo/strategy.js'
import {mergedVolume}from'../../src/photo/field.js'
const {PNG}=createRequire(import.meta.url)('../../node_modules/playwright-core/lib/utilsBundle.js')
const path=process.env.PROFILE_DIR||'build/v75/oracleProfile/'
const directory=process.env.PROFILE_PLAN||'qa/v75/oracle/'
const reference=process.env.PROFILE_RIG||'build/portable75'
const output=process.env.PROFILE_OUT||'qa/v76/back-profiles.json'
const {variants}=read(directory+'plan.json')
const records=read(path+'results.json')
const enabled=Array(6).fill(true)
const kinds={single:['front'],oblique:['front','left','right'],bareOblique:['front','bareLeft','bareRight'],profile:['front','profile'],full:['front','left','right','profile'],allBare:['bare','bareLeft','bareRight','profile']}
const results=[]
function measure(views,base){
  const photos=views.map(p=>p.profile?{...p,points:structuredClone(p.points),edits:{}}:p)
  const q=fitSet(model,photos,base,{...strategyFor(0,photos.length),start:'current',regions:enabled,asymmetry:true})
  const h=head.solveHead(model,shell,q,photos,base,{rest:shell.at(base),enabled:true,prior:true,hairPrior:true,asymmetry:true})
  const W=mergedVolume(model,q,enabled,true,...corrections(q,true))
  const values=solver.mixFit(base,q,1,enabled)
  return {...dimensions(getVertices({...values,character:W})),rearSkin:h.views.map(v=>v.obs.filter(t=>t.kind==='skin'&&t.zone==='back').length),prior:!!q.learned}
}
for(const k of Object.keys(variants)){
 const row={k},id=k+'-profile',entry=records[id]
 const {width:w,height:h,data:rgba}=PNG.sync.read(fs.readFileSync(entry.path))
 const parts={...entry.part,classes:fs.readFileSync(path+id+'.bin')}
 const p={w,h,rgba,id,parts,profile:true,suggested:true,edits:{}}
 const picked=suggestProfile(p)
 if(picked&&!picked.ambiguous)p.points=picked.points
 for(const [test,names]of Object.entries(kinds)){
   const list=names.map(name=>name==='profile'?(p.points?p:null):getPhoto(k+'-'+name))
   if(list.every(Boolean))row[test]=measure(list,baseline)
 }
 results.push(row)
 console.log(k,Object.keys(row).length,new Date().toISOString())
}
// Load only the scoring side of the original rig now.
process.env.LABBASE=reference
const target=await import('../../engine/photo-lab.mjs?reference-rear')
for(const r of results)r.truth=dimensions(target.getVertices({...target.baseline,...variants[r.k]}))
const data={}
for(const name in kinds){
 const common=results.filter(t=>t[name])
 const mae=k=>common.length?common.reduce((s,t)=>s+Math.abs(t[name][k]-t.truth[k]),0)/common.length:null
 const summary=data[name]={n:common.length,top:mae('top'),breadth:mae('breadth'),back:mae('back')}
 console.log(name,summary.n,[summary.top,summary.breadth,summary.back].map(v=>v?.toFixed(3)))
}
fs.writeFileSync(output,JSON.stringify({reference,kinds,data,results},null,2)+'\n')
