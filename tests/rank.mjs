import fs from 'node:fs'
import {imagePlane}from '../src/photo/read.js'
import {matchHair}from '../src/photo/match-hair.js'
const out={}
for(let d of ['haircue','probes']){
 const dir='build/'+d+'/'
 const data=JSON.parse(fs.readFileSync(dir+'data.json'))
 for(let [name,{obs,w,h}]of Object.entries(data)){
  if(name.includes('gallery7'))continue
  const file=name.split('/').at(-1)
  const A=imagePlane({...obs,image:{getContext:()=>({getImageData:()=>({data:null})})}},{w,h,classes:fs.readFileSync(dir+file+'.mask')})
  const rank=matchHair(A).slice(0,5)
  console.log(file,rank.map(({id,score})=>id+'/'+score).join(' '))
  out[name]=rank
 }
}
fs.writeFileSync('qa/rank.json',JSON.stringify(out,null,2))
