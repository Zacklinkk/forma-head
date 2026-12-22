// Wind the ends only after the visible perimeter has been measured.
// The subsequent common pass samples the curve and handles contact.
import {placeForelock}from './hairline.js'
import {hash,fract}from './salon-curves.js'
import {clamp,smooth as S,mix}from '../rig.js'
const {abs,min,max,sin,cos,atan2,sqrt,round}=Math

export function finishBob(A,p,P,d,first,bob,paint){
 curlHem(A,p,P,d,first,bob,paint)
 setCurl(A,p,P,d,first,bob)
}
export function finishLoose(A,p,P,d,first,paint,skin,pins,edge){
 rollAtNape(A,p,P,d,first)
 sweptWave(A,p,P,d,first,paint,skin,pins,edge)
 settleLayer(A,p,P,d,first)
 shoulderCurls(A,p,P,d,first,paint)
 freeTemple(A,p,P,d,first)
 dressRoll(A,p,P,d,first)
 turnUnder(A,p,P,d,first)
 longSet(A,p,P,d,first)
}

// Turn the wave on two axes after the tip line has been fitted.
// Let neighbouring long locks share a broad bend. A short underlayer
// takes a different path at the shoulder and the ends fan out again.
function longSet(A,p,P,d,first){
 const {n,theta,id,rand,front,r,s,child}=A
 if(n!==40)return
 const w=S(.40,.83,p.curl)*S(.18,.63,p.waveSpace)*S(.67,.21,p.hemTurn)
 if(w<.001)return
 const last=3*(first+n-1)
 const len=-(P[last+1]*.01+d[last+1])
 const side=theta<0?-1:1
 const layer=S(167,273,len),inner=1-layer
 const tx=P[last]*.01+d[last]
 const u=hash(id*1.81+.14)
 const bank=round(abs(theta)*4.2+.25*r)
 const phase=.74*side+.65*p.waveShift+.73*sin(bank*2.54)+.39*s+.24*r+.12*child
 const lift=.24+.42*rand+.34*u
 const fall=S(153,336,len)
 const reach=front?clamp(345+84*(p.hairLength-.22)+10*s+16*r+9*child+17*lift,191,490):
   clamp(287+105*(p.hairLength-.22)+11*r+6*s+4*child-38*S(52,116,abs(tx)),174,438)
 for(let m=1;m<n;m++){
   const j=3*(first+m),t=m/(n-1)
   const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1]
   const down=-y,h=S(51,178,down),tail=S(202,310,down)
   if(down<38)continue
   const edge=S(8,71,abs(x))
   const pivot=(down-172)*(.043-.006*p.waveSpace)+phase+.6*S(290,370,down)
   const roll=cos(pivot)
   const body=h*fall
   if(front){
     const group=(.42+.58*lift)*p.curl
     const tip=layer*tail
     const turn=sin((down-128)*.045+.24*side+p.waveShift+.65*phase+2.51*u+.32*child)
     const focus=92+19*turn+8*tip+7*r+8*child+10*s+54*(u-.5)
     const aloft=inner*S(30,101,down)*S(198,146,down)
     d[j]+=w*(body*(side*focus-x)*(.17+.08*tip)+side*(6*tip+9*aloft+body*(12*turn+4*roll)))
     d[j+1]+=w*(.36*body*S(.26,1,t)*(len-reach)-16*tip+9*body*roll+7*child*tip)
     d[j+2]+=w*(body*(38*group*roll+6*s-8*tail+8*turn)+aloft*(10+8*u))
   }else{
     const bend=layer*S(64,146,down)
     d[j]+=w*edge*side*(8*bend*sin(pivot+1.45)-12*layer*tail+6*inner*h)
     d[j+1]+=w*(.32*body*S(.26,1,t)*(len-reach)+6*body*roll)
     d[j+2]+=w*body*(27*cos(pivot+1.45)+8*child+4*r+11)
     d[j]-=w*side*S(135,194,down)*S(267,181,down)*S(54,108,abs(x))*9
   }
 }
}

