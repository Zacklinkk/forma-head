import {clamp,smooth as S} from '../rig.js'
import {hash} from './salon-curves.js'
import {placeForelock} from './hairline.js'
const {abs}=Math

// Two opposed banks leave a soft arch where the hairline becomes a part.
// Keep the first centimetre bound to the scalp and the tips free at the ear.
export function brushBrow(A,p,P,d,first,kind){
 const {n,fringe,wisp,r,s,child,rand}=A
 if(fringe||wisp||kind>3||p.curtain>.55)return
 const H=p.head,stiff=kind===2?.66:1,part=p.part*.20
 const curl=S(.32,.84,p.curl),wave=curl*S(.19,-.16,p.waveSpace)
 const sweep=p.templeLift+p.partLow
 const lift=(7+6*curl+2.6*wave+.8*p.partLow-3.4*S(.4,.85,p.hemTurn))*stiff
 const w=S(.55,.29,p.curtain)*(1+.22*s+.13*r+.08*child+.06*rand)
 const wide=clamp((H.rx+H.sx*.34)/74,.81,1.18)
 for(let i=1;i<n;i++){
   const j=3*(first+i)
   const z=.01*P[j+2]+d[j+2],y=.01*P[j+1]+d[j+1]
   if(z<-69||y>103||y< -52)continue
   const x=(.01*P[j]+d[j]-part)/wide,a=abs(x)
   const u=x/(a+1.8)
   const firstTurn=S(.4,3.5,i)*S(-24,4,z)*S(103,65,y)*S(-13,29,y)
   const arch=S(55,20,a),level=S(16,44,y)
   if(firstTurn>0){
     const fall=S(11,39,a)*S(73,43,a)
     d[j+1]+=firstTurn*w*(arch*(lift+2*sweep)-fall*(1+wave*7))
     d[j]+=firstTurn*u*arch*w*(5.8+1.5*wave+1.7*level)
     d[j+2]+=firstTurn*arch*w*(3+6*wave)
   }
   const temple=S(.04,.36,i/(n-1))*S(55,81,a)*S(120,82,a)*S(-68,5,z)*S(43,19,y)*S(-50,-7,y)
   if(temple>.001){
     d[j]-=u*temple*(3+9*wave+2*curl)*w
     d[j+1]-=temple*(3+10*wave+3*curl)*w
     d[j+2]+=temple*(2+8*wave)*w
   }
 }
}

// Graduated inner layer. The short locks turn *below* the brow before
// they go around the ear. Only a part of this bank reaches cheek level.
export function roundedCurtain(A,p,P,d,first,paint,skin,pins,edge){
 const {n,r,s,child,id,root,theta}=A
 if(n!==27&&n!==23||A.wisp||A.fringe||p.curtain>.55)return
 const H=p.head,side=theta<0?-1:1
 const curl=S(.33,.79,p.curl)
 const wave=curl*S(.43,-.12,p.waveSpace)
 const roll=curl-wave
 const lob=S(.44,.88,p.hemTurn)
 const broad=S(-.2,.76,-side*p.parting)
 const section=hash(4.017*id+7.635)
 if(section>S(.55,.29,p.curtain)*curl*(.039+.082*broad+.109*wave+.069*roll))return
 const depth=hash(1.2*id+5.18),band=hash(2.376*id+7.163)
 const c=p.part*.79+p.partCurve*2.8+1.4*child+1.5*s
 placeForelock(skin,pins,first,root,c+side*(.52+9*depth+r),-5+16*band+3.2*r+1.3*child+8*edge)
 for(let j=0;j<3;j++)d[3*first+j]=root[j]-.01*P[3*first+j]
 const w=H.rx/73
 const low=2+9*(1-depth)+4*child+10*band+5*s+7*p.templeLift-7*p.fringeLen
 const crest=H.sy+5*s+8*band+4*child+7*p.templeLift+3*p.rootAir
 const delta=3*s+4*r+2.8*child+9*band+6*depth+5*(1-wave)+10
 const X=(a,k=0)=>side*w*(a+delta)+k*c+H.cx
 const z=H.front+2.1*r+3*depth+2.5*band+2.8*child-5
 const f=9*roll+3*wave+14*lob+15*(1-curl-lob)
 const breakY=f+low
 const path=[root,
   [c+side*(1.2+3*depth),root[1]+4+2*s,root[2]+7],
   [c+side*(2+7*depth),75+.6*crest,z+2],
   [X(5,1),81+crest,z+16],
   [X(16,.78),75+.91*crest,z+19],
   [X(24,.60),56+.87*crest,z+20],
   [X(28,.37),36+.71*crest+.34*f,z+17],
   [X(33,.16),16+.8*breakY,z+12],
   [X(41),breakY,z+2],
   [X(51),breakY-14,z-14],
   [X(63),breakY-17,z-34],
   [X(68),breakY-16,z-56],
   [X(71),breakY-13,-77+8*s],
   [X(72),breakY-12,-91+11*r],
   [X(75),breakY-24,-108+9*band],
   [X(72),breakY-46,-112+16*depth],
   [X(73),breakY-75,-117+18*depth]]
 paint(path,first,n,()=>1)
}

