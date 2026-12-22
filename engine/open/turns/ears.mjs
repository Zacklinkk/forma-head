// Estimate a cut's response to two styling controls. The ear mesh stays
// fixed. No design images, personal data or hand labels are inputs.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'
import {fitEarLocks} from '../../../src/photo/ear-locks.js'

const cuts=[7,8,10,15,16,18]
const [mode='capture',list=cuts.join(',')]=process.argv.slice(2)
const ids=list.split(',').map(Number)
assert(['capture','reduce','test','report'].includes(mode)&&ids.every(id=>cuts.includes(id)))
const root='qa/turns/ears/'
fs.mkdirSync(root,{recursive:true})
const read=n=>JSON.parse(fs.readFileSync(root+n+'.json'))
const save=(n,v)=>fs.writeFileSync(root+n+'.json',JSON.stringify(v)+'\n')
const digest=createHash('sha256').update(fs.readFileSync('qa/editor.html'))
   .update(fs.readFileSync(new URL('ears.mjs',import.meta.url))).digest('hex')
const table=id=>{
  const p=hairStyles[id][1]
  return [[p.earReveal,p.sideTuck],[0,0],[.99,0],[.47,-.88],[.47,.88],
    [.19,0],[.73,.36],[.73,-.36],[.34,-.39],[.34,.39],[.49,0]]
}
const tests=[[.04,-.04],[.92,.07],[.53,-.71],[.55,.72]]
const style=([earReveal,sideTuck])=>({earReveal,sideTuck})
const pair=v=>[v.earReveal,v.sideTuck]
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length
const round=x=>+x.toFixed(4)
const error=(a,b)=>.5*(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]))
if(mode==='capture'||mode==='test')await run('qa/editor.html',async(page,ctx,errors)=>{
 page.setDefaultTimeout(210000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(async()=>{
   await lab.press(null,'basis:4')
   lab.lock(true)
   window.neutral=structuredClone(lab.get().values)
 })
 async function sample(id,settings,j=-1,step=0){
    const {ear,picture}=await page.evaluate(async({id,settings,j})=>{
       const a=lab.get(),s=lab.stage,pr=lab.hairStyles[id][1],test=j>=0
       Object.assign(a.flags,{live:false,specs:false,hair:true})
       Object.assign(a.values,window.neutral)
       for(const k of new Set([...lab.hairKeys,...lab.hairStyles.flatMap(o=>Object.keys(o[1]))]))
         a.values[k]=pr[k]??lab.defaultControls[k]
       if(test)Object.assign(a.values,{eyeSize:.12,chinWidth:-.18,earScale:.11,templeSpan:.09,skullWidth:-.14,
           lightAngle:j%2?31:-26,lightHeight:36})
       Object.assign(a.values,settings)
       await s.useHair(pr.cutStyle)
       const w=test?572:608,h=test?681:702
       s.resize(w,h,1)
       Object.assign(s.cam,{yaw:test?(j%2?2:-2):0,pitch:test?-1.5:0,panX:0,panY:-21,zoom:(test?374:345)/396})
       lab.markDirty();lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
       const c=document.createElement('canvas');c.width=w;c.height=h
       const g=c.getContext('2d',{willReadFrequently:true})
       g.fillStyle=test?'#eae9e3':'#e5e8ee';g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
       const api=calibrate,im=await api.readImage(c)
       const plane=api.imagePlane({...im,image:c},await api.segment(c))
       return {ear:api.readAppearance(plane,{isFemale:true}).metrics.earWindows,
          picture:test?c.toDataURL('image/webp',.95):null}
    },{id,settings,j})
    if(picture)fs.writeFileSync(root+[id,j,step].join('-')+'.webp',Buffer.from(picture.split(',')[1],'base64'))
    assert(!errors.length)
    if(!ear)return null
    assert.equal(ear.length,2)
    assert(ear.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    return ear.map(round)
 }
 for(const id of ids){
    const rows=[]
    if(mode==='capture'){
       for(const p of table(id)){
         const obs=await sample(id,style(p))
         assert(obs,'Need a complete front view for calibration')
         rows.push([...p,...obs])
       }
    }else{
       const preset=hairStyles[id][1]
       for(const [j,truth] of tests.entries()){
          const input=await sample(id,style(truth),j)
          const ref=await sample(id,{},j,1)
          const fit=fitEarLocks(input,{yaw:j%2?2:-2,pitch:-1.5},id,preset)
          const recovered=fit?await sample(id,fit,j,2):ref
          if(!fit)fs.copyFileSync(root+id+'-'+j+'-1.webp',root+id+'-'+j+'-2.webp')
          rows.push({truth,input,ref,fit:fit?pair(fit):null,recovered})
       }
    }
    save(mode+'-'+id,{digest,id,rows})
    console.log(mode,id,hairStyles[id][0],rows.length)
 }
},{width:1110,height:870,offline:true,hash:'#editor'})

if(mode==='reduce'){
 const out={}
 for(const id of cuts){
  const data=read('capture-'+id)
  assert.equal(data.digest,digest)
  assert.equal(data.id,id)
  assert.deepEqual(data.rows.map(t=>t.slice(0,2)),table(id))
  out[id]=data.rows
 }
 save('response',out)
 console.log('Ear coverage responses',cuts.length*table(7).length)
}
if(mode==='report'){
 const entries=[],summary={}
 for(const id of cuts){
   const a=read('test-'+id)
   assert.equal(a.digest,digest)
   assert.equal(a.id,id)
   assert.deepEqual(a.rows.map(r=>r.truth),tests)
   for(const m of a.rows){
     const {truth,fit,input,ref,recovered}=m
     const start=pair(hairStyles[id][1])
     const ok=input&&ref&&recovered
     entries.push({id,used:!!fit,before:ok?error(ref,input):null,after:ok?error(recovered,input):null,
       sliderBefore:error(start,truth),sliderAfter:error(fit||start,truth)})
   }
 }
 function report(rows){
   const ok=rows.filter(r=>r.before!=null)
   const avg=(v,k)=>v.length?round(mean(v.map(r=>r[k]))):null
   return {total:rows.length,used:rows.filter(r=>r.used).length,measured:ok.length,
     before:avg(ok,'before'),after:avg(ok,'after'),
     lower:ok.filter(r=>r.after<r.before).length,equal:ok.filter(r=>r.after===r.before).length,
     sliderBefore:avg(rows,'sliderBefore'),sliderAfter:avg(rows,'sliderAfter')}
 }
 for(const id of cuts)summary[id]=report(entries.filter(t=>t.id===id))
 summary.all=report(entries)
 console.log(summary.all)
 save('results',{description:'Synthetic skin fraction in left and right ear windows. Known cut and face, two controls only.',
   summary,rows:cuts.map(id=>({id,tests:read('test-'+id).rows}))})
}