// Give a long, nearly straight cut a radial graduation. Measure each
// free tip in head space so length edits still move all the layers. Only
// the last arc rolls in. Leave short locks at the collar untouched.
function turnUnder(A,p,P,d,first){
 const {n,theta,front,child,r,s,id}=A
 if(n!==40)return
 const straight=S(.64,.31,p.curl)*S(.76,.21,p.hemTurn)
 if(straight<.005)return
 const side=theta<0?-1:1
 const h=3*(first+n-1)
 const length=-.01*P[h+1]-d[h+1]
 const cut=91*(p.hairLength-.27)
 const weight=straight*S(182,248,length-.55*cut)
 if(weight<.001)return
 const f=hash(2.01*id+.5)-.5
 const width=abs(.01*P[h]+d[h]-p.head.cx)
 const skew=clamp((width-19)/92,0,1)
 const outside=front?S(44,93,width):S(12,81,width)
 const rad=front?65:0
 const curve=(width-rad)/(front?54:108)
 const goal=(front?267:291)+cut-34*curve*curve+7*f+3*r+3*child+2*s
 const trim=clamp(length-goal,-26,26)
 const lay=front?1:-1
 for(let i=1;i<n;i++){
   const j=3*(first+i)
   const t=i/(n-1),y=-.01*P[j+1]-d[j+1]
   const rim=S(.71,1,t)*weight
   const turn=clamp(1-(length-y)/73,0,1)
   const arc=turn*turn*weight
   const kick=outside*(front?8:15)*(1+p.tipTurn*.5)
   d[j]+=side*((5.2+3.2*r)*Math.sin(3.6*turn)*weight*outside-kick*arc)
   d[j+1]+=rim*trim*.78
   d[j+2]+=lay*((3+8*skew+3*f)*Math.sin(3.42*turn)-4*turn)*weight
 }
}

// Correlate the crest of neighbouring rolls after the local curl passes.
// The peaks of the face frame and the back do not line up, and parting
// direction and side select a phase without rolling the roots.
function dressRoll(A,p,P,d,first){
 const {front,n,theta,id,s,r,child}=A
 if(n!==40&&n!==25)return
 const wave=S(.36,.86,p.curl)*(1-S(.26,.88,p.hemTurn))
 if(wave<.001)return
 const loose=S(.12,.67,p.waveSpace)
 const side=theta<0?-1:1
 const phase=side*.42+(p.waveShift-.43)*1.94+.19*r+.14*s+.065*child
 const group=.2+.28*p.separation+.24*p.lockSpread
 const variance=phase+.21*sin(id*1.731)*group
 for(let i=1;i<n;i++){
   const j=3*(first+i),down=-.01*P[j+1]-d[j+1]
   if(down<16)continue
   const x=.01*P[j]+d[j],z=.01*P[j+2]+d[j+2]
   const t=i/(n-1),tip=S(.78,1,t)
   const u=wave*S(16,72,down)*S(.3,.65,t)
   const extent=S(35,92,abs(x))
   const ripple=(down-148)*(.059-.015*loose)+variance
   const a=ripple+(front?(abs(x)-90)*.016:abs(x)*.023-.6)+(front?.68:-.13)*group+1.39*tip
   const crest=cos(a+.27*loose),fall=sin(a+.27*loose)
   const lift=(14.8-2.5*loose)*(front?.77+.42*extent:1.08+.01*extent)
   const turn=fall*(.78+.22*extent)
   const coil=(1-loose)*tip
   const inner=front?(1-loose)*S(58,108,down)*S(193,157,down)*(14-8*extent):0
   const direction=front?side:Math.sign(x)*extent
   d[j]+=u*(direction*(crest*lift-5*coil-inner)+(!front?(10+4*loose)*turn*(1-.54*extent):0))
   d[j+1]+=u*tip*(3+7*turn+5*r+4*child)
   const edge=S(95,185,down)
   d[j+2]+=u*(front?1:-1)*(turn*lift+4*crest+6*tip*child-(front?1:6)*edge)
   // The veil turns around an independent centre. Keep it narrow near
   // the neck and let it leave the lining over the top of the sleeve.
   if(front){
     const lead=.04*(down-201)+variance-.31*side
     const veil=S(.05,.86,hash(id*3.04))*S(42,101,down)
     d[j]+=u*side*veil*(9*cos(lead)*loose+.29*lift*crest)
     d[j+1]+=u*veil*(7*sin(lead)+3*child)
   }
 }
}

