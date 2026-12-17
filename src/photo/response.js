import table from '../lib/camera-response.json' with {type:'json'}
import {second,revision,alt}from '../lib/artist.js'
import {smooth}from '../rig.js'
const examples=[{},alt.values,{...second.values,...revision,oralSupport:.91}]
const ids=[0,4,3]
const drivers=['feminine','eyeSize','bridge','nasal','alar','malar','width','mandible','jawDrop','chin','mouthWidth','mouthLevel','tip','eyeLevel','innerEyeX','upperLid','lowerLid','chinWidth','browHeight','jawArc','lipSupport','slant','cheekFill','temple']
// Interpolate reprojection bias only. Never infer an identity from the reference bank.
export function compensate(view,base,amount=1){
 if(!amount||view.profile||view.image?.offsets)return
 const yaw=view.yaw
 const reliability=examples.map(e=>{
  const s=drivers.reduce((t,k)=>t+((e[k]||0)-(base[k]||0))**2*(k==='feminine'?4.:1.),0)
  return 1/((.32+s)**1.65)
 })
 const total=reliability.reduce((a,b)=>a+b,0)
 const near=Math.max(...reliability)
 const strength=(.52+.48*smooth(.12,3.9,near))*(1-.32*smooth(15,55,Math.abs(yaw)))*amount
 const offsets=new Float64Array(956)
 for(let j=0;j<ids.length;j++){
   const rows=table[ids[j]]
   let n=0
   while(n+2<rows.length&&yaw>rows[n+1].yaw)n++
   const a=rows[n],b=rows[n+1],t=Math.max(0,Math.min(1,(yaw-a.yaw)/(b.yaw-a.yaw)))
   for(let i=0;i<offsets.length;i++)offsets[i]+=((1-t)*a.delta[i]+t*b.delta[i])*strength*reliability[j]/(12*total)
 }
 view.response=offsets
}
