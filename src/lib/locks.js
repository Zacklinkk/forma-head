import {smooth,clamp}from '../rig.js'
// The hair card and its flyaways share the same centre line. Evaluate the
// static comb once per edit, then use its shape for lighting, motion and GLB.
export const lockKeys=['bulk','parting','fringeLen','disorder','sweep']
const {sqrt,abs}=Math
export function locks(data,c,d){
 const {bulk=0,parting=0,fringeLen=0,disorder=0,sweep=0}=c
 if(!bulk&&!parting&&!fringeLen&&!disorder&&!sweep)return
 const {points:p,head,style}=data
 let start=head.cap
 for(let k=0;k<style.length;k+=7){
  let n=style[k],speed=style[k+3],tone=style[k+6],zone=data.zones?.[k/7]||0
  const center=zone===3?Math.round(data.joins[k/7]*(n-1)/65535):0
  for(let t0=1;t0<n;t0++){
   if(t0===center)continue
   const i=3*(start+t0),t=t0/(n-1)
   const free=t*speed*(center?smooth(.02,.193,abs(center-t0)/(n-1)):1)
   const level=t0===n-1?i:i+3
   const ax=p[level]-p[i-3],ay=p[level+1]-p[i-2],az=p[level+2]-p[i-1]
   const tangent=ax/sqrt(.0001+ax*ax+ay*ay+az*az)
   const x=p[i]*.01+d[i],y=p[i+1]*.01+d[i+1],z=p[i+2]*.01+d[i+2]
   let nx=x/68,ny=(y-12)/101,nz=(z+74)/112
   const u=1/sqrt(nx*nx+ny*ny+nz*nz+.0001)
   nx*=u;ny*=u;nz*=u
   const top=smooth(20,118,y),front=smooth(-32,26,z)*smooth(19,67,y)
   let dx=smooth(0,.18,free)*smooth(0,.367,t)*parting*15*smooth(0,92,z+117)*(1-smooth(7,70,abs(x-12)))*top
   let dy=-fringeLen*front*t*t*free*12.2,dz=0
   dx+=fringeLen*front*t*free*tangent*7.
   dx+=sweep*(front*14.+9.*top)*t*free*(1-smooth(34,86,abs(x)))
   dy+=sweep*front*t*free*x*.12
   let h=free*(bulk*5.7+disorder*(tone-.33)*t*8)
   if(fringeLen<0){
     const crop=smooth(0,.145,free)*(-fringeLen)*smooth(0,.28,t)*smooth(-132,-24,z)*top
     const a=(x+dx+h*nx)/73,b=(y+dy+h*ny-12)/97,f=(z+dz+h*nz+74)/102
     const shrink=crop*Math.max((sqrt(a*a+b*b+f*f)-1)*85-6,0)
     // Shortening combed hair must not fold a guide back over its root.
     h-=Math.min(shrink*.61,Math.max(.0,(data.lift[start+t0-head.cap]*.01+h)*.78))
     dy+=crop*t*free*(9+2.3*tone)
     dx+=crop*free*((tone-.5)*7.1+.92*Math.sin(z*.33+y*.41))
     dz+=crop*free*.92*Math.cos(x*.41+y*.31)
   }
   d[i]+=dx+nx*h;d[i+1]+=dy+ny*h;d[i+2]+=dz+nz*h
  }
  start+=n
 }
}
export function relaxCurves(data,d,passes=2){
 const {points:p,head,style}=data
 let start=head.cap
 for(let k=0;k<style.length;k+=7){
  const n=style[k]
  const tie=data.zones?.[k/7]===3?Math.round(data.joins[k/7]*(n-1)/65535):0
  for(let pass=0;pass<passes;pass++){
   let active=false
   for(let u=1;u<n-1;u++){
    let h=pass%2?n-1-u:u
    if(h===tie)continue
    const j=3*(start+h)
    const a=(p[j]-p[j-3])*.01+d[j]-d[j-3]
    const b=(p[j+1]-p[j-2])*.01+d[j+1]-d[j-2]
    const c=(p[j+2]-p[j-1])*.01+d[j+2]-d[j-1]
    const x=(p[j+3]-p[j])*.01+d[j+3]-d[j]
    const y=(p[j+4]-p[j+1])*.01+d[j+4]-d[j+1]
    const z=(p[j+5]-p[j+2])*.01+d[j+5]-d[j+2]
    const dot=a*x+b*y+c*z+milli,L=a*a+b*b+c*c+milli,R=x*x+y*y+z*z+milli
    if(dot>0&&dot*dot>.185*L*R)continue
    const turn=smooth(.43,-.47,dot/sqrt(L*R))*.68
    const w=clamp(sqrt(L)/(sqrt(L)+sqrt(R)),.24,.76)
    d[j]+=turn*(x*w-a*(1-w))
    d[j+1]+=turn*(y*w-b*(1-w))
    d[j+2]+=turn*(z*w-c*(1-w))
    active=true
   }
   if(!active)break
  }
  start+=n
 }
}
const milli=.00001
