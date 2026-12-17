import fs from 'node:fs'
import {hairStyles}from '../../src/lib/groom-styles.js'
const out=process.env.OUT||'v76/hairA'
const ids=(process.env.IDS||'7 8 9 10 11').split(' ').map(Number)
const angles={face:[0,0],left:[-52,0],right:[52,0],side:[87,0],oblique:[137,0],back:[180,0],crown:[12,62],part:[-6,33]}
const rows=[]
const views=(process.env.VIEWS||'face left side back').split(' ')
for(const id of ids){
 const kind=hairStyles[id][1].cutStyle||0,tall=kind===3||kind===5,tied=kind===4
 const opts=JSON.parse(process.env.OPTS||'{}')
 for(const label of views){
  const [angle,pitch]=label==='card'?[({0:-19,1:25,2:-15,3:20,4:-19,5:22,6:23,7:-26,8:28,9:-62,10:-29,11:69,12:-20,13:32,14:-27,15:19,16:38,17:41,18:-24})[id]??22,kind<2?13:2]:angles[label]
  const guides=+process.env.GUIDES||0,webp=true
  const name=(guides?'flow':'hair')+id+'-'+label
  const zoom=label==="card"?(kind<2?1.4:tall?.99:tied?1.03:1.18):pitch?(tied?1.04:tall?1.23:1.13):(tall?.975:tied?1.015:1.098)
  const panY=label==="card"?(kind<2?31:tall?-14:tied?1:11):pitch?16:(tall?-17:tied?-16:-5)
  const f='qa/'+out+'/'+name+'.webp'
  if(!process.env.FORCE&&fs.existsSync(f)&&fs.statSync(f).size>(label==='card'?1750:4000))continue
  rows.push([name,{webp,groom:id,base:kind>=2?4:3,angle,pitch,zoom,panY,guides,density:1,flags:{specs:false},...opts}])
 }
}
process.env.OUT=out;process.env.W=process.env.W||'548';process.env.H=process.env.H||'608'
process.env.CASES=JSON.stringify(rows)
if(rows.length)await import('../renders.mjs')