// As a layer passes the shoulder, guide the underlayer towards the nape
// before the garment pushes its tips away. Stagger the approach across
// clusters to avoid a slanting ridge over the outside of the longer wave.
function rollAtNape(A,p,P,d,first){
 const {n,front,id,theta,s,r,rand,child}=A
 if(n!==40&&n!==25)return
 const wave=S(.28,.81,p.curl)*S(.09,.65,p.waveSpace)
 const roll=(wave+.78*(1-wave)*S(.66,.28,p.curl))*(1-S(.24,.8,p.hemTurn))
 if(!roll)return
 const side=theta<0?-1:1
 const last=3*(first+n-1),length=-P[last+1]*.01-d[last+1]
 const reaches=S(145,188,length)
 const turn=hash(5.34*id+.346)
 const lag=29*(turn-.5)+3*r+3*child
 const detail=7*r+6*s+3*child
 for(let i=1;i<n;i++){
   const j=3*(first+i),t=i/(n-1)
   const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   // On longer waves turn the broad ribbon gradually over each
   // shoulder. Neighbouring sections take turns leading a crest, so
   // the silhouettes do not collapse into a flat line at the tips.
   const down=-y
   const long=wave*S(180,253,length)*S(119,221,down)
   if(long>0){
     const offset=(3*turn+2*r+s)*.32
     const fall=S(203,312,down),arc=S(153,238,down)
     const lift=S(.68,1,t)
     if(front){
       const u=fract(sin((3.481*id+.724)*.817+.384)*41719.781)
       const layer=2*u-1+.09*r+.10*child
       const bank=round(2.9*u)
       const a=(down-119)*(.045+.002*side)+side*.24+.33*bank+.29*r+.17*child+p.waveShift
       const phase=a+.39*sin(a-.5)*fall+.53*layer
       const curl=sin(phase+.55*layer),weight=long*(.33+.38*arc)
       const bias=4*child+3*rand+5*r+3*s
       const width=93+layer*(56+7*p.lockSpread-9*fall)+24*curl+6*fall+bias-7*side*arc
       const turnIn=lift*(27*cos(2.07*bank+.59*side+lift*3.7)+4*child+3*s)
       const depth=19+22*arc+13*cos(phase)+bias*1.04-8*layer+17*sin(phase+1.78*bank+.4*child)+13*lift-15*S(125,169,down)*S(277,219,down)
       d[j]+=weight*(side*(width+turnIn)-x)
       d[j+2]+=weight*(depth-z)*.64
       d[j+1]+=long*lift*(3+3*layer+8*sin(bank*2.83+side)+8*r+3*child)
     }else{
       const a=(down-167)*.053+1.1*side+.03*x+offset*.61+p.waveShift
       const rim=S(23,92,abs(x))
       const fold=cos(a),pull=(5+17*fall+20*fold)*rim+7*sin(a)*fall
       const back=-199-12*arc-15*fold-10*(1-rim)+detail*1.62-4*fall
       d[j]+=long*side*(pull*.22+10*rim*sin(a-.8)+4*cos(1.1*a))
       d[j+1]+=long*lift*(5*child+1+10*r+7*s+2*rim)
       d[j+2]+=long*(back-z)*.54
     }
   }

   // Give the smooth cut some depth just below the shoulder.
   const straight=roll*(1-wave)*S(126,187,down)*reaches
   if(straight>.001){
     const u=(down-158)*.044+.58*side+.48*s+2.3*turn
     const tip=S(.67,1,t)
     const rise=7*cos(u)+detail+6*cos(2*turn+u)
     d[j]+=side*straight*tip*(4*cos(u)+2*child+3*s+2*r)
     d[j+1]+=straight*tip*(2*child+4*s+3.4*r)
     d[j+2]+=straight*(front?.39:.48)*((front?23+10*tip:-202-12*tip)+rise-z)
   }
   const f=roll*S(.13,.4,t)*S(46,98,abs(x))*S(-1,55,-y)
   if(!f)continue
   const h=-y,angle=(h-lag-34)*.052+.57*side+.92*p.waveShift
   const upper=f*S(199,126,h)
   if(!front){
     const bend=S(23,137,h+lag)
     const lane=-112-68*bend-9*S(105,172,h)+detail+(9+5*rand)*(.2+.8*wave)*cos(angle)
     const curl=S(18,66,h)*S(158,99,h)
     const tuck=reaches*upper*(.67+.33*S(.2,.83,turn))
     d[j+2]+=tuck*(lane-z)*.74
     d[j]-=side*tuck*curl*(14+7*turn+5*sin(angle))
     d[j]+=side*upper*(1-reaches)*(3+10*cos(angle-.83))
     d[j+1]-=upper*(1-reaches)*(5+6*turn)*S(60,127,h)
   }else{
     // Face-framing layers travel behind the jaw, then roll forward.
     const turn=S(13,78,h)*S(164,103,h)
     const sweep=-68+detail+18*sin(angle)+24*S(83,153,h)
     d[j+2]+=reaches*upper*turn*(sweep-z)*.73*wave
     d[j]+=side*upper*turn*(3+9*cos(angle+1))*wave
   }
 }
}