// Roll the wide bank away from the part. The arch crosses the top once,
// then narrows and blends over the helix without forming a second shelf.
export function partRoll(A,p,P,d,first,paint,skin,pins,edge){
 const {n,child,r,s,id}=A
 const wave=S(.48,.84,p.curl)*S(.62,.21,p.curtain)*(1-S(.26,.77,p.hemTurn))
 if(wave<.001)return
 const roll=wave*S(.02,.62,p.waveSpace),bang=wave-roll
 faceWave(A,p,P,d,first,paint,skin,pins,edge,wave,roll)
 const hand=p.parting<0?-1:1,strength=S(.03,.59,abs(p.parting))
 const drift=hash(id*3.78+5.49)-.5
 const lift=1+.14*s+.07*child+.19*drift
 for(let i=1;i<n;i++){
   const j=3*(first+i),t=i/(n-1)
   const x=(P[j]*.01+d[j]-p.head.cx)*hand
   const h=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const anchor=S(.5,3.9,i)
   const a=abs(x)
   if(h>26&&z>-103){
     const wide=S(42,0,x)*S(-92,-24,x)
     const top=S(-103,-21,z)*S(29,84,h)*anchor*lift
     d[j+1]+=top*((7*roll+1.8*bang)*wide*strength+roll*.8)
     d[j]+=top*hand*strength*(S(-5,42,x)*S(83,33,x)*(2*roll)+wide*(5.5*roll-1.2*bang))
     d[j+2]+=top*wide*strength*(roll*4+bang*2)
   }
   if(a>31&&h<82&&h>-85&&z>-150){
     const wide=S(.05,.6,-p.parting*(x*hand<0?-1:1))
     const cover=S(34,72,a)*S(129,93,a)*S(78,14,h)*S(-78,-8,h)*S(-146,-36,z)*anchor
     const turn=S(51,84,a)*S(-118,-62,z)*S(39,8,h)*S(-47,-11,h)
     const slip=S(69,99,a)*S(-137,-78,z)*S(49,15,h)*S(-71,-15,h)
     const high=wave*lift
     d[j]-=hand*Math.sign(x)*cover*(slip*(16*bang+9*roll)+turn*wave*2.6+(wide*roll*4.4))
     d[j+1]+=cover*(high*(5.6*(1-wide)-4*wide+5.7*drift+2.5*r+1.4*child)-turn*(6*bang+2*roll))
     d[j+2]+=cover*(roll*(wide*8-4)+high*(7*r+3*child-12*slip))
   }
   if(roll&&n===40&&h<-12){
     const side=x>0?1:-1,down=-h
     const gate=S(12,86,down)*S(.16,.58,t)*roll
     const r0=.6*r+.38*child+.44*s+1.22*drift+.71*side
     const phi=(down-109)*.045+.017*a+r0+1.7*p.waveShift
     const outer=S(33,87,a)
     const bend=gate*(.4+.6*outer)
     const wrist=Math.sin(phi)
     if(A.front){
       d[j]+=hand*side*bend*(5.4*Math.cos(phi)+2.9*Math.sin(.42*phi+side))
       d[j+2]+=bend*(7*wrist+5*drift-2)
     }else{
       d[j]+=hand*side*bend*(5.8*Math.cos(phi-.52))
       d[j+2]-=gate*(9*wrist+5*drift)
     }
   }
 }
}

