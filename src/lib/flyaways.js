import * as T from 'three'
import {seeded,clamp,smooth} from '../rig.js'

// Procedural child fibres. A curve remains in object space and casts its own view-aligned
// footprint in the vertex shader, independent of the edges of the parent hair cards.
export function filaments(guides,quality=1,kind=0){
 const rng=seeded(861919),rand=k=>(rng()-.5)*k*2
 const layers=[]
 let np=0,ns=0
 for(let guide of guides){
  const group=(guide.slot-1)>>2
  const n=Math.floor((guide.free>.42?[.64,1.16,2.85,5.03][group]:[.25,.67,1.66,2.53][group])*quality+rng())
  for(let i=0;i<n;i++){
   layers.push(guide)
   np+=guide.pts.length*2;ns+=(guide.pts.length-1)*6
  }
 }
 let geo=new T.BufferGeometry(),pos=new Float32Array(np*3),dir=new Float32Array(np*3)
 let data=new Float32Array(np*4),uv=new Float32Array(np*2),idx=new Uint32Array(ns)
 let pin=new Uint32Array(np),j=0,f=0
 const t=new T.Vector3(),n=new T.Vector3(),h=new T.Vector3(),last=new T.Vector3(),p=new T.Vector3()
 for(let {pts,width,free,slot,base} of layers){
  let l=pts.length,seed=rng(),group=(slot-1)>>2
  let tone=group>1?.17+rng()*.83:rng()
  const phase=rng()*6.283,phase2=rng()*6.283
  const k=rand(width*.86),k2=rng()-.42,off0=rand(.62)
  const angle=rand(.23),loose=group===3&&rng()<.205&&free>.19
  let halo=loose?(1.21+rng()**1.3*4.92):(.36+rng()**1.3*2.47)
  let waves=loose?(1.+rng()**2*1.67):.39+.43*rng()
  let offEnd=rand(loose?4.25:2.4),tipEnd=rand(loose?5.22:1.86)
  let len=.74+.26*rng()
  if(kind===1){waves*=.12;halo*=.148;offEnd*=.24;tipEnd*=.11;len=.88+.12*rng()}
  if(kind>1&&loose){halo*=1.36;waves*=1.31;tipEnd*=1.43;offEnd*=1.33}
  let w=(.087+.063*rng())*(loose?.91:1)
  if(kind===1){
    // Short perimeter hairs contribute fine stubble, not isolated
    // full-width dark dots in the tapered sections.
    const L=pts[0].distanceTo(pts[l-1])
    w*=.42+.58*smooth(.6,4.75,L)
  }
  for(let i=0;i<l;i++){
    let a=i/(l-1)
    t.subVectors(pts[Math.min(l-1,i+1)],pts[Math.max(0,i-1)]).normalize()
    n.set(pts[i].x/68,(pts[i].y-12)/101,(pts[i].z+74)/112).normalize()
    h.crossVectors(t,n).normalize()
    if(i&&h.dot(last)<0)h.negate()
    if(i)h.lerp(last,.48).normalize()
    last.copy(h);h.applyAxisAngle(t,angle)
    let wave=waves*(Math.cos(5.64*a+phase)+.4*Math.sin(a*9.9+phase2)+.12*Math.cos(a*20+3*phase))
    let side=(k+wave+offEnd*a*a)*(1-.29*a*a)
    let up=off0+halo*Math.sin(Math.PI*a**.74)+.64*wave+tipEnd*a*a
    if(loose)up+=.91*waves*Math.sin(6.3*a+phase)*Math.sin(a*Math.PI)
    p.copy(pts[i]).addScaledVector(h,side*smooth(0,.17,a)).addScaledVector(n,up*smooth(0,.17,a)).addScaledVector(t,k2*(kind===1?.74:3.5)*a*a)
    const ref=pts[i]
    if(loose&&Math.abs(p.x)>75)p.lerp(ref,.19*smooth(75,98,Math.abs(p.x)))
    let fade=smooth(.01,.17,a)*(1-smooth(len-.39,len,a))
    for(let edge=-1;edge<=1;edge+=2){
     pin[j]=base+i;p.toArray(pos,j*3);t.toArray(dir,j*3)
     data[4*j]=free*a;data[4*j+1]=seed;data[4*j+2]=tone;data[4*j+3]=w*fade
     uv[2*j]=edge;uv[2*j+1]=a
     j++
    }
    if(i){
      idx[f++]=j-4;idx[f++]=j-2;idx[f++]=j-3
      idx[f++]=j-3;idx[f++]=j-2;idx[f++]=j-1
    }
  }
 }
 geo.setAttribute('position',new T.BufferAttribute(pos,3))
 geo.setAttribute('direction',new T.BufferAttribute(dir,3))
 geo.setAttribute('strand',new T.BufferAttribute(data,4))
 geo.setAttribute('uv',new T.BufferAttribute(uv,2))
 geo.setIndex(new T.BufferAttribute(idx,1))
 geo.userData.count=layers.length;geo.userData.pin=pin
 return geo
}
