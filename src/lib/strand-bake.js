// CPU counterpart of fibers.js for GLB export and Blender's native morphs.
// The fragment shader still handles anisotropic specularity in the live viewport.
import {liveOffset} from './hair-motion.js'
import {smooth} from '../rig.js'
export function shapeStrands(g,opt,shift=null,out=new Float32Array(g.attributes.position.array.length)){
 const {position,normal,uv,strand,direction}=g.attributes
 const p=position.array,n=normal.array,S=strand.array
 const {spring=1}=opt
 for(let i=0,j=0,a=0;i<p.length;i+=3,j+=4,a+=2){
  const x=p[i],y=p[i+1],z=p[i+2],t=uv.array[a+1],free=S[j],s=S[j+1]
  let w=free*(.24+t*t*1.05)*spring*(.79+.3*s)
  let dx=(shift?.x||0)*w,dy=(shift?.y||0)*w,dz=(shift?.z||0)*w
  dy+=.13*(dx*x+dz*z)/Math.max(.0001,Math.hypot(x,z))
  dz+=.31*dx*x/70.
  if(g.userData.flex){
   const v=i/3
   dx=liveOffset(g,v,0,spring);dy=liveOffset(g,v,1,spring);dz=liveOffset(g,v,2,spring)
  }
  out[i]=x+dx;out[i+1]=y+dy;out[i+2]=z+dz
 }
 return out
}
export function strandsToGuides(g,positions){
 const pins=g.userData.pin,max=pins[pins.length-1]+1
 const out=new Float32Array(3*max)
 for(let i=0,j=0;i<pins.length;i++,j+=3){
  let v=3*pins[i],w=(i&&pins[i]===pins[i-1])?.5:1
  for(let k=0;k<3;k++)out[v+k]=(positions[j+k]+(w===1?0:out[v+k]))*w
 }
 return out
}
export function hairUV(geo){
 const count=geo.attributes.position.count,uv=geo.attributes.uv.array,data=geo.attributes.strand.array
 let out=new Float32Array(2*count)
 for(let i=0;i<count;i++){
  const slot=data[4*i+3]
  // The last strip stores opaque root texels for geometry under the hairline.
  out[2*i]=slot>0?((slot-1)+.018+.964*uv[2*i])/17:16.5/17
  const t=uv[2*i+1];out[2*i+1]=.012+.984*t*(geo.userData.kind>=2?.775+.225*smooth(.62,1,t):1)
 }
 return out
}
export function hairMap(source){
 const {width:w,height:h,data:p}=source.image
 const canvas=document.createElement('canvas')
 canvas.width=w+w/16;canvas.height=h
 const ctx=canvas.getContext('2d'),out=ctx.createImageData(canvas.width,h),v=out.data
 for(let y=0;y<h;y++)for(let x=0;x<canvas.width;x++){
  const k=4*(y*w+x),i=4*(y*canvas.width+x)
  const val=x<w?Math.round(190+65*p[k+2]/255):209
  v[i]=val;v[i+1]=val;v[i+2]=val
  v[i+3]=x<w?p[k]:Math.round(255*smooth(.04,.125,y/h))
 }
 ctx.putImageData(out,0,0)
 return canvas
}

