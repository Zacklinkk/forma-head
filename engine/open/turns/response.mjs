// A generous fringe or an updo can cover an entire rim. Calibrate what
// moves with the skull on each preset, using synthetic front views only.
// Never read the verification batch when building these coefficients.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {run} from '../../../tests/driver.mjs'
import {hairSectors,innerSectors,facialSpans} from '../../../src/photo/head-evidence.js'
import {hairStyles} from '../../../src/lib/groom-styles.js'

const all=[7,15,18,8,10,16,9,11,17]
const [mode='all',list=all.join(',')]=process.argv.slice(2)
const ids=list.split(',').map(Number)
assert(['capture','reduce','all'].includes(mode)&&ids.every(id=>all.includes(id)))
const root='qa/turns/response/'
fs.mkdirSync(root,{recursive:true})
const digest=createHash('sha256').update(fs.readFileSync('qa/editor.html'))
   .update(fs.readFileSync(new URL('response.mjs',import.meta.url))).digest('hex')
const grid=[]
for(const crown of [-.36,.36])for(const skullWidth of [-.39,.39])for(const occiput of [-.31,.31])
 grid.push({crown,skullWidth,occiput})
for(const lightAngle of [-32,8,38])grid.push({crown:0,skullWidth:0,occiput:0,lightAngle})
// Probe the response to grooming independently from the three head
// controls. Zero refers to that style's own resting volume.
for(const height of [-.38,.38])for(const breadth of [-.38,.38])
 grid.push({crown:0,skullWidth:0,occiput:0,height,breadth})
