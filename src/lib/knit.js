import {neckWeight,advectNeck} from './cervical.js'
import {smooth}from '../rig.js'

// Follow the neck at the rolled edge and allow the motion to die out
// toward the shoulders. The thorax stays in world space. Starting from
// an immutable bound surface prevents a repeated turn stretching the knit.
// The opening can slide around the neck. Transfer only part of this
// displacement into the ribbing, then pin the garment at the shoulder.
export const knitGrip=x=>.29*(1-smooth(120,173,Math.abs(x)))
export const knitAnchor=(x,y,z)=>1.-knitGrip(x)*(1.-neckWeight(x,y,z))
export function knitRig(rest){
 const weights=new Float32Array(rest.length/3)
 for(let j=0;j<rest.length;j+=3)weights[j/3]=neckWeight(rest[j],rest[j+1],rest[j+2])
 const work=rest.slice()
 return (bound,out,head,inv,values)=>{
  work.set(bound)
  advectNeck(work,rest,weights,inv,values)
  for(let i=0;i<work.length;i+=3){
    const x=work[i],y=work[i+1],z=work[i+2]
    const t=knitGrip(rest[i])
    for(let k=0;k<3;k++){
      const v=head[k]*x+head[k+4]*y+head[k+8]*z+head[k+12]
      out[i+k]=bound[i+k]+t*(v-bound[i+k])
    }
  }
 }
}
