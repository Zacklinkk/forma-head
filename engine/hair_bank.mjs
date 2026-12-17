// Templates contain only quantized hair coverage from twelve renders.
import fs from 'node:fs'
import {W,H,footprint}from '../src/photo/silhouette.js'
import {imagePlane}from '../src/photo/read.js'
const dir='build/haircue/'
const data=JSON.parse(fs.readFileSync(dir+'data.json'))
const bank=[]
for(let j=0;j<12;j++){
 const file='hair'+j+'-face.webp',q=data['qa/gallery7/'+file]
 const {w,h,obs}=q
 const plane=imagePlane({...obs,image:{getContext:()=>({getImageData:()=>({data:null})})}},{w,h,classes:fs.readFileSync(dir+file+'.mask')})
 const arr=footprint(plane)
 // Store runs to keep the offline page small.
 const row=[]
 for(let a=0;a<W*H;){
  let b=a+1;while(b<arr.length&&arr[b]===arr[a])b++
  row.push(b-a,Math.max(0,arr[a]));a=b
 }
 bank.push(row)
}
// Historical experiment only. Production templates use engine/salon.mjs bank.
fs.writeFileSync(dir+'legacy-shapes.json',JSON.stringify(bank)+'\n')
