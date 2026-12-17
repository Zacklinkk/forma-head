import {read,getPhoto,baseline,solver,model,head,shell,labDir}from '../engine/photo-lab.mjs'
import fs from'node:fs'
let dataset=process.env.CAPTURE??'data'
const whole=read(labDir+'/results.json'),out={}
const f=x=>x==null?null:+x.toFixed(2)
const which=process.argv.slice(2)
for(let id of Object.keys(whole)){
 if(which.length&&!which.includes(id))continue
 const p=getPhoto(id)
 if(!p?.plane)continue
 const X=p.plane.p,D=(a,b)=>Math.hypot(...X[a].map((x,i)=>x-X[b][i]))
 const h=solver.fit(model,[p],baseline)
 const v=head.solveHead(model,shell,h,[p],baseline,{rest:shell.base})
 const q=v.views[0],pr=q.prior,sc=p.appearance.scalp
 out[id]={yaw:f(q.L.yaw),pitch:f(q.L.pitch),ratio:f(q.L.mag/p.plane.s),eye:f(D(33,263)),inner:f(D(133,362)),eyeW:f(D(33,133)+D(362,263)),nose:f(D(168,2)),upper:f(D(168,13)),lower:f(D(2,152)),chin:f(D(13,152)),z:f(D(234,454)),bridge:f(D(6,5)),anchors:pr?.spans,fit:h.before[0].averages.map(f),middle:f(pr?.ear?.elevation),match:p.appearance.ranked[0],scalp:sc?.state}
}
fs.writeFileSync('build/v75/stats-'+dataset+'.json',JSON.stringify(out))
console.log(dataset,Object.keys(out).length)
