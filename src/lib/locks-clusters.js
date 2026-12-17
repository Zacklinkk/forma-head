// Mesoscopic clumps. Strands start in separate follicles, then move as
// loose, correlated locks. No attraction to a single shell or global wave.
import {smooth,clamp}from '../rig.js'
const {round,sin,cos,sqrt,atan2}=Math
export function locksByRegion(data,ctrl,d){
 const {style,points:P,zones,head,joins}=data
 const kind=head.kind||0
 if(kind<2)return
 const groups=new Map(),bob=kind===2,ponied=kind>=4
 let start=head.cap
 const curl=ctrl.wave||0,split=ctrl.separation||0,levels=ctrl.layers||0,period=ctrl.waveSpace||0
 for(let j=0;j<style.length;j+=7){
   const n=style[j],zone=zones[j/7],first=start
   start+=n
   if(!zone||n<28)continue
   const knot=zone===3,a=round(joins[j/7]*(n-1)/65535)
   const index=3*(first+a),seed=style[j+6]
   const x=P[index]*.01,y=P[index+1]*.01,z=P[index+2]*.01
   let id,band
   if(knot){
    const [ox,oy,oz]=head.tie
    id=round((x-ox)/4.52+(seed-.5)*.31)
    band=round(((z-oz)*.81+(y-oy)*(kind===4?.66:-.53))/4.55)
   }else{
    const angle=atan2(x,z+74)
    id=round(angle*7.6+.18*sin(x*.43+z*.093)+(seed-.5)*.55)
    band=round((sqrt(x*x+(z+74)**2)-92)/11.)
   }
   let name=[zone,n,a,id,band].join("/")
   let g=groups.get(name)
   if(!g){
    g={ids:[],mean:new Float32Array(n*3),n,a,phase:id*4.997+band*1.54,tied:knot}
    groups.set(name,g)
   }
   g.ids.push(first)
   const Q=g.mean
   for(let o=0,i=first*3;o<3*n;o++,i++)Q[o]+=P[i]*.01+d[i]
 }
 for(let g of groups.values()){
   const {ids,mean:Q,n,a,phase:p,tied}=g
   const count=ids.length,turn=.43*sin(p*3.91)+.57*cos(p*.73)
   for(let i=0;i<Q.length;i++)Q[i]/=count
   const range=(bob?7:ponied?15:18)*(1+.71*levels)
   const kink=(1.+.166*sin(2.*p))*(1.-.35*period)
   const endLift=range*(.59*turn+.32*sin(p*3.2)+.19*cos(p*8.))
   for(let first of ids){
    let ix=first*3
    let free=0
    const variation=.5*sin(first*.072)+.5*cos(first*.38)
    for(let j=1;j<n;j++){
     const k=ix+j*3,v=j*3
     const t=j/(n-1),u=clamp((j-a)/(n-a-1)),tail=smooth(.01,.6,u)
     const f=tied?tail:smooth(.12,.83,t)
     if(!f)continue
     const dx=Q[v]-Q[v-3],dy=Q[v+1]-Q[v-2],dz=Q[v+2]-Q[v-1]
     if(j>=a)free+=sqrt(dx*dx+dy*dy+dz*dz)
     const arc=free*(bob?.048:.035)*kink
     const x=P[k]*.01+d[k],y=P[k+1]*.01+d[k+1],z=P[k+2]*.01+d[k+2]
     // Bring neighbours together inside a lock, while allowing smaller
     // subgroups to separate at the ends. Root and tie have zero displacement.
     let attraction=(.15+.34*tail+.27*split)*f*(.94+.21*variation)*(1.-.52*smooth(.80,1.,u))
     attraction=clamp(attraction,.0,.76)
     const ripple=f*(.23+.77*tail)*(.42+.80*split)
     const amp=ripple*(bob?4.6:tied?6.5:7.8)+tail*curl*(bob?7.1:tied?9.7:15.31)
     const variationX=amp*(sin(arc+p)+.27*cos(1.7*arc-p*.42))
     const variationZ=amp*(.76*cos(arc*.91+p*.938)+.31*sin(arc*1.48+p*.67))
     const layer=smooth(.12,.98,u)
     const narrow=tied?.147*layer:0
     d[k]+=attraction*(Q[v]-x)+variationX-narrow*(x-(kind===4?17:-3))
     d[k+1]+=.14*attraction*(Q[v+1]-y)+endLift*layer
     d[k+2]+=attraction*(Q[v+2]-z)+variationZ
    }
   }
 }
}
