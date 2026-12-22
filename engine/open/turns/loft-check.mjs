// Hold the mesh, the hairstyle and the two local volume controls fixed.
// Compare zero lift and an unseen signed lift, then render the estimate.
// The test intentionally supplies the other controls: this isolates the
// common volume fit from cut classification and face reconstruction.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'
import {fitLoft} from '../../../src/photo/loft.js'
import {hairSectors} from '../../../src/photo/head-evidence.js'

const root='qa/turns/loft/'
const ids=[7,15,18,8,10,16,9,11,17]
const selector=process.argv[2]||ids.join(',')
fs.mkdirSync(root,{recursive:true})
const digest=createHash('sha256').update(fs.readFileSync('qa/editor.html'))
 .update(fs.readFileSync(new URL('loft-check.mjs',import.meta.url)))
 .update(fs.readFileSync('src/lib/salon-response.json'))
 .update(fs.readFileSync('src/photo/loft.js')).digest('hex')
const save=(name,x)=>fs.writeFileSync(root+name+'.json',JSON.stringify(x)+'\n')
const round=x=>Number.isFinite(x)?+x.toFixed(4):null
const mean=a=>round(a.reduce((s,x)=>s+x,0)/a.length)
const descriptor=info=>[...hairSectors(info.scalp),info.metrics.high,info.metrics.bilateralWidth].map(round)
const variants=[
 {truth:-.40,pose:{yaw:3,pitch:1},head:{crown:.22,skullWidth:-.14,templeSpan:.11,lightAngle:31},vertical:.18,horizontal:-.14},
 {truth:.475,pose:{yaw:-2.5,pitch:-2},head:{crown:-.17,skullWidth:.21,templeSpan:-.14,lightAngle:-23},vertical:-.09,horizontal:.16}
]
if(selector!=='report'){
 const cuts=selector.split(',').map(Number)
 assert(cuts.every(i=>ids.includes(i)))
 await run('qa/editor.html',async(page,ctx,errors)=>{
   page.setDefaultTimeout(160000)
   await page.waitForFunction(()=>window.formaReady)
   await page.evaluate(async()=>{
     await lab.press(null,'basis:4')
     lab.lock(true)
     window.entry=structuredClone(lab.get().values)
   })
   const capture=async(id,j,pose,controls,bulk,k)=>{
     const result=await page.evaluate(async({id,pose,controls,bulk})=>{
       const s=lab.stage,a=lab.get(),pr=lab.hairStyles[id][1]
       Object.assign(a.flags,{live:false,hair:true,specs:false})
       Object.assign(a.values,window.entry)
       for(const key of new Set([...lab.hairKeys,...lab.hairStyles.flatMap(o=>Object.keys(o[1]))]))
         a.values[key]=pr[key]??lab.defaultControls[key]
       Object.assign(a.values,controls,{bulk})
       await s.useHair(pr.cutStyle)
       const w=672,h=767
       s.resize(w,h,1)
       const cy=pr.cutStyle===2?-9:pr.cutStyle===4?1:-64
       const v=pr.cutStyle===2?405:pr.cutStyle===4?475:552
       Object.assign(s.cam,pose,{panX:0,panY:-22-cy,zoom:v/399})
       lab.markDirty();lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
       const c=document.createElement('canvas')
       c.width=w;c.height=h
       const g=c.getContext('2d',{willReadFrequently:true})
       g.fillStyle='#e5eaef';g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
       const api=calibrate,im=await api.readImage(c)
       const plane=api.imagePlane({...im,image:c},await api.segment(c))
       const {scalp,metrics,hair}=api.readAppearance(plane,{isFemale:true})
       const rays=scalp.rays.map(({dir,covered,end})=>({dir,covered,end}))
       return {scalp:{state:scalp.state,rays},metrics,hair,png:c.toDataURL('image/png')}
     },{id,pose,controls,bulk})
     assert(!errors.length,errors.join(' '))
     fs.writeFileSync(root+[id,j,k].join('-')+'.png',Buffer.from(result.png.split(',')[1],'base64'))
     delete result.png
     return result
   }
   for(const id of cuts){
     const pr=hairStyles[id][1],rows=[]
     for(const [j,v] of variants.entries()){
       const {truth,pose,head,vertical,horizontal}=v
       const controls={...head,crownVolume:(pr.crownVolume||0)+vertical,sideVolume:(pr.sideVolume||0)+horizontal}
       const target=await capture(id,j,pose,controls,truth,0)
       const neutral=await capture(id,j,pose,controls,0,1)
       const estimate=info=>fitLoft(info,pose,id,pr,controls,1)
       const fit=estimate(target),rest=estimate(neutral)
       const recovered=fit?await capture(id,j,pose,controls,fit,2):neutral
       if(!fit)fs.copyFileSync(root+[id,j,1].join('-')+'.png',root+[id,j,2].join('-')+'.png')
       const input=descriptor(target),ref=descriptor(neutral),match=descriptor(recovered)
       const joint=input.map((_,i)=>i).filter(i=>[input,ref,match].every(a=>Number.isFinite(a[i])))
       const distance=arr=>joint.length>=5?mean(joint.map(i=>Math.abs(arr[i]-input[i]))):null
       const before=distance(ref),after=distance(match)
       rows.push({truth,pose,controls,fit,rest,input,ref,match,before,after})
       console.log(id,j,fit,rest,before,after)
     }
     save(id,{id,digest,rows})
   }
 },{width:1080,height:864,offline:true,hash:'#editor'})
}else{
 const groups=ids.map(id=>{
   const part=JSON.parse(fs.readFileSync(root+id+'.json'))
   assert.equal(part.digest,digest)
   assert.equal(part.rows.length,variants.length)
   return {id,rows:part.rows}
 })
 const rows=groups.flatMap(g=>g.rows)
 function summarize(samples){
   const visible=samples.filter(r=>r.before!=null)
   return {n:samples.length,measured:visible.length,available:samples.filter(r=>r.fit!=null).length,
     improved:visible.filter(r=>r.after<r.before).length,
     before:mean(visible.map(r=>r.before)),after:mean(visible.map(r=>r.after)),
     neutralAvailable:samples.filter(r=>r.rest!=null).length,
     neutralMoved:samples.filter(r=>r.rest).length,
     neutralChange:mean(samples.map(r=>Math.abs(r.rest??0)))}
 }
 const summary={all:summarize(rows),tighter:summarize(rows.filter(r=>r.truth<0)),
   fuller:summarize(rows.filter(r=>r.truth>0))}
 console.log(summary)
 save('results',{units:'Mean absolute visible outer boundary error, iris distance 63.24',summary,groups})
}
