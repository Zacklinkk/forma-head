// Secondary arcs on parted cuts. The material roots stay on the moving
// skin. All offsets run before end redistribution and body contact.
import {clamp,smooth as S} from '../rig.js'
import {hash} from './salon-curves.js'
import {placeForelock} from './hairline.js'
const {abs,round,sin,sqrt}=Math

// Turn one layer toward the nape and let a second one break forward.
// The shorter pieces touch the high outside of the shoulder. Long strands
// keep their original front/back routing through the contact solver.
export function shoulderTurn(A,p,P,d,first){
 const {n,id,r,s,child,front,theta}=A
 if(n!==40&&n!==25&&n!==27)return
 const roll=S(.38,.84,p.curl)*S(.19,.68,p.waveSpace)
 const straight=S(.65,.31,p.curl)*S(.67,.24,p.hemTurn)
 if(roll+straight<.005)return
 const side=theta<0?-1:1
 const row=hash(1.712*id-.96),u=hash(3.39*id+.63)
 const a=.74*r+.36*s+.29*child
 const lift=S(.58,.81,row)
 const offset=sin(3.4*round(3.9*abs(theta)))+.39*a+.63*side
 const bulk=1+.23*a
 for(let k=2;k<n;k++){
   const j=3*(first+k)
   const x=P[j]*.01+d[j],h=-P[j+1]*.01-d[j+1],z=P[j+2]*.01+d[j+2]
   if(h< -18)continue
   const y=S(-18,47,h),near=S(51,80,abs(x))
   const bank=near*S(-100,-39,z)*S(113,58,h)*y
   const root=S(.06,.26,k/n)
   d[j+2]-=bank*root*bulk*(23*straight+14*roll)
   if(h<33||n!==40)continue
   const down=S(33,116,h)
   const tip=S(149,221,h)
   const lower=S(137,275,h)
   const wave=sin((h-138)*.044+offset+.83*p.waveShift+1.9*u)
   const shoulder=down*S(219,137,h)
   const f=down*(.76+.22*s+.12*child)
   if(front){
     const rear=lift*shoulder
     const liftOver=rear*(roll+.65*straight)
     d[j]+=side*(liftOver*(5+4*u)+roll*down*(8*wave-4+6*lower+9*sin((h-180)*.033+side*.9)))
     d[j+1]+=liftOver*(6+4*wave)
     d[j+2]+=straight*f*(-16+4*r-9*tip)+roll*f*(11*wave+6+7*a+6*lower)-liftOver*30
     // The independent phases of two turns can add constructively.
     // Return an isolated lock to the outer curl, leaving the tips free.
     if(roll>.002){
       const height=S(82,264,h)
       const width=abs(x)
       const upper=-22+86*height+8*wave+5*a+13*lower
       const fringe=P[j+2]*.01+d[j+2]-upper
       const weight=roll*S(52,139,h)*S(359,303,h)
       d[j+2]-=.43*weight*(fringe+sqrt(fringe*fringe+36))
       const excess=width-(136+8*wave+8*a+4*lower)
       d[j]-=side*.44*weight*(excess+sqrt(excess*excess+25))
       const pinch=S(48,20,width)*S(66,179,h)
       d[j]+=side*3.1*pinch*weight
     }
   }else{
     const seam=near*lift*shoulder
     d[j]+=side*(seam*3*(straight+roll)+roll*down*(5*wave-3*lower))
     d[j+2]+=f*(straight*(20*tip+7+5*r)+roll*(15+12*wave+10*tip))+seam*(10*straight+13*roll)
   }
 }
}

// A narrow row emerging from the front hairline folds back over the
// part. Its apex is behind the frontal plane and spread across the
// crown. Keep this independent of the shorter fringe around the eyes.
export function crownSweep(A,p,P,d,first,paint,skin,pins,edge){
 const {n,r,s,id,child,root,theta}=A
 if(n!==27&&n!==23||A.wisp||A.fringe||p.curtain>.43)return
 const side=theta<0?-1:1
 const H=p.head
 const roll=S(.36,.84,p.curl)*S(-.05,.68,p.waveSpace)
 const wide=S(-.27,.28,-side*p.parting)
 const row=hash(id*3.186+4.138),depth=hash(id*8.32+.21)
 const chance=(.092+.30*wide+.04*roll)*S(.43,.06,p.curtain)
 if(hash(11.448*id+.9)>chance)return
 const drift=3.8*s+2.9*r+2*child+6*(row-.5)
 const c=p.part*.83+p.partCurve*2.26
 const near=S(1,.23,row)
 const start=c*(1-.64*near)+side*(4*row-3.1+2.8*child+2.1*r+near*(4+11*depth))
 placeForelock(skin,pins,first,root,start,-8-15*near+9*depth+2*s+1.6*child+11*edge)
 for(let k=0;k<3;k++)d[3*first+k]=root[k]-.01*P[3*first+k]
 const X=(a,w=0)=>H.cx+side*(H.rx*a/73+drift)+c*w
 const h=102+.82*(H.ry-97)+H.sy+3.2*p.rootAir+6*roll+12*row+2*r+1.8*child+1.7*s
 const crest=H.front+1.6*r+2.5*child-15*depth-13*row
 const front=H.front+3.1*child+5*depth+4*s-7
 const f=5+7*r+3*child+7*p.templeLift-11*p.fringeLen
 const cross=wide*(6+7*row+4*s)
 const path=[root,
  [root[0]-side*(2+row-2.3*near),root[1]+6+3*depth+3*near,root[2]+8+3*near],
  [X(-.59*cross,1)*(1-.73*near)+.73*near*start,.55*h+29-6*near,front+2+5*near],
  [X(-cross*(1-.69*near),1),h-15,front-1],
  [X(-.75*cross,1),h-6,crest+7],
  [X(0,.92),h-1,crest-4],
  [X(13,.84),h,crest-9],
  [X(26,.64),h-4,crest-10],
  [X(42,.36),h-13,crest-11],
  [X(56,.14),h-24+.25*f,crest-15],
  [X(68),h-38+.38*f,crest-23],
  [X(77),h-54+.51*f,crest-38],
  [X(81),35+f,-65+11*r],
  [X(81),15+f,-86+9*r],
  [X(76),f-12,-104+12*r],
  [X(70),f-49,-121+15*r]]
 paint(path,first,n,()=>1)
}