// Give the short bob a rolling hem. Above the ear the primary guides
// follow the head, then families wind around different shoulder-free axes.
// Finish one curl at a time rather than cutting diagonally across the neck.
function curlHem(A,p,P,d,first,bob,paint){
 const {n,theta,id,r,s,child,rand}=A
 const side=theta<0?-1:1,H=p.head
 if(n!==30){
   if(A.fringe){
      for(let i=1;i<n;i++){
        const j=(first+i)*3,t=i/(n-1)
        const a=S(.3,1,t)*bob,q=t*7.1+3*r+.31*child
        d[j]+=side*a*(9*sin(q)+9*t)
        d[j+2]+=a*(5*cos(q)+5)
        d[j+1]+=a*(3+3*s+5*sin(2*r)+3*t*cos(q))
      }
   }
   return
 }
 const point=i=>[0,1,2].map(k=>P[(first+i)*3+k]*.01+d[(first+i)*3+k])
 let a=5
 while(a<14&&point(a)[1]>67)a++
 const start=point(a)
 if(start[1]<14||start[0]*side< -8)return
 const origin=atan2(abs(start[0]-H.cx),-74-start[2])
 const source=min(2.43,mix(abs(theta),origin,.24))
 const group=round(source*3.6+.048*s)
 const region=group/3.6
 const free=hash(7.7*group+.18*side)
 const split=hash(2.6*id+.27)
 const air=clamp(.18+.71*rand+.12*s+.09*child)
 // Let the outer families finish their turn. Vary the lift per clump
 // and allow a narrow fan within each clump at its tip.
 const fly=S(.735,.976,split)
 const freeEnd=fly*clamp(.69+.19*p.lockSpread+.20*p.disorder)
 const phaseEnd=hash(3.19*id+.37)*5.65+.30*child
 const e=S(1.02,1.71,source)
 const tuck=clamp(.23+.7*p.earReveal+.29*p.sideTuck*side)
 const bank=mix(region,source,.37)+.033*s+.013*child+.06*(split-.5)
 const phase=5.9*free+.48*side+.51*region+.59*r+.22*child+.78*p.waveShift
 const floor=-87+14*air+7*s+3*child+6*r+12*e-42*(p.hairLength+.49)+6*p.graduation
 const path=[start]
 for(let m=1;m<=16;m++){
    const f=m/16,t=S(0,.39,f)
    const q=f*(11.7-2.4*p.waveSpace+.87*free)+phase
    const under=S(.67,1,f),rim=S(.43,.8,f)
    const arc=bank-e*t*(.44+.49*tuck)+.09*p.templeFlow+(.06+.18*s)*under
    const roll=(13+11*air+11*fly)*t*p.curl*(.95+.16*rim)
    const flare=freeEnd*S(.10,.41,f)*(.48+.52*S(1,.44,f))
    const lead=phaseEnd+.72*side+11.6*(f-.74)
    const bend=roll*sin(q)+flare*(5.1+8.2*cos(lead))
    const turn=roll*(cos(q-.18)+.23*cos(2*q+.37))
    const clearance=6+air*10+p.air*.23+fly*6+2*child+3*s+(1+5*fly)*rim+5*S(.21,.48,f)*(1-rim)
    const rx=H.rx+H.sx+clearance+bend-(20+19*rand-8*freeEnd)*under
    const rz=H.rz+H.sz+.8*clearance+.92*bend-30*under
    const curl=(turn*(1+.41*rim)+flare*(15*sin(lead)+5*child))*S(.006,.318,source)
    const tx=H.cx+side*((rx+3*rim)*sin(arc)+curl*cos(arc)+6*fly*rim)
    const tz=-74-rz*cos(arc)+curl*sin(arc)-10*tuck*e*t+(8+7*r+4*s)*under
    const ty=mix(start[1],floor,f)+flare*(1+14*sin(lead-.92))+under*(11+9*p.tipTurn)*sin(q-1.36)+.42*rim*turn
    const blend=S(0,.24,f)
    path.push([mix(start[0],tx,blend),ty,mix(start[2],tz,blend)])
 }
 paint(path,first+a,n-a,u=>bob*(.93+.064*S(.16,.55,u))*S(0,.32,u))
}

