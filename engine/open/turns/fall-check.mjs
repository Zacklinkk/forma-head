// Keep the cut and the head fixed within each pair. Only vary the three
// front controls. Render the recovered setting before re-measuring it.
import {run} from '../../../tests/driver.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {fitForelock} from '../../../src/photo/fringe.js'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const root='qa/turns/fall/'
fs.mkdirSync(root,{recursive:true})
const digest=createHash('sha256').update(fs.readFileSync('qa/editor.html'))
  .update(fs.readFileSync(new URL('fall-check.mjs',import.meta.url)))
  .update(fs.readFileSync('src/photo/fringe.js')).digest('hex')
const list=process.argv[2]||'7,18,8,10,16'
const cuts=[7,18,8,10,16]
const tests=[[-.86,.48,.12],[.51,-.37,-.24],[-.20,.08,.60],[.07,.33,-.39],[0,0,0]]
const save=(k,x)=>fs.writeFileSync(root+k+'.json',JSON.stringify(x)+'\n')
const round=x=>+x.toFixed(4)
const average=xs=>round(xs.reduce((a,b)=>a+b,0)/xs.length)

if(list!=='report'){
 const ids=list.split(',').map(Number)
 assert(ids.every(k=>cuts.includes(k)))
 await run('qa/editor.html',async(page,ctx,errors)=>{
   page.setDefaultTimeout(145000)
   await page.waitForFunction(()=>window.formaReady)
   await page.evaluate(async()=>{
     await lab.press(null,'basis:4')
     lab.lock(true)
     window.savedBase=structuredClone(lab.get().values)
   })
   async function sample(id,j,controls,pose,step){
     const {edge,png}=await page.evaluate(async({id,controls,pose,j})=>{
       const s=lab.stage,a=lab.get(),pr=lab.hairStyles[id][1]
       Object.assign(a.flags,{live:false,hair:true,specs:false})
       Object.assign(a.values,window.savedBase)
       for(const k of new Set([...lab.hairKeys,...lab.hairStyles.flatMap(o=>Object.keys(o[1]))]))
         a.values[k]=pr[k]??lab.defaultControls[k]
       Object.assign(a.values,{eyeSize:-.12,chinWidth:.16,templeSpan:-.06,skullWidth:.16,
          lightAngle:j%2?-31:26,lightHeight:35},controls)
       await s.useHair(pr.cutStyle)
       const w=571,h=683
       s.resize(w,h,1)
       Object.assign(s.cam,pose,{panX:0,panY:s.hair.kind===2?-6:46,zoom:(s.hair.kind===2?405:552)/367})
       lab.markDirty();lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
       const c=document.createElement('canvas')
       c.width=w;c.height=h
       const g=c.getContext('2d',{willReadFrequently:true})
       g.fillStyle='#edece7';g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
       const api=calibrate,im=await api.readImage(c)
       const plane=api.imagePlane({...im,image:c},await api.segment(c))
       return {edge:api.readAppearance(plane,{isFemale:true}).metrics.clearance,png:c.toDataURL('image/png')}
     },{id,controls,pose,j})
     assert(!errors.length,errors[0])
     fs.writeFileSync(root+[id,j,step].join('-')+'.png',Buffer.from(png.split(',')[1],'base64'))
     return edge?.map(x=>x==null?null:round(x))??null
   }
   for(const id of ids){
     const rows=[],pr=hairStyles[id][1]
     for(const [j,truth] of tests.entries()){
       const [frontEdge,fringeDrop,cornerEdge]=truth
       const pose={yaw:j%2?2:-2,pitch:j%3?-1.5:1}
       const extra={crownVolume:j%2?.15:-.12,sideVolume:j%2?-.1:.18}
       const input=await sample(id,j,{...extra,frontEdge,fringeDrop,cornerEdge},pose,0)
       const ref=await sample(id,j,extra,pose,1)
       const fit=fitForelock(input,pose,id,pr,extra,1)
       const recovered=fit?await sample(id,j,{...extra,...fit},pose,2):ref
       if(!fit)fs.copyFileSync(root+[id,j,1].join('-')+'.png',root+[id,j,2].join('-')+'.png')
       rows.push({truth,pose,extra,input,ref,fit,recovered})
       console.log(id,j,JSON.stringify(fit))
     }
     save('test-'+id,{id,digest,rows})
   }
 },{width:1100,height:860,offline:true,hash:'#editor'})
}else{
 const groups=[],all=[]
 for(const id of cuts){
   const part=JSON.parse(fs.readFileSync(root+'test-'+id+'.json'))
   assert.equal(part.digest,digest)
   assert(part.id===id&&part.rows.length===tests.length)
   for(const item of part.rows){
     const ok=[0,1,2,3].filter(j=>[item.input,item.ref,item.recovered].every(u=>Number.isFinite(u?.[j])))
     const err=v=>ok.length>=3?average(ok.map(k=>Math.abs(v[k]-item.input[k]))):null
     item.before=err(item.ref);item.after=err(item.recovered)
     all.push(item)
   }
   groups.push({id,rows:part.rows})
 }
 function measure(rows){
   const valid=rows.filter(r=>r.before!=null)
   return {n:rows.length,measured:valid.length,applied:valid.filter(r=>r.fit).length,
     lower:valid.filter(r=>r.after<r.before).length,
     before:average(valid.map(r=>r.before)),after:average(valid.map(r=>r.after))}
 }
 const varied=all.filter(r=>r.truth.some(v=>v!==0))
 const summary={all:measure(all),varied:measure(varied),zero:measure(all.filter(r=>!r.truth.some(v=>v!==0)))}
 for(const g of groups)summary[g.id]=measure(g.rows)
 console.log(summary)
 save('results',{units:'Mean absolute band error with iris separation normalized to 63.24',groups,summary})
}
