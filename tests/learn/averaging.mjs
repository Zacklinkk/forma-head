// Alternative estimates evaluated in the development ablation only.
import {smooth}from '../../src/rig.js'
import {estimate}from '../../src/photo/estimate.js'
import {fit}from '../../src/photo/solver.js'
import {soften}from '../../src/lib/view-consensus.js'
// Side frames can move a hidden feature twice, first through the learned
// prediction and then through its silhouette. Fuse in the same 3D chart and
// limit this second displacement. Never average raw screen widths or camera
// positions. A synthetic side frame contributes no additional measurement.
export function proposals(m,images,external=null){
 const entries=images.map((image,i)=>{
   const yaw=Math.abs(image.pose?.yaw||0)
   if(image.profile||image.synthetic||image.excluded?.strokes?.length||yaw>51)return null
   const r=external?.[i]||estimate(m,image)
   if(!r)return null
   return {result:r,i,yaw}
 })
 if(!entries[0])return []
 return entries.filter(Boolean)
}
export function consensus(m,entries,sideWeight=.72){
 if(!entries.length)return null
 const {nodes,radius}=entries[0].result.warp
 const {keys,lo,hi}=m
 const base=entries[0].result
 let sum=0
 const weights=entries.map(({result:p,yaw,i})=>{
   let rms=0
   for(let j=0;j<keys.length;j++){
      const k=keys[j]
      rms+=((p.values[k]-base.values[k])/(hi[j]-lo[j]))**2
   }
   rms=Math.sqrt(rms/keys.length)
   // Down-weight nearly duplicate and heavily foreshortened cameras.
   const perspective=(.43+.57*smooth(3,17,yaw))*(1.-.74*smooth(34,51,yaw))
   const good=(1-.86*smooth(.115,.268,rms))*(1-.65*smooth(.024,.12,p.overflow||0))
   const w=i===0?1:sideWeight*perspective*good
   sum+=w
   return w
 })
 const average=g=>{
   let x=0
   for(let j=0;j<entries.length;j++)x+=weights[j]*g(entries[j].result)
   return x/sum
 }
 const values={}
 for(const k of keys)values[k]=average(p=>p.values[k])
 const coeff=nodes.map((_,j)=>[0,1,2].map(l=>average(p=>p.warp.coeff[j][l])))
 const overflow=average(p=>p.overflow||0)
 return {values,warp:{nodes,radius,coeff},overflow,weights:weights.map(w=>w/sum)}
}
export function averaged(model,images,old,opts,extern){
 const manual=images.some(p=>p.profile||Object.keys(p.edits||{}).length||Object.keys(p.headEdits||{}).length||Object.keys(p.turnEdits||{}).length||p.excluded?.strokes?.length)
 const enabled=images.length>1&&model.regression&&opts.learned===true&&!manual&&!opts.rimOnly
 if(!enabled)return fit(model,images,old,opts)
 const entries=proposals(model.regression,images,extern)
 if(entries.length<2)return fit(model,images,old,opts)
 const proposal=consensus(model.regression,entries)
 const q=fit(model,images,old,{...opts,proposal})
 const out=soften(model,q,.09,.062)
 out.merged={n:entries.length,weights:proposal.weights}
 return out
}