// Wind the face-framing layer continuously from the part to the chest.
// Split a bank into families rather than switching sides mid-curl. Each
// family follows the same broad helix with independent radius and phase.
function faceWave(A,p,P,d,first,paint,skin,pins,edge,wave,roll){
 const {n,id,theta,child,s,r,root,rand}=A
 if(n!==40||!A.front||wave<.07)return
 const side=theta<0?-1:1,H=p.head
 const wide=S(-.17,.59,-side*p.parting)
 const curl=roll/wave
 const bias=hash(4.53*id+8.13)
 const budget=wave*(.070+.122*wide+.134*wide*curl)*(.90+.37*p.faceVeil)
 if(bias>budget)return
 const group=hash(7.58*id+.68)
 const row=hash(id*.67+3.91)
 const bank=p.part*.94
 const u=H.rx/73
 const A0=2.6*s+1.4*child+2.5*r
 const x0=bank+side*(1.4+8.5*row+2*r)+1.4*child
 placeForelock(skin,pins,first,root,x0,4+13*group+2*s+1.1*child+7*edge)
 for(let j=0;j<3;j++)d[3*first+j]=root[j]-.01*P[3*first+j]
 const X=(x,k=0)=>H.cx+side*(u*x+A0)+k*bank
 const z=H.front+5+5*group+3*row+1.2*child+2*s
 const crest=H.sy+9*row+5*group+3*r+2*child+9*p.templeLift+6*p.rootAir+7*curl
 const low=2+11*row+4*s+2*child+6*group-13*p.fringeLen+6*(1-wide)+5*p.templeLift-4*curl*wide
 const split=13*group+9*row+4*s+2.2*child-9*p.faceVeil
 const path=[root,
   [root[0]+side*(1.8+3*row),root[1]+6+2*r,root[2]+7],
   [X(6,1),79+.58*crest,z-6],
   [X(7,.52),88+.9*crest,z+6],
   [X(17,.10),84+.95*crest,z+13],
   [X(28),67+.84*crest,z+15],
   [X(33+.41*split),36+.73*crest,z+13],
   [X(45+.64*split),20+low+.25*crest,z+9],
   [X(63+.88*split),11+low,z-6-7*group],
   [X(80+.88*split),low+5,z-22-9*group],
   [X(91+.83*split),low+3,z-39-13*group],
   [X(96+.77*split),low-8,z-55-12*group],
   [X(89+.77*split),low-29,z-65-16*group],
   [X(78+.81*split),low-46,z-65-18*group]]
 const length=Math.max(153,214+80*p.hairLength+40*curl+20*r+10*child-32*p.layers*(.8-row)+24*(rand-.5))
 const phase=(group-.5)*1.85+.36*r+.18*child+.7*p.waveShift+.46*side
 const radius=12+8*curl+4*row+3*r+3*s
 for(let i=1;i<=16;i++){
   const t=i/16,swing=S(0,.29,t)
   const down=(46-low)*(1-t)+length*t
   const angle=(down-115)*(.046-.009*p.waveSpace)+phase
   const x=79+11*group+H.sx+8*curl+radius*Math.cos(angle)-14*S(.81,1,t)
   const b=-6+17*row+6*r+2*child
   const y=-down+S(.56,1,t)*(5*Math.sin(angle)+7*s+5*child)
   const back=z-65-18*group
   const rise=S(72,214,down)
   const fz=back+rise*(89+b)+radius*(.64+.22*curl)*Math.sin(angle+1.71)*S(38,145,down)
   path.push([X((79+.81*split)*(1-swing)+swing*x),y,back*(1-swing)+fz*swing])
 }
 // Share a shoulder route with the lining. Blend during the return
 // toward the cheek so a raised fringe cannot turn into a free arch
 // between the jaw and the shirt when the lower wave opens out.
 paint(path,first,n,t=>1-S(.276+.044*(1-curl),.650,t))
}
