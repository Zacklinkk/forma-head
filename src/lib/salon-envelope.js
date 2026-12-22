// Projected residuals were measured on a fixed, neutral head, registered
// to independently drawn front, profile and rear hairstyle turnarounds.
// Columns are lateral half-span, horizontal offset and posterior clearance.
// Direction only: a view cannot overrule a follicle, elastic or contact.
import table from './salon-envelope.json' with {type:'json'}
import {smooth as S,clamp,mix} from '../rig.js'

import feedback from './salon-remaining.json' with {type:'json'}
export function envelope(kind,p,refine=false){
 const {control:C,rows}=refine?feedback:table
 const blend=(a,b,t)=>a.map((r,j)=>r.map((v,k)=>mix(v,b[j][k],t)))
 let sample
 if(kind===2)sample=blend(C[7],C[15],S(.25,.84,p.curl))
 if(kind===3){
   const wave=blend(C[10],C[16],S(-.14,.58,p.waveSpace))
   const loose=blend(C[8],wave,S(.32,.8,p.curl))
   sample=blend(loose,C[18],S(.28,.79,p.hemTurn))
 }
 if(kind===4)sample=blend(C[9],C[17],S(.05,.92,p.curtain))
 if(kind===5)sample=C[11]
 // A smoothed lookup with one row per unit of elevation. Changing a
 // slider never switches to a different contour at an arbitrary threshold.
 const profile=new Float32Array(3*460)
 let i=0
 for(let q=0;q<460;q++){
   const y=q-150
   while(i+2<sample.length&&y>rows[i+1])i++
   const t=clamp((y-rows[i])/(rows[i+1]-rows[i]))
   const w=.55*t+.45*t*t*(3-2*t)
   for(let k=0;k<3;k++)profile[3*q+k]=mix(sample[i][k],sample[i+1][k],w)
 }
 return profile
}

const {abs,sign,max,min,sin,cos,PI}=Math
export function combProfile(A,p,P,d,first,end,kind){
 const {rand,child,r,s,n,theta}=A,H=p.head
 const Q=p.profile,bank=theta<0?-1:1
 const big=S(.35,.8,p.curl)*S(.08,.66,p.waveSpace)
 const pull=p.parting
 const bob=kind===2,tied=kind>=4
 const side=tied?(A.root[0]<0?-1:1):bank
 let arc=0
 for(let h=1;h<end;h++){
   const j=3*(first+h)
   arc+=.01*Math.hypot(P[j]-P[j-3],P[j+1]-P[j-2],P[j+2]-P[j-1])
   const free=S(0,24,arc)*(tied?S(1,.62,h/(end-1)):1.)
   if(free===0)continue
   const x=P[j]*.01+d[j]-H.cx,y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const idx=3*min(459,max(0,Math.round(150-y)))
   const back=S(-93,-171,z)
   const frontal=S(-86,0,z)
   const flank=S(30.,82.,abs(x))
   const stretch=tied?.72:.84
   const depth=tied?.50:.74
   const temper=S(-253,-114,y)
   const width=(.53+.47*S(-124,62,y))*(.99-.18*big)
   const retreat=back*depth*(tied?S(-44,12,y):temper)
   let dx=(sign(x)*Q[idx]*flank*stretch*width+Q[idx+1]*.56)*free
   let dy=0,dz=Q[idx+2]*retreat*free
   if(!tied){
     // Rotate a free section about the front of the brow. The part is a
     // curve, not a planar split. Side-swept banks have unequal root lift.
     const start=S(31,98,y)*S(-114,-12,z)*S(85,24,abs(x))*free
     const angle=(pull*.26+.074*p.partCurve*sin(.046*(z+38)))*start
     const u=x,v=.76*(y-12)
     dx+=u*(cos(angle)-1)+v*sin(angle)
     dy+=(v*(cos(angle)-1)-u*sin(angle))*.63
     const loft=S(-.1,.65,-side*pull)
     dy+=start*(loft*(1+5*p.templeLift)+1.4*r+1.7*s+2.8*child)
     // Reveal the forehead with an arc instead of a sharp triangular point.
     const w=S(98,71,y)*S(13,52,y)*frontal*S(72,29,abs(x))*free*(A.bank?.25:1)
     const veil=1-S(.24,.73,p.curtain)
     const width=veil*(1-.43*S(-.15,.73,-side*pull))
     dx+=side*w*width*(18+1.7*child+2.7*r-3*p.faceVeil)
     dy+=w*veil*(2.1+3.3*rand+3*p.templeLift)
     dz+=w*veil*(2.6*rand+3*p.templeLift)
   }
   const top=S(75,128,y)*free
   dy-=top*((tied?5.1:7.3)+max(0,y-119)*.26)
   dx-=flank*top*side*3.4
   d[j]+=dx;d[j+1]+=dy;d[j+2]+=dz
 }
}

// Refine the free outline after the locks have been shaped. The radius
// correction is perpendicular to the vertical axis. Fade it out at skin,
// ties and underlayers so the scalp still determines the minimum volume.
export function refineShell(A,p,P,d,first,end,kind){
 const H=p.head,Q=p.residual
 const follow=kind>=4,reach=follow?.4:.68
 for(let k=1;k<end;k++){
   const j=3*(first+k)
   const x=P[j]*.01+d[j]-H.cx,y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const free=S(.02,.27,k/(end-1))*(follow?S(1,.62,k/(end-1)):1)
   const idx=3*min(459,max(0,Math.round(150-y)))
   const side=S(34,88,abs(x))
   const flank=S(-96,-160,z)
   const depth=follow?S(-7,36,y):S(-247,-138,y)
   const broad=S(98,53,y)*S(-238,-90,y)
   const reachX=reach*free*side*(.76+.24*broad)
   d[j]+=reachX*(sign(x)*Q[idx]+.83*Q[idx+1])
   d[j+2]+=reach*free*depth*flank*Q[idx+2]
 }
}
