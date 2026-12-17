import fs from 'node:fs'
import{getPhoto,labDir,read}from'../engine/photo-lab.mjs'
import{quantile}from'../src/photo/scalp.js'
const keys=process.argv.slice(2)
const data={}
for(const id of keys.length?keys:Object.keys(read(labDir+'/results.json'))){
 const p=getPhoto(id)
 if(!p?.appearance?.scalp)continue
 const {rays,skin,state,edge,apex,visible,continuity,rim,ratio,occluded}=p.appearance.scalp,v=p.plane
 const a=rays.filter(q=>Math.abs(q.dir)<37)
 const Y=c=>Math.round(.26*c[0]+.63*c[1]+.11*c[2])
 const values=a.filter(u=>u.picked).map(u=>{
  const t=u.dir*Math.PI/180
  const at=(x,z=0)=>v.pixel(x*Math.sin(t)+z*Math.cos(t),x*Math.cos(t)-7-z*Math.sin(t))
  const sample=(d,z=0)=>v.color(...at(d,z))
  const ip=u.picked.d,ins=[0,2,4,6,8,10,12,14,16].map(x=>v.region(...at(ip-2-x))===1).filter(Boolean).length
  const gap=ip-u.inner,other=Y(sample(ip+4)),c=Y(sample(ip-4))
  return {gap,other,c,ins,sep:u.end-ip,cf:u.picked.conf,a:Y(sample(ip-13)),b:Y(sample(ip-20))}
 })
 const sum=k=>quantile(values.map(v=>v[k]))
 const good=values.filter(v=>v.ins<=1&&v.gap<=5&&v.cf>.49).length
 const hair=Array.from(p.parts.classes).filter(m=>m===1).length/(p.parts.w*p.parts.h)
 const long=rays.filter(y=>Math.abs(y.dir)>40&&y.covered>10)
 const ok=a.filter(q=>q.covered<6).length
 data[id]={state,y:Y(skin),edge,apex,visible,continuity,rim,ratio,occluded,hair,long:long.length,ok,good,n:a.length,...Object.fromEntries(['gap','other','c','ins','sep','cf','a','b'].map(k=>[k,sum(k)]))}
 if(keys.length||state==='bare'||state==='sparse')console.log(id,...Object.values(data[id]).map(x=>typeof x==='number'?Math.round(x*100)/100:x))
}
fs.writeFileSync(labDir+'/scalp-probe.json',JSON.stringify(data))

