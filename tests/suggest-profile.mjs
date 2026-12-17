import fs from 'node:fs'
import {createRequire}from 'node:module'
import {suggestProfile}from '../src/photo/profile.js'
const {PNG}=createRequire(import.meta.url)('../node_modules/playwright-core/lib/utilsBundle.js')
const get=k=>JSON.parse(fs.readFileSync(k+'.json','utf8'))
const ground=get('build/v75/seedB/model').profile
const result={}
for(let dataset of ['data','external2','oracleProfile']){
 const base='build/v75/'+dataset+'/'
 if(!fs.existsSync(base+'results.json'))continue
 for(let [id,d] of Object.entries(get(base+'results'))){
   const target=/-img3$|profile$|-90$/.test(id)
   if(!target&&!process.env.NEGATIVE||!d.part)continue
   const file=d.keep?base+id+'.png':d.path
   const {width:w,height:h,data:rgba}=PNG.sync.read(fs.readFileSync(file))
   const parts={...d.part,classes:fs.readFileSync(base+id+'.bin')}
   const r=suggestProfile({parts,w,h,rgba}),gt=ground[id.split('-')[0]]
   const err=r&&gt&&id.includes('-img3')?r.points.map(([x,y],j)=>+Math.hypot(x-gt[j][0],y-gt[j][1]).toFixed(1)):null
   result[id]={target,hit:!!r,...r,err}
   console.log(id,r?.dir,r?.merit?.toFixed(3),r?.points[1].map(Math.round),err?.join(' '),r?.ambiguous?'?':'')
 }
}
fs.writeFileSync('qa/v75/'+(process.env.NAME||'profiles')+'.json',JSON.stringify(result,null,1))
