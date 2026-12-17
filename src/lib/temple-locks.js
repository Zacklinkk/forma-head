// Route each family over the ear before it chooses the front or back of
// the shoulder. The root, the elastic band and the parting stay attached.
import {smooth as S,clamp} from '../rig.js'
const {abs,sin,cos,max,min}=Math
export const fallKeys=['partLow','templeArc']
export function templeLocks(data,c,d){
 const {points:P,style,zones,clusters,head}=data
 const kind=head.kind||0
 if(kind<2)return
 const tied=kind>=4
 const delay=c.partLow||0,lift=c.templeArc||0
 let start=head.cap
 for(let k=0;k<style.length;k+=7){
   const index=k/7,n=style[k],zone=zones[index],first=start
   start+=n
   if(!zone||zone===3)continue
   const tint=style[k+6],g=clusters[index]
   const phi=g*3.3715
   const r=.53*sin(phi)+.47*cos(3.13*phi)
   const edge=.5+.5*sin(2.17*phi+.52*cos(.71*phi))
   // The fine temporal locks have a root lifted by the tied hair. Release
   // them tangentially along the forehead, then follow the cheek. Never
   // send the entire bundle forward like a detached loop of fringe.
   if(n===23||(n===27&&!tied)){
    const root=3*first
    const phase=.25+r*.10+(tint-.5)*.04
    const amount=tied?(.88+.12*edge):n===23?.54:.42
    const liftPeak=lift*(tied?8.:12.)
    for(let a=1;a<n;a++){
      const j=root+3*a,u=a/(n-1)
      const y=.01*P[j+1]+d[j+1],x=.01*P[j]+d[j],z=.01*P[j+2]+d[j+2]
      const f=S(.0,phase,u)*S(.734+.06*r,phase+.12,u)
      const h=S(12.,52.,y)
      if(!f||!h)continue
      const fall=f*h
      const across=S(9.,61.,abs(x))
      const rad=amount*(tied?14.8:12.3)+3.66*r
      // Reduce the forward projection above the orbital rim, leave a
      // spread of distinct lengths below the brow.
      const space=max(0,z+.48*y+.295*abs(x)-(tied?36.:48.)-3.6*r)
      const pull=(.46*min(rad*1.6,space)+.54*rad-liftPeak)
      d[j+2]-=fall*(.84+.34*across)*pull
      d[j+1]+=fall*(liftPeak*.41-(tied?4.7:3.8)*amount+1.7*r)
      d[j]+=Math.sign(x)*fall*(tied?(.28*pull+1.1*r):1.4*amount)
    }
    continue
   }
   if(kind!==3||n!==25&&n!==40)continue
   const thin=n===25
   const at=3*(first+(thin?11:16))
   const px=P[at]*.01+d[at],pz=P[at+2]*.01+d[at+2]
   const side=px>0?1:-1
   // Vary release by family so neighbouring layers reach the clavicle at
   // different depths. Only locks over the lateral arc take this route.
   const near=thin?1:S(61.,89.,abs(px))*S(-168.,-101.,pz)*S(-6.,-54.,pz)
   if(near<=.001)continue
   const front=zone===1
   const factor=clamp((thin?.96:.75)+.29*r+.37*delay,.07,1.)
   const peel=85.+21.*r+17.*edge+delay*34.+(thin?15.:0.)
   const shore=clamp(peel+58.+9.*edge,122.,180.)
   const mean=clamp(.53*pz-.47*75.+9.5*r+(front?3.6:-5.),-135.,-31.)
   // A graduated layer ends between the jaw and the trapezius. It may
   // stay between the two broad drapes, with no switch at the ear.
   if(thin&&edge<.76){
     const fin=first+24
     const target=-106.-23.*cos(phi*3.64)-17.5*delay-8.*r-9.*(tint-.5)
     const slide=clamp(target-(.01*P[3*fin+1]+d[3*fin+1]),-6.,91.)
     const originZ=clamp(pz,-130.,-32.)
     const h=1.3*phi+1.37*tint
     for(let a=9;a<n;a++){
       const j=3*(first+a),u=(a-9)/15
       const x=P[j]*.01+d[j],z=P[j+2]*.01+d[j+2]
       const f=S(0.,.61,u),mid=S(.21,.96,u)
       const width=92.+5.6*cos(2.1*phi)+3.5*r+2.*tint
       const trail=originZ*(1.-mid)+(mean+14.*sin(h)*(.65+.34*mid)+16.*r)*mid
       const comb=6.+6.*(c.wave||0)
       const spread=7.6*sin(u*5.5+phi)+comb*cos(6.1*u+h)*u
       d[j]+=f*.78*(side*(width+.4*spread-4.*u)-x)
       d[j+1]+=u*u*(1.64-.64*u)*slide
       d[j+2]+=f*(trail+spread-z)*(.938+.046*r)
     }
     continue
   }
   for(let a=1;a<n;a++){
     const j=3*(first+a),u=a/(n-1)
     const y=P[j+1]*.01+d[j+1]
     if(y>22)continue
     const dep=-y
     const release=S(peel-16,shore,dep)
     const entry=S(-12.,54.,dep)*S(.26,.58,u)
     const w=near*entry*factor*(1.-release)
     if(w<.0001)continue
     const x=P[j]*.01+d[j],z=P[j+2]*.01+d[j+2]
     const end=front?8.:-184.
     const wave=6.24*sin(dep*.041+phi)+4.67*cos(dep*.021+1.61*phi)
     const curtain=mean+wave+(end-mean)*.19*S(13.,peel+22.,dep)
     const offset=side*(93.+5.6*r+8.1*edge+4.3*cos(phi+dep*.037))
     d[j]+=(offset-x)*w*(.61+.14*r)
     d[j+2]+=(curtain-z)*w
   }
 }
}