// Keep the temple curl close to the face. Turn the last few
// centimetres of the exposed ends through the tangent to the head.
function setCurl(A,p,P,d,first,bob){
 const {n,id,r,s,child,theta,rand}=A
 if(A.fringe)return
 const side=theta<0?-1:1
 const group=hash(7.51*id+.91)
 const back=S(.65,1.62,abs(theta))
 for(let h=1;h<n;h++){
    const j=(first+h)*3,t=h/(n-1)
    const x=side*(P[j]*.01+d[j]),y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
    if(x<0)continue
    if(n===27||n===23||n===21||n===25){
       const air=S(.1,.47,t)*bob*S(77,13,y)*S(-83,-28,y)
       const cover=air*S(56,91,x)*S(-93,-38,z)
       const edge=78+9*group+3*s+2*child-11*S(-39,21,z)
       d[j]+=side*cover*(edge-x)*.64
       d[j+2]-=cover*(7+14*S(50,99,x)+5*s)
       d[j+1]+=cover*S(7,27,y)*(6+3*group)
    }else if(n===30){
       const tip=S(.7,1,t),edge=S(.49,.87,t),area=S(36,-35,y)
       const angle=3.7*r+1.5*s+8.5*t+.42*theta+.23*child+p.waveShift
       const arc=S(.54,1,t)*S(52,82,x)
       const curl=cos(angle-.24),up=sin(angle-.95)
       const m=area*bob*S(.21,.53,t)
       const reach=S(94,125,x)*S(-90,-43,y)
       d[j]+=side*m*(-(13-4*S(.735,.976,hash(2.6*id+.27)))*reach+tip*(3+11*curl+3*child+3*r)-4*arc)
       d[j+1]+=m*(arc*up*11+edge*4*child+4*s+back*tip*(2+4*curl)-2*arc)
       d[j+2]+=m*(tip*(9*sin(angle)+6*child)+edge*S(28,96,x)*(S(-126,-94,z)*3*curl)-15*S(-118,-57,z)*S(39,94,x)*back)
    }
 }
}

// Separate the visible shoulder layers from the lining. Give the outer
// waves their own depth, including the parts seen only from behind.
function settleLayer(A,p,P,d,first){
 const {n,theta,rand,id,r,s,child,front}=A
 if(n!==25&&n!==40)return
 const wave=S(.36,.82,p.curl)
 const long=wave*S(.12,.64,p.waveSpace),flip=S(.28,.81,p.hemTurn)
 const last=3*(first+n-1)
 const length=-P[last+1]*.01-d[last+1]
 const full=S(148,201,length)
 const U=hash(id*3.7+.8),V=hash(2.34*id+.7)
 const side=theta<0?-1:1
 for(let i=1;i<n;i++){
   const j=3*(first+i),t=i/(n-1)
   const x=side*(P[j]*.01+d[j]),down=-P[j+1]*.01-d[j+1],z=P[j+2]*.01+d[j+2]
   if(down<-48)continue
   const behind=S(-63,-135,z),arc=S(15,71,down)*S(183,121,down)*S(50,92,x)
   const height=S(-27,45,down),sideView=S(37,91,x)
   const u=down*(.053-.011*long)+side*.62+.36*r+.17*child+p.waveShift
   const shoulder=S(61,139,down)
   const wisps=S(.73,.99,U)
   if(n===25){
     const tangle=S(.13,.6,t)*height*sideView
     d[j]+=side*tangle*(-15-14*behind+wave*7*sin(u))
     d[j+2]+=tangle*(7*wave*cos(u)+6*r+3*child)
     continue
   }
   const tip=S(.65,.99,t)
   const short=(1-long)*(1-flip)
   if(!front){
     // Ramp the lining away from the cheek before it crosses the nape.
     const slip=arc*S(-210,-123,z)
     d[j]-=side*slip*(12+6*wave+14*U)
     const upper=sideView*S(.15,.54,t)*S(-7,57,down)*S(173,107,down)
     const wind=19*wave*cos(u+.7*theta+1.26*s)
     d[j+2]+=upper*(-123-60*shoulder+wind+12*r+5*child-z)*.51
     const plume=S(117,187,down)*full
     const waveTip=cos(u+1.3*side+1.62*r)
     const fill=S(.65,.14,V)
     const crest=sin(u+1.13*r+3.2*V+.17*child)
     d[j]+=side*plume*(short*wave*8*crest+long*(14*waveTip+7*crest+8*sideView*tip))
     d[j+2]+=plume*(-3-6*rand+5*r+3*child+long*(8*crest-9*fill)+wave*(5*waveTip-4*fill))
     const at=P[j+2]*.01+d[j+2]
     const slack=17+13*long+6*wave
     const rear=-166-54*S(86,195,down)-slack*(.73+.58*crest)*S(108,211,down)
     const gap=rear-at
     d[j+2]+=.4*plume*(gap+sqrt(gap*gap+18))
     const nape=S(46,88,down)*S(134,84,down)
     d[j]-=side*arc*nape*(6+8*U)*(1-long)
     d[j+2]+=full*sideView*S(27,105,down)*S(169,101,down)*(-166+11*r+6*child+7*sin(u)+18*wave*cos(u)-z)*.26
     d[j+1]+=plume*tip*(4*rand+6*r+4*child-12*short*wave)
   }else{
     const under=height*sideView*S(-121,-61,z)*S(173,117,down)
     d[j]+=side*under*(-6*long+4*r+3*child-7*wave*S(95,150,x))
     const fold=S(20,104,down)*S(211,154,down)
     d[j+2]-=fold*sideView*(7+3*flip+14*short*S(98,141,down))
     const low=S(74,135,down)*S(207,164,down)
     if(low>0){
        d[j]+=side*low*(4*sin(u)+7*wave*sin(1.37+u+2.71*U))
        d[j+2]+=low*full*(wave*19*sin(u+.71*side+2*U)-2-14*V)
     }
     const outline=S(149,206,down)*full
     const rim=cos(u+.7*child+1.6*s)
     d[j]+=side*outline*(wave*short*(11*sin(u)+6*rim+7*r)+long*tip*(16*sin(1.79+u+V*2.71)+10*rim+5*child))
     d[j+1]+=outline*tip*(wave*short*(7*rim-12+8*r)+long*(5*r+3*child+5*s))
     d[j+2]+=outline*(long*(6*rim+4*child-9*wisps)+short*wave*(9*rim+11*r))
   }
 }
}

