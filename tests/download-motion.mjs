// Use the JSON files that are actually delivered. Distinguish displacement
// due to the static shape from the chosen mouth and eyelid expression.
import {read,rig,getVertices,areas,score,model}from '../engine/photo-lab.mjs'
import {Motion}from '../src/motion.js'
import fs from 'node:fs'
const root='build/v75/variantsK/'
const A=rig.rest,W=areas(A)
const out={}
for(let k of ['R1','R2','R3']){
 const pts={}
 for(let mode of ['single','fused']){
   const q=read(root+k+'-'+mode+'.json').settings
   const c=q.values,rest=getVertices({...c,character:q.character})
   const action=new Motion().evaluate(0,{...c,vitality:0},null,0,false)
   rig.pose(action)
   pts[mode]={rest,posed:rig.pos.slice()}
 }
 const data=out[k]={}
 for(const t of ['rest','posed']){
  data[t]=score(pts.single[t],pts.fused[t],A,W)
  console.log(k,t,data[t].face.mean,data[t].upper.mean)
 }
}
fs.writeFileSync('qa/v75/model-difference.json',JSON.stringify(out,null,1))
