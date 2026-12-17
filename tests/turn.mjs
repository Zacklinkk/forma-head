import fs from 'node:fs'
const names=Array.from({length:24},(_,j)=>15*j)
const options={base:3,zoom:1.086,panY:-3,t:0}
let rows=names.map(a=>[String(a).padStart(3,'0'),{...options,angle:a}])
for(let [title,angle,pitch]of [['above',0,35],['below',0,-24],['top',12,62],['quarter',-45,28],['jaw',63,-12],['temple',-73,-7]])rows.push([title,{...options,angle,pitch,zoom:1.015}])
process.env.OUT='turn'
process.env.W='960'
process.env.H='1080'
if(process.env.RESUME)rows=rows.filter(([k])=>!fs.existsSync('qa/turn/'+k+'.png'))
process.env.CASES=JSON.stringify(rows)
if(rows.length)await import('./renders.mjs')

