import fs from 'node:fs'
import {hairStyles} from '../src/lib/groom-styles.js'
const folder=process.env.OUT||'gallery7'
const ids=(process.env.IDS||'6,1,4,0,3,5,2,7,8,10,9,11').split(',').map(Number)
const directions=[
 ['face',0,0,'正面'], ['left',-63,0,'左前方'],['side',85,0,'侧面'],
 ['oblique',137,0,'侧后方'],['back',180,0,'后脑'],['crown',12,68,'俯视']
]
const rows=[]
fs.mkdirSync('qa/'+folder,{recursive:true})
for(const id of ids){
 for(const guides of [0,1]){
  for(const [key,angle,pitch]of directions){
   const name=(guides?'flow':'hair')+id+'-'+key
   if(!process.env.REPLACE&&fs.existsSync('qa/'+folder+'/'+name+'.webp')&&fs.statSync('qa/'+folder+'/'+name+'.webp').size>5000)continue
   const tall=id===11||id===8||id===10
   const zoom=pitch?(id===9?1.04:tall?1.23:1.13):(tall?.975:id===9?1.015:1.098)
   const panY=pitch?16:(tall?-17:id===9?-16:-5)
   rows.push([name,{webp:true,groom:id,base:id>6?4:3,angle,pitch,zoom,panY,guides,density:1,flags:{specs:false}}])
  }
 }
}
fs.writeFileSync('qa/'+folder+'/info.json',JSON.stringify({directions,titles:hairStyles.map(s=>s[0])},null,2))
process.env.OUT=folder;process.env.W=process.env.W||'662';process.env.H=process.env.H||'736'
process.env.CASES=JSON.stringify(rows)
console.log('tasks',rows.length,'profiles',ids)
if(rows.length)await import('./renders.mjs')
