import * as T from 'three'
import {smooth}from '../rig.js'

// Hair motion in the moving head frame has two contributions. A rigidly
// pinned root follows the posed *skin triangle* including neck deformation.
// The spring motion begins at zero and grows toward the free end.
export function follicles(data,geometries,guides){
 if(!geometries.length)return null
 const count=guides.length,cols=256
 const pixels=new Float32Array(cols*Math.ceil((1+count)/cols)*4)
 const texture=new T.DataTexture(pixels,cols,pixels.length/(4*cols),T.RGBAFormat,T.FloatType)
 const idx=new Uint16Array(2*data.points.length/3)
 const ids=new Uint32Array(count*3),weights=new Float32Array(count*2)
 const start=new Map()
 for(let i=0;i<count;i++){
  const {pts,base}=guides[i]
  start.set(base,i)
  const tie=data.zones?.[i]===3?data.joins[i]/65535:0
  let dist=0
  for(let j=0;j<pts.length;j++){
    if(j)dist+=pts[j].distanceTo(pts[j-1])
    const w=(1-smooth(1.,(data.head.kind===1?26.:49.),dist))*(tie?1-smooth(.19,.97,j/(pts.length-1)/tie):1)
    if(w>0){
      idx[2*(base+j)]=i+1
      idx[2*(base+j)+1]=Math.round(w*65535)
    }
  }
 }
 for(const geo of geometries){
   const pins=geo.userData.pin,channel=new Uint16Array(pins.length*2)
   for(let i=0;i<pins.length;i++){
     const a=pins[i]*2
     channel[2*i]=idx[a];channel[2*i+1]=idx[a+1]
   }
   geo.setAttribute('follicle',new T.BufferAttribute(channel,2))
   geo.userData.follicles=pixels
 }
 function reset(){
  for(let i=0;i<count;i++){
    const b=guides[i].base
    for(let k=0;k<3;k++)ids[3*i+k]=data.support[3*b+k]
    weights[2*i]=data.uvBary[2*b]*.0001;weights[2*i+1]=data.uvBary[2*b+1]*.0001
  }
 }
 function change(base,faces,j,u,v){
   const i=start.get(base)
   if(i===undefined)return
   for(let k=0;k<3;k++)ids[3*i+k]=faces[j+k]
   weights[2*i]=u;weights[2*i+1]=v
 }
 function update(skin){
   const A=skin.pos,R=skin.shape
   for(let i=0;i<count;i++){
    const a=3*ids[i*3],b=3*ids[i*3+1],c=3*ids[i*3+2]
    const u=weights[2*i],v=weights[2*i+1],w=1-u-v
    for(let k=0;k<3;k++)pixels[4*(i+1)+k]=u*(A[a+k]-R[a+k])+v*(A[b+k]-R[b+k])+w*(A[c+k]-R[c+k])
   }
   texture.needsUpdate=true
 }
 reset()
 return {texture,reset,change,update}
}
