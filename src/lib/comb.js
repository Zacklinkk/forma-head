import * as T from 'three'
import {clamp,smooth} from '../rig.js'
import {onShoulder}from './drape.js'
import {liveOffset} from './hair-motion.js'

// Strokes live in material coordinates, so the same brush follows the style
// after head resizing, inertial motion, and changing the part.
export function combPick(stage,ray,limit=Infinity){
 const {hair,inv,options:o}=stage
 if(!hair.mesh.visible||stage.waitHair)return
 const local=ray.clone().applyMatrix4(inv)
 const {x:sx,y:sy,z:sz}=local.origin,{x:dx,y:dy,z:dz}=local.direction
 const g=hair.body.geometry,{position,uv,zone}=g.attributes
 const P=position.array,U=uv.array,pins=g.userData.pin,q=new T.Vector3()
 const {cap}=hair.data.head
 const allowed=(hair.kind===1?4.1:6.7)/(Math.min(1.65,stage.cam.zoom))
 const r2=allowed*allowed
 let chosen=-1,chosenDepth=0,min=Infinity,point=null
 for(let j=cap;j<position.count;j+=2){
  if(U[j*2+1]<.12)continue
  const i=j*3,p=pins[j]
  let x=.5*(P[i]+P[i+3]),y=.5*(P[i+1]+P[i+4]),z=.5*(P[i+2]+P[i+5])
  const t=(x-sx)*dx+(y-sy)*dy+(z-sz)*dz
  const draped=hair.kind>2&&y< -22&&zone.getX(j)>.5
  if(t<0||(!draped&&t>limit+36))continue
  let u=x-sx-dx*t,v=y-sy-dy*t,w=z-sz-dz*t
  if(!draped&&u*u+v*v+w*w>4900)continue
  const spring=o.spring??1
  x+=liveOffset(g,j,0,spring)
  y+=liveOffset(g,j,1,spring)
  z+=liveOffset(g,j,2,spring)
  if(draped){
    q.set(x,y,z).applyMatrix4(stage.m)
    onShoulder(q,x,y,z,P[i+1],zone.getX(j),stage.clothVolume).applyMatrix4(inv)
    x=q.x;y=q.y;z=q.z
  }
  const dep=(x-sx)*dx+(y-sy)*dy+(z-sz)*dz
  if(dep>limit+2.)continue
  u=x-sx-dx*dep;v=y-sy-dy*dep;w=z-sz-dz*dep
  const d=u*u+v*v+w*w,score=dep+1.11*d
  if(d>r2||score>min)continue
  min=score;chosen=p;chosenDepth=dep;point=[x,y,z]
 }
 if(chosen<0)return
 const packed=hair.data.points
 const anchor=[packed[3*chosen],packed[3*chosen+1],packed[3*chosen+2]].map(v=>v*.01)
 const n=new T.Vector3(point[0]/(73*73),(point[1]-12)/(97*97),(point[2]+74)/(102*102)).normalize()
 if(point[1]<-62)n.set(point[0],0,point[2]+95).normalize()
 return {anchor,normal:n,depth:chosenDepth}
}
export function validComb(u){
 if(!Array.isArray(u)||u.length>64)throw Error('梳发笔迹格式不正确')
 return u.map(b=>{
  if(!b||!Array.isArray(b.anchor)||b.anchor.length!==3||!Array.isArray(b.vec)||b.vec.length!==3||
    ![...b.anchor,...b.vec,b.radius].every(Number.isFinite)||b.radius<9||b.radius>88||
    Math.hypot(...b.anchor)>525||Math.hypot(...b.vec)>b.radius*.67+.01)throw Error('梳发数据超出范围')
  return {anchor:b.anchor,vec:b.vec,radius:b.radius,mirror:!!b.mirror}
 })
}

