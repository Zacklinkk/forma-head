// Four fixed head variations per cut. Never use held-out head shapes,
// input portraits or anthropometric measurements to populate this bank.
import {getPhoto,read}from './photo-lab.mjs'
import {footprint,W,H}from '../src/photo/silhouette.js'
import {orientation}from '../src/photo/hair-direction.js'
import {hairStyles}from '../src/lib/groom-styles.js'
import fs from 'node:fs'
if(process.env.CAPTURE!=='../v76/calib')throw Error('Only the v76 calibration design is accepted')
const {variants,plan}=read('qa/v76/calib/plan.json')
const cuts=[],details=[]
const combine=arrays=>Array.from(arrays[0],(_,j)=>{
 const arr=arrays.map(a=>a[j])
 return Math.round(arr.reduce((x,y)=>x+y,0)/arr.length)
})
for(let id=0;id<hairStyles.length;id++){
 const images=Object.keys(variants).map(tag=>getPhoto(tag+'g'+id))
 if(images.length!==4||images.some(q=>!q?.plane))throw Error('Missing evidence for '+id)
 const metrics=images.map(q=>q.appearance.metrics)
 const all=images.map(im=>footprint(im.plane))
 const arr=combine(all.map(r=>r.map(x=>Math.max(0,x))))
 const row=[]
 for(let a=0;a<W*H;){
    let b=a+1
    while(b<arr.length&&arr[b]===arr[a])b++
    row.push(b-a,arr[a]);a=b
 }
 const goal=k=>+(metrics.reduce((s,q)=>s+q[k],0)/4).toFixed(2)
 const h=images.map(q=>orientation(q.plane))
 if(!h.every(Boolean))throw Error('Missing colour channels for '+id)
 const result={high:goal('high'),width:goal('width'),end:goal('end'),field:combine(h)}
 if(![result.high,result.width,result.end].every(Number.isFinite)||result.high<78)throw Error('Hair outline '+id)
 cuts.push(row);details.push(result)
 console.log(id,hairStyles[id][0],result.high,result.width,result.end)
}
if(cuts.length*4!==plan.length)throw Error('Missing hair styles')
fs.writeFileSync('src/lib/groom-shapes.json',JSON.stringify(cuts)+'\n')
fs.writeFileSync('src/lib/groom-detail.json',JSON.stringify(details)+'\n')
