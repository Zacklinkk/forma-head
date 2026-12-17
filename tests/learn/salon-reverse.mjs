// Reverse experiment. Every hairstyle covers six unseen cranial settings.
// Infer from RGB first. Read the row key only to
// locate the input and join truth after inference. Never pass a style ID,
// base dimensions, pose metadata, or generating settings to the solver.
import {read,getPhoto,baseline,model,shell,solver,getVertices,head,dimensions}from '../../engine/photo-lab.mjs'
import {strategyFor,finishField}from '../../src/photo/strategy.js'
import {mergedVolume}from '../../src/photo/field.js'
import {hairStyles}from '../../src/lib/groom-styles.js'
import {spawn}from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
if(process.env.CAPTURE!=='../v76/hold')throw Error('set CAPTURE=../v76/hold')
const {plan,variants}=read('qa/v76/hold/plan.json')
const out='build/v76/inferred/'
fs.mkdirSync(out,{recursive:true})
const partial=process.env.PARTIAL?new Set(read(process.env.PARTIAL).map(row=>row.id)):null
const items=plan.map(([k])=>k).filter(k=>!partial||partial.has(k))
const n=Number(process.env.JOBS??3)
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null
const corr=(a,b)=>{
 const x=mean(a),y=mean(b)
 const z=a.map((v,j)=>(v-x)*(b[j]-y))
 const r=mean(a.map(v=>(v-x)**2))*mean(b.map(v=>(v-y)**2))
 return r<1e-9?null:mean(z)/Math.sqrt(r)
}
async function apply(j){
 const rest=shell.at(baseline),enabled=Array(6).fill(true)
 for(let index=j;index<items.length;index+=n){
    const key=items[index],f=out+key+'.json'
    if(fs.existsSync(f)&&!process.env.FORCE)continue
    const im=getPhoto(key)
    if(!im){fs.writeFileSync(f,'{"detected":false}');continue}
    const raw=solver.fit(model,[im],baseline,{...strategyFor(0),start:'current',regions:enabled,asymmetry:true})
    const pred={detected:true,learned:!!raw.learned,ranked:im.appearance?.ranked||[],state:im.appearance?.scalp?.state||null}
    for(const withHair of [false,true]){
      const q={...raw,solution:{...raw.solution},changed:[...raw.changed]}
      const h=head.solveHead(model,shell,q,[im],baseline,{rest,enabled:true,asymmetry:true,prior:true,hairPrior:withHair})
      const W=mergedVolume(model,q,enabled,true,...finishField(q))
      const v=solver.mixFit(baseline,q,1,enabled)
      const d=dimensions(getVertices({...v,character:W}))
      const p=h.views[0]?.prior
      pred[withHair?'combined':'skin']={...d,weight:p?.hairWeight||0,crown:v.crown??0,skullWidth:v.skullWidth??0,occiput:v.occiput??0}
    }
    fs.writeFileSync(f,JSON.stringify(pred));console.log('captured',key)
 }
}
if(process.env.JOB!==undefined)await apply(Number(process.env.JOB))
else{
 assert.equal(plan.length,(1+hairStyles.length)*6)
 await Promise.all(Array.from({length:n},(_,j)=>new Promise((ok,bad)=>{
   const child=spawn(process.execPath,[process.argv[1]],{env:{...process.env,JOB:j},stdio:'inherit'})
   child.once('error',bad);child.once('exit',code=>code===0?ok():bad(Error('inference exit '+code)))
 })))
 if(partial){console.log('captured first batch',items.length);process.exit(0)}
 const truth=new Map()
 const subjects=Object.keys(variants)
 const reference=dimensions(getVertices())
 const rows=plan.map(([k,z])=>{
    const answer=read(out+k+'.json')
    const seed=JSON.stringify(z.v)
    if(!truth.has(seed))truth.set(seed,{...z.v,...dimensions(getVertices({...baseline,...z.v}))})
    return {k,preset:z.groom??-1,truth:truth.get(seed),...answer}
 })
 function report(list){
    const valid=list.filter(t=>t.detected)
    const metrics={}
    for(const m of ['top','breadth','back','length','crown','skullWidth','occiput']){
       const target=valid.map(x=>x.truth[m])
       metrics[m]={}
       for(const k of ['fixed','skin','combined']){
          const a=valid.map(q=>k==='fixed'?(reference[m]??baseline[m]??0):q[k][m])
          const err=a.map((v,j)=>v-target[j])
          metrics[m][k]={mae:mean(err.map(Math.abs)),bias:mean(err),correlation:corr(a,target)}
       }
    }
    return {asked:list.length,count:valid.length,supervised:valid.filter(t=>t.learned).length,metrics}
 }
 const styles=hairStyles.map(([name],id)=>({name,id,...report(rows.filter(t=>t.preset===id))}))
 const hair=rows.filter(t=>t.preset>=0),valid=hair.filter(t=>t.detected)
 const score=report(hair)
 score.top1=valid.filter(q=>q.ranked[0]?.id===q.preset).length
 score.top3=valid.filter(q=>q.ranked.slice(0,3).some(t=>t.id===q.preset)).length
 score.used=valid.filter(t=>t.combined.weight>0).length
 const set={score,styles,subjects,bare:report(rows.filter(t=>t.preset<0)),rows}
 console.log('styles',score.count,score.asked,score.top1,score.top3,score.used)
 for(let k of ['top','breadth','back'])console.log(k,score.metrics[k])
 fs.writeFileSync('qa/v76/reverse.json',JSON.stringify(set,null,1))
}