export function combKernel(data){
 const {style,points:P,head:{cap,kind=0}}=data
 let previous='',cache
 function strokeDelta(stroke,edits){
  const {anchor:[x,y,z],radius:r,vec:[a,b,c],mirror}=stroke
  const r2=r*r
  let start=cap
  for(let j=0;j<style.length;j+=7){
   const n=style[j],hi=start+n
   const join=data.zones?.[j/7]===3?data.joins[j/7]/65535:0
   for(let i=start+1;i<hi;i++){
    let k=i*3,xx=P[k]*.01,yy=P[k+1]*.01,zz=P[k+2]*.01
    if(Math.abs(yy-y)>=r)continue
    const side=mirror&&xx*x<0?-1:1
    const d=((xx-side*x)**2+(yy-y)**2+(zz-z)**2)/r2
    if(d>=1.)continue
    const t=(i-start)/(n-1),pin=join?smooth(0,.143,Math.abs(t-join)):1.
    const weight=(1-d)**3*(1.+1.7*d)*smooth(0.,kind===1?.89:.25,t)*pin
    const amount=kind===1?.29:1
    const h=amount*weight
    edits[k]+=a*h*side*(mirror?smooth(0,Math.min(r*.46,21),Math.abs(xx)):1.)
    edits[k+1]+=b*h;edits[k+2]+=c*h
   }
   start=hi
  }
 }
 // Local length projection with fixed follicles and a second pin at the tie.
 // The stroke is smoothed along its shaft before relaxing the stretch.
 function solve(d,edits){
  let start=cap
  for(let j=0;j<style.length;j+=7){
    const n=style[j],hi=start+n
    const pin=data.zones?.[j/7]===3?start+Math.round((n-1)*data.joins[j/7]/65535):-1
    let active=false
    for(let i=start+1;i<hi;i++){
      let k=3*i
      if(edits[k]||edits[k+1]||edits[k+2]){active=true;break}
    }
    if(!active){start=hi;continue}
    for(let pass=0;pass<4;pass++){
     const dir=pass%2?1:-1
     for(let h=1;h<n;h++){
       const i=dir===1?start+h:hi-h,j=i*3
       if(i!==pin&&i<hi-1&&pass<2)for(let k=j;k<j+3;k++)edits[k]=.60*edits[k]+.20*(edits[k-3]+edits[k+3])
       const a=(P[j]-P[j-3])*.01+d[j]-d[j-3],b=(P[j+1]-P[j-2])*.01+d[j+1]-d[j-2],c=(P[j+2]-P[j-1])*.01+d[j+2]-d[j-1]
       let x=a+edits[j]-edits[j-3],y=b+edits[j+1]-edits[j-2],z=c+edits[j+2]-edits[j-1]
       // Limit both local stretch and reversal of very short segments.
       let delta=1.-Math.sqrt((a*a+b*b+c*c+.0001)/(x*x+y*y+z*z+.0001))
       delta=clamp(delta,-.33,.69)*.83
       const right=i===pin?0:i===start+1||i===pin+1?1:.55,left=1.-right
       edits[j]-=x*delta*right;edits[j+1]-=y*delta*right;edits[j+2]-=z*delta*right
       edits[j-3]+=x*delta*left;edits[j-2]+=y*delta*left;edits[j-1]+=z*delta*left
     }
    }
    for(let i=start+1;i<hi;i++){
      if(i===pin)continue
      const k=3*i
      let x=edits[k],y=edits[k+1],z=edits[k+2]
      const lift=data.lift[i-cap]*.01
      if(lift<30){
        const nx=P[k]/7300,ny=(P[k+1]-1200)/9700,nz=(P[k+2]+7400)/10200
        const inward=nx*x+ny*y+nz*z
        const push=Math.max(0,-lift*.70-inward)/(nx*nx+ny*ny+nz*nz+.0001)
        x+=nx*push;y+=ny*push;z+=nz*push
      }
      const maximum=kind===1?5.:38.
      const q=Math.min(1.,maximum/Math.sqrt(.0001+x*x+y*y+z*z))
      d[k]+=q*x;d[k+1]+=q*y;d[k+2]+=q*z
    }
    start=hi
  }
 }
 return (d,brushes)=>{
   if(!brushes?.length){previous='';cache=null;return}
   const prefix=brushes.slice(0,-1),key=JSON.stringify(prefix)
   if(!cache||previous!==key){
    previous=key;cache=new Float32Array(P.length)
    for(const stroke of prefix)strokeDelta(stroke,cache)
   }
   const edits=cache.slice()
   strokeDelta(brushes.at(-1),edits)
   solve(d,edits)
 }
}