// A part is narrow near the scalp, but its two banks relax as they
// pass the crown. Lead a few of the higher locks over the divide and
// feather the top envelope without suppressing the crown-volume control.
export function relaxPart(A,p,P,d,first){
 const {n,r,s,id,child}=A
 if(A.fringe||p.curtain>.62)return
 const H=p.head
 const curl=S(.36,.85,p.curl),big=curl*S(-.03,.62,p.waveSpace)
 const flip=S(.31,.91,p.hemTurn)
 const shift=p.part*.67
 const ch=H.sy+.83*(H.ry-97)
 const lift=(1+.12*s+.07*child+.08*r)*S(.62,.14,p.curtain)
 const section=hash(2.41*id+.6)-.5
 const drift=.18*shift+1.8*child+3.5*section+2*s
 for(let k=1;k<n;k++){
   const j=3*(first+k)
   const y=P[j+1]*.01+d[j+1]-ch
   if(y<48)continue
   const x=(P[j]*.01+d[j]-H.cx)*73/H.rx,z=P[j+2]*.01+d[j+2]-H.front
   const a=abs(x)
   if(z< -147||a>93)continue
   const side=S(94,53,a),rise=S(74,109,y),high=S(55,91,y)
   const sideward=S(67,17,abs(x-drift))
   const w=S(.1,3.5,k)*S(-147,-69,z)*lift*side
   if(!w)continue
   const touch=S(-77,-16,z),fall=rise*touch
   const crest=S(46,0,abs(x-drift))
   const rake=S(-19,19,z)*S(43,83,y)
   const turn=(1+.12*section)*p.parting
   const catchUp=S(-6,-48,z)*S(-136,-80,z)
   const boost=crest*(6+15*catchUp+2*flip)+2.1*section
   const target=117+4.5*curl+2*big-.0049*(x+shift*.36)**2+1.6*r+s+1.4*child+2.3*section
   const roll=y+rise*boost-touch*high*(4-1.7*big)
   const gap=roll-target
   const lower=.449*(gap+sqrt(gap*gap+20))
   d[j+1]+=w*(roll-y-rise*lower-3.4*rake)
   d[j]+=w*sideward*rise*((drift-x)*(.19+.09*catchUp)+turn*(3+4*big)*touch)
   d[j+2]+=w*(catchUp*sideward*5*rise-rake*(9-4*big+3*flip)-fall*(3+3*big))
 }
}

// Deform the two banks as long arcs. A lower sweep needs extra room in
// front of the frontal bone. Keep the outer canopy, tips and follicles
// independent so that lowering the part does not squash the crown.
export function fallAtPart(A,p,P,d,first,corner,edge){
 const {theta,n,r,s,child,rand}=A,drop=p.fringeDrop
 if(!drop&&!corner&&!edge)return
 const H=p.head,part=.53*p.part
 const angle=theta<0?-1:1
 const loft=1+.12*r+.13*child+.14*s+.06*rand
 const softness=1-.55*S(.18,.71,p.curtain)
 const scale=clamp((H.rx+H.sx*.33)/74,.81,1.19)
 for(let h=1;h<n;h++){
   const j=3*(first+h)
   const x=.01*P[j]+d[j],y=.01*P[j+1]+d[j+1],z=.01*P[j+2]+d[j+2]
   const u=(x-H.cx-part)/scale,a=abs(u)
   if(y< -6||y>119||a>85||z< -64)continue
   const arch=S(84,27,a)*S(117,76,y)
   const front=S(-48,-2,z+.40*a-H.front)
   const lateral=S(9,41,a)*S(86,56,a)
   const weight=front*loft*softness*S(.03,.24,h/(n-1))*S(-6,26,y)*S(118,66,y)
   const near=front*softness*S(.1,2.8,h)*S(24,55,y)*S(107,80,y)*S(42,13,a)
   if(weight+near<.001)continue
   const side=u/(a+3.8)
   const skirt=near*loft*(14*Math.max(0,-edge)+5*drop-6*Math.max(0,edge))
   const down=skirt+weight*(drop*(26*arch+6*lateral)-corner*17*lateral)
   const press=.19*skirt+weight*(drop*(7*arch+5*lateral)-corner*8*lateral)
   const travel=down>0?Math.min(Math.max(0,(y-11)*.74),down):Math.max(-27,down)
   d[j]-=side*press+angle*.07*travel
   d[j+1]-=travel
   d[j+2]+=.46*travel+.18*skirt+Math.max(0,press)*.24
 }
}