// Project a wave around a local axis, then roll the final curl into
// the shoulder. Adjacent hairs keep their layer and twist together.
function shoulderCurls(A,p,P,d,first,paint){
 const {n,theta,id,s,r,child,rand,front}=A
 if(n!==40&&n!==25)return
 const shortWave=S(.42,.87,p.curl)*S(.58,.05,p.waveSpace)*(1-S(.23,.85,p.hemTurn))
 if(shortWave<.003)return
 const H=p.head,side=theta<0?-1:1,u=hash(id*3.41+.2),v=hash(id*6.91+.17)
 const point=h=>[0,1,2].map(k=>P[(first+h)*3+k]*.01+d[(first+h)*3+k])
 let h=3
 while(h<n*.52&&point(h)[1]>62)h++
 const start=point(h)
 if(start[1]<5||start[0]*side< -22)return
 const a=abs(theta),angle=mix(a,atan2(abs(start[0]),-74-start[2]),.35)
 const bank=round(angle*3.61+.14*r)
 const depth=hash(3.415*bank+.71*side+.8)
 const loose=clamp(.15+.71*rand+.11*s+.15*child)
 const inner=n===25
 const outer=front?1:S(.08,1.35,angle)
 const lift=clamp(.3+p.earReveal*.64+side*p.sideTuck*.32)
 const sweep=S(.61,1.61,angle)
 const phase=.69*side+2.48*depth+1.2*s+.3*child+.76*p.waveShift
 const fall=103*(p.hairLength-.2)-7*p.graduation
 const floor=clamp((inner?161:front?251:239)+fall+5*s+6*r+5*child+12*loose-11*outer-13*v,114,370)
 const strand=clamp(.08+.85*u+.06*s,.04,.96)
 const body=H.rx+H.sx-73+p.air-17
 const pin=S(30,-6,start[1])
 const path=[start]
 for(let m=1;m<=23;m++){
   const f=m/23
   const at=mix(start[1],-floor,f),down=-at
   const rim=S(50,175,down),neck=S(-28,68,down),shoulder=S(89,180,down)
   const tip=S(.76,1,f)
   const under=S(.79,1,f)
   const shake=(.023+.021*p.disorder)*r+.019*child
   const spin=(.047-.009*p.waveSpace)*down+phase+shake*down*.13+1.36*tip
   const curl=(9+11*loose+3*child)*p.curl
   const glide=sin(spin),bend=cos(spin)
   let x,z
   if(front){
     const travel=S(83,176,down)
     const cluster=(strand-.5)*(28+32*rim)+3*s+4*r+3*child
     const tuck=lift*S(-52,-1,down)*S(108,36,down)
     const liftOut=9*cos(down*.05+.31*side+1.1*p.waveShift-.7+1.6*strand)
     const turn=13*sin(down*.051+.9*r+.5*s)*.75
     x=100+body*.78+cluster+(.68+.85*rim)*curl*glide+liftOut-14*tip-3*tuck+turn-8*neck+7*sin(4.2*u)
     z=-48-35*tuck-21*neck+travel*(71+13*strand)+curl*bend+9*s+8*r+6*child+4*tip
   }else{
     const lane=clamp(angle*(.9-.22*lift)+.088*r+.018*child+.12*glide+.09*rim,0,1.6)
     const bank=lane-.59*shoulder*sweep
     const widen=body*.77+11*loose+4*s+2*child
     const rx=95+widen+8*rim+curl*glide
     const rz=106+H.rz+H.sz-102+.62*widen+11*shoulder+curl*bend
     x=rx*sin(lane)+curl*bend*cos(lane)+(13*glide+6)*outer*rim+4*r
     z=-74-rz*cos(bank)+curl*glide*sin(lane)+5*r+4*child
     z-=S(116,187,down)*(10*loose+4+9*v)
   }
   const ty=at+tip*(4*s+5*child+16*sin(spin+.31))+7*rim*bend
   const blend=S(.01,.22,f)*(1-.3*pin)
   x+=under*outer*(11*bend+6*r+11*p.tipTurn-4)
   z+=under*(14*glide+6*s)
   if(inner){x-=14*outer;z+=front?-14:6}
   path.push([mix(start[0],side*x+H.cx,blend),ty,mix(start[2],z,blend)])
 }
 const mixIn=inner?.72:front?.51+.23*v:.51+.37*u
 // Smoothly vary depth across each side of the part. This keeps
 // the tips splayed without combing every ringlet to the same phase.
 paint(path,first+h,n-h,t=>shortWave*S(.04,.33,t)*mixIn)
}