// Eye-normalized coordinates change with visible face width even when
// the vault stays fixed. Distinguish this from local forehead controls.
const visible=['width','foreheadHeight','templeSpan']
for(const key of visible)for(const d of [-.38,.38])grid.push({[key]:d})
// One shared volume control changes the entire groom. Keep its response
// separate from the local crown/side controls above and from the skull.
for(const bulk of [-.48,.57])grid.push({bulk})
const save=(name,data)=>fs.writeFileSync(root+name+'.json',JSON.stringify(data)+'\n')
if(mode!=='reduce')await run('qa/editor.html',async(page,ctx,errors)=>{
 page.setDefaultTimeout(200000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(async()=>{
   await lab.press(null,'basis:4')
   lab.lock(true)
   window.neutralHead=structuredClone(lab.get().values)
 })
 for(const id of ids){
   const samples=[]
   for(const v of grid){
     const observation=await page.evaluate(async({id,v})=>{
       const a=lab.get(),s=lab.stage,pr=lab.hairStyles[id][1]
       Object.assign(a.flags,{live:false,specs:false,hair:true})
       Object.assign(a.values,window.neutralHead)
       for(const key of new Set([...lab.hairKeys,...lab.hairStyles.flatMap(o=>Object.keys(o[1]))]))
         a.values[key]=pr[key]??lab.defaultControls[key]
       const {height:lift=0,breadth=0,...parameters}=v
       Object.assign(a.values,parameters)
       a.values.crownVolume=(pr.crownVolume||0)+lift
       a.values.sideVolume=(pr.sideVolume||0)+breadth
       await s.useHair(pr.cutStyle)
       const w=616,h=764
       s.resize(w,h,1)
       // Same focal distance across styles, with extra air above the tail.
       const cy=pr.cutStyle===2?-9:pr.cutStyle===4?1:-64
       const height=pr.cutStyle===2?405:pr.cutStyle===4?475:552
       Object.assign(s.cam,{yaw:0,pitch:0,panX:0,panY:-22-cy,zoom:height/396})
       lab.markDirty();lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
       const c=document.createElement('canvas');c.width=w;c.height=h
       const g=c.getContext('2d',{willReadFrequently:true})
       g.fillStyle='#edf0f3';g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
       const api=calibrate,im=await api.readImage(c)
       const plane=api.imagePlane({...im,image:c},await api.segment(c))
       const {scalp,metrics}=api.readAppearance(plane,{isFemale:true})
       const idx=[54,284,103,332,234,454,172,397,168,152,98,327,61,291]
       const points=idx.map(i=>[i,plane.p[i],plane.region(...plane.pixel(...plane.p[i]))])
       const rays=scalp.rays.map(({dir,covered,end,inner})=>({dir,covered,end,inner}))
       return {rays,points,state:scalp.state,clearance:metrics.clearance,cropped:metrics.cropped,high:metrics.high,width:metrics.width}
     },{id,v})
     assert(!errors.length)
     assert.equal(observation.cropped,false,'Increase vertical field of view')
     const {rays,points,state,high,width,clearance}=observation
     const p=[],classes=new Map()
     for(const [key,xy,part] of points){
       p[key]=xy;classes.set(xy.join(','),part)
     }
     const plane={p,pixel:(u,v)=>[u,v],region:(u,v)=>classes.get(u+','+v)}
     samples.push({v,state,clearance,shape:[...hairSectors({rays}),high,width,...innerSectors({rays})],spans:facialSpans({plane},0,0)})
   }
   save(id,{digest,id,samples})
   console.log('Captured',id,hairStyles[id][0],samples.length)
 }
},{width:1060,height:864,offline:true,hash:'#editor'})

const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
const med=xs=>{
 const a=xs.slice().sort((a,b)=>a-b)
 return .5*(a[(a.length-1)>>1]+a[a.length>>1])
}
const round=x=>+x.toFixed(3)
if(mode!=='capture'){
 const coefficients={}
 for(const id of all){
   const file=JSON.parse(fs.readFileSync(root+id+'.json','utf8'))
   assert.equal(file.digest,digest)
   assert.deepEqual(file.samples.map(s=>s.v),grid)
   const samples=file.samples.slice(0,11)
   const volume=file.samples.slice(11,15)
   const face=file.samples.slice(15,21)
   const [low,high]=file.samples.slice(21)
   const change=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?round((b-a)/(high.v.bulk-low.v.bulk)):null
   const loft=low.shape.slice(0,8).map((a,i)=>change(a,high.shape[i]))
   const edgeLift=Array.from({length:4},(_,i)=>change(low.clearance?.[i],high.clearance?.[i]))
   const outer=samples.slice(0,8)
   const fit=i=>{
     if(!samples.every(r=>Number.isFinite(r.shape[i])))return null
     const keys=['crown','skullWidth','occiput']
     const slope=keys.map(k=>{
       const pairs=outer.filter(r=>r.v[k]<0).map(r=>{
         const s=outer.find(t=>t.v[k]>0&&keys.every(j=>j===k||r.v[j]===t.v[j]))
         return (s.shape[i]-r.shape[i])/(s.v[k]-r.v[k])
       })
       return .5*(med(pairs)+mean(pairs))
     })
     const intercepts=samples.map(s=>s.shape[i]-keys.reduce((z,k,j)=>z+s.v[k]*slope[j],0))
     const mu=.6*med(intercepts)+.4*med(intercepts.slice(8))
     const residual=Math.sqrt(mean(intercepts.map(x=>(x-mu)**2)))
     const nuisance=['height','breadth'].map(k=>{
       if(volume.some(r=>!Number.isFinite(r.shape[i])))return 0
       return mean(volume.map(r=>r.shape[i]/r.v[k]))
     })
     const local=visible.map((key,j)=>{
       const [a,b]=face.slice(2*j,2*j+2)
       if(!Number.isFinite(a.shape[i])||!Number.isFinite(b.shape[i]))return 0
       return (b.shape[i]-a.shape[i])/(b.v[key]-a.v[key])
     })
     return [mu,...slope,residual,...nuisance,...local].map(round)
   }
   const shape=Array.from({length:6},(_,i)=>fit(i))
   const spans=Array.from({length:7},(_,i)=>{
     const a=samples.map(s=>s.spans[i]).filter(Number.isFinite)
     return a.length>=8?round(med(a)):null
   })
   assert(shape.filter(Boolean).length>=3,'Too few bilateral sectors for '+id)
   assert(spans.filter(Number.isFinite).length>=5)
   const extent=[fit(6),fit(7)]
   assert(extent.every(Boolean))
   const inner=Array.from({length:6},(_,i)=>fit(i+8))
   coefficients[id]={shape,spans,extent,inner,loft,edgeLift}
   console.log(hairStyles[id][0],shape.map(s=>s?s.join('/'):'-').join(' '))
 }
 save('coefficients',coefficients)
}