// Leave a clear path from the lateral eye to the brow. The fringe can
// still be drawn across the face deliberately with the local comb.
function freeTemple(A,p,P,d,first){
 const {n,theta,front,s,r,child,rand}=A
 const side=theta<0?-1:1
 const curl=S(.36,.83,p.curl),long=curl*S(.09,.67,p.waveSpace)
 const near=n===27||n===23||n===21
 for(let k=1;k<n;k++){
   const t=k/(n-1),j=3*(first+k)
   const x=side*(P[j]*.01+d[j]),y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   if(near&&!A.fringe){
     const w=S(.13,.45,t)*S(53,11,y)*S(-60,-15,y)*S(28,58,x)
     const arc=curl*(1-S(.08,.60,p.waveSpace))*S(48,74,x)
     const pass=-8-21*S(42,92,x)+4*r+3*child+6*p.templeFlow+22*arc
     const gap=z-pass
     d[j+2]-=.48*w*(gap+sqrt(16+gap*gap))
     d[j+1]+=w*S(-18,2,z)*(7+4*s-7*arc)
   }
   if(x<0)continue
   // Below the ear, inside layers turn down before the shirt. A few
   // very short pieces would otherwise leave the part horizontally.
   const smooth=1-S(.16,.73,p.hemTurn)
   const straight=(1-curl)*smooth
   const narrow=straight*S(73,120,-y)*S(161,132,-y)
   if(narrow>0){
     const width=93+.63*p.head.sx+5*r+3*child+2*s
     const protrudes=x-width
     d[j]-=side*.46*narrow*(protrudes+sqrt(protrudes*protrudes+26))
     d[j+1]-=narrow*S(.7,.95,t)*(7+6*rand)
   }
   if(n!==40)continue
   const height=-y,fall=S(81,173,height),tip=S(211,304,height)
   const swing=sin((height-162)*.047+side*.44+1.1*p.waveShift)
   const wave=cos((height-184)*.038-.44*r+p.waveShift*.91)
   const middle=curl*(1-S(.08,.60,p.waveSpace))
   const w=middle*S(-45,22,height)*smooth
   if(w>0){
     const u=(height-35)*.049+1.16*p.waveShift+.53*side+.79*r+.22*child
     const roll=(5+7*rand)*sin(u+.14*s)
     const lift=S(63,123,height)
     const tip=S(156,213,height)
     const bank=S(24,78,x)
     const appear=S(-109,-54,z)*S(37,-20,height)*S(-18,42,height)
     d[j]+=side*w*bank*(1+roll-12*lift-7*tip+2*child+5*r)
     d[j+2]+=w*(3+13*rand)*cos(u-.31*side)*(.3+.69*bank)
     d[j+2]-=w*bank*(17*appear+8*lift*(1-tip))
     d[j+1]+=w*tip*(4*r+8*cos(1.52*u+3*r+2*s))
   }
   if(long>0){
     const weight=fall*long
     const broad=141+9*wave+7*swing+4*r+3*child-3*side+7*p.lockSpread-9*tip+.52*p.head.sx
     const corner=146+10*swing+5*r+3*child-19*tip
     const outer=x-(front?broad:corner)
     d[j]-=side*.435*weight*(outer+sqrt(outer*outer+81))
     const aft=-191-46*fall-11*wave-5*r-4*s-4*child+4*swing
     const fore=38+45*fall+14*wave+8*r+6*s+4*child
     const clip=front?z-fore:aft-z
     d[j+2]+=(front?-.4:.4)*weight*(clip+sqrt(clip*clip+36))
     d[j+1]-=weight*tip*(3*r+6*child+9*cos(t*21+1.7*side+1.5*s)+3*s)
   }
   if(!front&&height>27){
     const a=S(51,127,height)*S(216,167,height)*S(16,63,x)*(1-.54*curl)
     const h=S(70,146,height)
     const curve=-135-61*h+12*s+8*r+7*child+9*curl*swing
     const shift=min(0,curve-z)
     d[j+2]+=a*shift*(.39+.25*curl)
     d[j]-=side*a*(6+6*rand)
   }
 }
}

// Above the longer curls the broad side of a part lifts, reverses
// direction, then dips over the temple. Keep the shorter return layer
// underneath and taper the outer bank towards the ear.
function sweptWave(A,p,P,d,first,paint,skin,pins,edge){
 const {n,id,r,s,theta,root,child}=A
 if(n!==27&&n!==23||A.fringe||A.wisp||hash(id*3.661+.3)<=.23)return
 const side=theta<0?-1:1,H=p.head
 const wispy=S(.38,-.15,p.waveSpace)*S(.37,.86,p.curl)
 const broad=max(S(.08,.53,-side*p.parting)*S(.2,.63,p.waveSpace),wispy*(.72+.18*side))*S(.36,.82,p.curl)*(1-S(.24,.8,p.hemTurn))
 if(!broad||hash(id*3.001+3.14)>(.41+.18*wispy)*broad)return
 const row=hash(id*3.147+.29),layer=hash(id*7.046+.15)
 const x0=p.part+side*(4*row+1.2*r+1.1*child)
 placeForelock(skin,pins,first,root,x0,5+12*layer+4*s+2*child+7*edge)
 for(let m=0;m<3;m++)d[3*first+m]=root[m]-P[3*first+m]*.01
 const u=(a)=>side*(a*H.rx/73+3*r+1.5*s+1.7*child)+H.cx
 const z0=H.front+7+3*layer+3*row+2*r+2*child-4*wispy
 const lift=H.sy+5*s+9*row+2*r+2.5*child+8*p.templeLift+5*p.rootAir
 const wisp=wispy*(.3+.7*layer)
 const low=11+3*s+3*child+16*row-5*p.fringeLen-wispy*(15+4*row+6*s)+10*(layer-.5)+11*wispy*row
 const path=[root,
   [root[0]+side*(2+2*row),root[1]+7,root[2]+9],
   [p.part+side*(8+5*row),81+.62*lift,z0-5],
   [u(7),87+.8*lift-wisp*7,z0+8+4*wisp],
   [u(22+5*layer),80+lift-wisp*11,z0+15+6*wisp],
   [u(32+7*layer-5*wisp),60+.86*lift-11*wisp,z0+15+7*wisp],
   [u(40+12*layer-5*wisp),34+.4*lift-7*wisp,z0+10-4*wispy+4*wisp],
   [u(48+14*layer),15+low,z0+2-8*wispy],
   [u(59+13*layer+5*s*wispy),3+low,z0-9-6*wispy],
   [u(74+12*layer+3*wispy),low-6,z0-26-8*wispy],
   [u(91+10*layer+3*wispy),low-8+4*wisp,z0-42-6*wispy],
   [u(98+11*layer+3*wispy),low-3+6*wisp,-55+8*row],
   [u(96+12*layer),low+3,-66+9*s],
   [u(92+9*layer),low,-93+7*child],
   [u(88+13*row),low-17,-110+10*r],
   [u(78+9*row),low-51,-113+8*child]]
 paint(path,first,n,()=>1)
}
