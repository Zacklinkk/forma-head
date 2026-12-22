// Face-framing pieces and the shorter layer above the collar. Work in
// the moving head frame, before length resampling, combing and contacts.
import {placeForelock} from './hairline.js'
import {clamp,mix,smooth as S} from '../rig.js'
const {sin,cos,abs,min,max,PI}=Math
const pick=t=>{const v=sin(t*.817+.384)*41719.781;return v-Math.floor(v)}

// On the long side of a part, the outside curtain crosses the brow
// and turns near the cheek. On the small side, it can pass behind the
// helix. Only a subset of the forehead fibres belong to these sections.
export function silk(A,p,P,d,first,kind,paint,skin,pins,edge){
 const {n,id,theta,root,r,s,rand,child}=A
 if(A.fringe||A.wisp||!(n===27||n===23))return
 const H=p.head,side=theta<0?-1:1
 const bob=kind===2,curl=S(.30,.84,p.curl),flip=S(.27,.86,p.hemTurn)
 const loose=bob?1-S(.18,.48,-p.hairLength)*curl:1
 const broad=S(-.24,.58,-side*p.parting)
 const veil=clamp(.32+.55*p.faceVeil-.32*side*p.sideTuck)
 const bank=pick(id*14.27+.91)
 const count=(.11+.17*veil+.28*broad+.07*flip)*loose*(bob?.68:1)
 if(bank>count)return
 const strand=pick(id*9.903+14.2),row=pick(id*19.51+.57)
 const part=.96*p.part+4*p.partCurve+side*(1+7*row+1.7*r+1.4*child)
 placeForelock(skin,pins,first,root,part,3+10*strand+3*s+7*edge)
 for(let m=0;m<3;m++)d[3*first+m]=root[m]-P[3*first+m]*.01
 const [x,y,z]=root
 const sweep=clamp(.13+.54*broad+.31*veil-.12*r)
 const shape=clamp(.21+.62*curl+.14*rand-.12*flip)
 const hair=p.hairLength
 const lift=3*s+4*r+4*child+8*strand+4*p.templeLift
 const height=(H.ry-97)*.64+H.sy
 const hook=lift+height+11*broad*shape-4*row
 const size=H.rx/73
 const u=(a,b=0)=>H.cx+side*((a+3*child+4*r+2*s)*size+b)
 const depth=H.front+6*row+5*strand+3.8*child+3*s
 const low=40-10*p.fringeLen-12*sweep+8*s+4*child+6*strand-6*flip+7*(1-broad)
 const rim=52+8*row-12*sweep
 const tip=13+11*r+8*child+7*rand
 const off=depth+7+5*curl+4*sweep
 const flow=[root,[x+side*(1.8+2*row),y+3+3*strand,z+5+3*row],
   [x+side*(3+5*strand),77+.67*hook,depth+3+5*curl],
   [.82*x+u(17+9*row),73+hook+3*shape,off-3],
   [.53*x+u(29+8*row),59+.66*hook+6*shape-6*p.fringeLen,off+2+3*s],
   [.36*x+u(rim-8),low+10+.31*hook,off+3],
   [.1*x+u(rim+4),low-1+.23*hook,off],
   [u(61+5*row),low-13,depth+4+5*s],
   [u(72+9*row),low-24,depth-13+5*s]]
 const high=S(.02,.74,p.waveSpace)*curl
 const folded=clamp(.5+.55*p.earReveal+.44*side*p.sideTuck-.43*sweep)
 const free=pick(id*2.23+.19)
 const turn=bob||free<clamp(folded+.45*(1-broad)-.35*broad+.08*p.earReveal+.08*curl)
 // Spread the depth of the bank as it leaves the temple. The outer
 // fibres continue around the cheek while a backing curls behind it.
 const tuck=S(0,.83,row+.14*s+.24*(1-strand))
 const z0=bob?11+45*tuck:30*tuck+11*curl+10
 flow[5][2]-=z0*.08
 flow[6][2]-=z0*.18
 flow[7][2]-=z0*.44
 flow[8][2]-=z0*.79
 flow[6][1]-=6*curl*broad
 flow[7][1]-=12*curl*broad
 flow[8][1]-=13*curl*broad
 flow[7][0]+=side*8*curl*sweep
 flow[8][0]+=side*11*curl*sweep
 if(turn){
   flow[6][2]-=5
   flow[7][2]-=9
   flow[8][2]-=11
   flow.push([u(78+12*strand),low-21,-53+6*child+5*r],
    [u(84+9*strand),low-16,-64+7*r],[u(83+13*strand),low-21,-91+5*s],
    [u(80+10*strand),low-44,-113+6*child],
    [u(75+8*strand),-61-tip,-117+10*s],
    [u(71+12*row),-79-tip-10*hair,-114+13*s])
 }else{
   const wave=(.29+.71*curl)*(1-.76*flip),start=low-24-13*curl*broad
   const drop=112+18*hair+tip+7*row+2*flip-12*tuck
   const phi=(row-.5)*2.4+s*.42+p.waveShift*.67
   for(let j=1;j<=12;j++){
     const a=j/12,arc=a*(6.27-1.67*high)+phi
     const highPoint=sin(PI*a)
     const level=mix(start,-drop,a)
     const ex=(13+8*high)*wave*sin(arc+1.19)
     const xBase=77+12*row+18*wave+6*strand-11*highPoint
     const end=S(.53,1,a)
     const pos=xBase+ex+end*(17*flip-16*(1-flip)+5*r)+4*p.frameAngle+curl*7*cos(a*6.41)
     const zEnd=-34-.96*z0+10*s+7*child-13*highPoint+wave*21*sin(arc)
     flow.push([u(pos),level+4*wave*sin(arc)+6*flip*end,mix(depth-13-.79*z0,zEnd,S(0,.34,a))])
   }
 }
 paint(flow,first,n,()=>1)
}

// A layer of fine, swept strands under each side of the part. Source
// curves with roots at the temple are reassigned on actual skin triangles.
// Use a common departure direction and spread the ends, so the part opens
// at the root rather than exposing the disconnected edge of the undercoat.
export function innerPart(A,p,P,d,first,paint,skin,pins,edge){
 const {id,theta,root,rand,r,s,child,n}=A
 if(!A.bridge||n!==27||pick(id*6.19+.435)>.61)return
 const H=p.head,side=theta<0?-1:1
 const deep=pick(id*10.91+.93)
 const v=pick(id*3.17+.5)
 const offset=.83*p.part+2.6*p.partCurve
 const start=offset+side*(.48+5.8*deep+1.31*child)+2.2*r
 const gap=-6.2+deep*10+1.8*r+1.3*child+9*edge
 placeForelock(skin,pins,first,root,start,gap)
 for(let a=0;a<3;a++)d[3*first+a]=root[a]-.01*P[3*first+a]
 const [x,y,z]=root
 const high=S(.01,.63,-side*p.parting)
 const rise=-3+10*deep+3*r+2.3*child+4.6*v+H.sy+1.5*high
 const shelf=H.front+6*deep+3*s+1.7*child+3*r
 const u=(a,w=0)=>side*a*H.rx/73+w*offset
 const face=2*p.frameAngle+4*p.earReveal+4*s+2.3*child
 const path=[root,[x+side*(1.7+2*v),y-.6+3*deep,z+4.7+2*v],
  [u(6+2*v,.96),63+rise,shelf+8],[u(16+4*v,.91),59+rise,shelf+11+6*v],
  [u(28+3*s,.62),53+rise+face,shelf+12.4+5*v],
  [u(44+3*s,.4),44+.79*rise+face,shelf+8+4*v],
  [u(59+3*r,.21),32+face+6*deep,shelf-6+6*v],
  [u(70+3*s),23+face+7*deep,shelf-23+4*v],
  [u(78+4*rand),19+face+9*deep,shelf-49+4*v],
  [u(82+5*rand),10+face+17*deep,-75+6*v+3*r],
  [u(79+8*rand),-3+face+15*deep,-100+6*v+3*r],
  [u(71+4*rand),-32+face+10*deep,-122+11*v+6*r],
  [u(64+4*rand),-49+face,-135+12*r]]
 paint(path,first,n,()=>1)
}

// Below the ear a set of short sections fills the otherwise empty wedge
// between chest and back. Their tips bend above, and then along, the seam.
// Longer pieces on the outer layer curl in two axes, with correlated
// phase per family so that a crest is still legible in a three-quarter view.
export function mantle(A,p,P,d,first,paint){
 const {n,id,theta,front,rand,child,r,s}=A
 if(n!==40&&n!==25)return
 const side=theta<0?-1:1
 const curl=S(.28,.81,p.curl)
 const roll=S(.17,.72,p.waveSpace)*curl
 const flip=S(.23,.90,p.hemTurn)
 const U=pick(3.257*id+.013),V=pick(4.91*id+.17)
 const group=pick(7.3*id+.35)
 const t=clamp((abs(theta)-.95)/.96)
 const edge=front?1:S(.85,1.57,abs(theta))*S(2.81,1.96,abs(theta))
 const cap=(n===25?.89:(front?.245:.29)+.10*p.layers)*(1-.72*flip)
 const fill=clamp((cap-U)*12+.51)*edge
 const last=3*(first+n-1)
 const length=max(121,-(P[last+1]*.01+d[last+1]))
 const phase=.78*side+.74*p.waveShift+1.77*V+.57*r+.13*child
 const cut=(front?171:161)-9*(1-curl)+7*s+4.5*child+4*r+8*V+4*p.graduation
 const fall=clamp(.7+.35*(1-U)-.25*t)
 for(let k=1;k<n;k++){
    const j=3*(first+k)
    let x=side*(P[j]*.01+d[j]),y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
    const start=S(38,-30,y)*S(.025,.28,k/(n-1))
    if(start===0)continue
    const bend=(-y-36)*(.055-.014*roll)+phase
    const outer=.46*S(.89,.09,V)
    const layers=S(0,-70,y)
    const flow=start*fall*(.23+.77*curl)*(1-.77*flip)
    if(front){
      const opposite=sin(bend+2.51)
      const wave=13*opposite+5*sin(.6*bend)+8*(V-.5)
      const sweep=-side*p.parting*5+3*p.frameAngle+(1-V)*8-6
      const width=U<.55?1:.69
      x+=flow*(width*wave+2+roll+2*p.tipTurn+sweep-9*roll*S(34,-91,y)+roll*(13+22*U)*S(-192,-285,y))
      z+=flow*((21+6*roll)*outer*cos(bend)+(11+12*roll)*outer+6*child)*(.52+.48*layers)
      y-=flow*S(-153,-241,y)*((1-roll)*6+13*group+12*roll-6)
    }else{
      const wave=cos(bend+1.76)
      const flank=edge*(.34+.66*S(42,87,x))
      x+=flow*flank*((13+5*roll)*wave+3*child+5*s+1+roll)
      z+=flow*((8+4*roll)*sin(bend)+3-5*V+6*roll)*layers
    }
    if(fill>0&&y< -19){
      const a=clamp((-y-21)/(length-21))
      const fade=fill*S(.02,.49,a)
      const swing=sin(PI*a)
      const mag=sin(2*PI*a+phase)
      const rim=80+18*rand+6*r+5*child+8*s+5*p.blowout
      const extent=clamp((cut-21)/(length-21),.28,1.07)
      const stagger=4*cos(PI*a+phase)
      const Y=-21-(length-21)*a*extent+stagger+6*S(.74,1,a)
      const X=rim+mag*(6+12*curl)+7*swing+5*roll+11*S(.74,1,a)*V
      const Z=front?(-87-28*V-8*s+10*mag+(10+11*curl)*swing)
        :(-108-10*V-7*r+9*mag-11*swing-3*S(.42,.97,a))
      x=mix(x,X,fade);z=mix(z,Z,fade);y=mix(y,Y,fade)
    }
    // Round the long perimeter, keep some full-length pieces near
    // the sides and rotate the exposed edge of the wave off its axis.
    const tip=S(.54,.99,k/(n-1)),straight=(1-flip)*(1-curl)
    const fallaway=S(-52,-137,y)*(1-fill)*(1-flip)
    // Lift the outside locks off the shirt before they meet it. Turn
    // in depth as well as across the image so that an S remains visible
    // in profile. Keep a straighter underlayer for short broken waves.
    const u=(-y-123)*(.061-.014*roll)+.72*side+.68*p.waveShift+2.8*group+.13*child
    const spiral=fallaway*(.22+.78*curl)*(.31+.69*rand)
    if(front){
      const arc=.57+.43*S(-124,-198,y)
      z+=spiral*arc*(9+22*sin(u)+7*V)
      x+=spiral*(9+12*roll)*cos(u)
    }else{
      const gain=S(-65,-138,y)
      z-=spiral*(5+6*roll+17*sin(u+.8))*gain
      x+=spiral*edge*(10+7*roll)*cos(u+.8)
    }
    if(front){
      x+=tip*straight*(11*V+6*r-6+3*child+S(-184,-253,y))
      y+=tip*straight*(21*S(90,44,x)-9+7*rand-7*r-3*child)
      const bend=S(5,-71,y)*S(-194,-100,y)
      x+=bend*curl*(11*cos((-y+31)*(.046-.01*roll)+phase*.42)+2*roll)
      z+=bend*curl*(15*sin((-y+31)*(.046-.01*roll)+phase*.42)-9)
    }else{
      const drop=S(-92,-222,y)
      y+=drop*straight*(10-13*S(0,66,x))
      z+=drop*curl*(13+11*roll)
    }
    // The outer locks need their own depth, including below the
    // clavicle. A single layer collapsed onto the shirt loses its wave
    // in profile. Phase follows arclength down the fold, with adjacent
    // locks grouped into broad, slightly staggered turns.
    const loose=(1-fill)*(1-flip)
    const down=-y
    if(loose>0&&down>45){
      const lower=S(55,145,down)
      const f=clamp(.18+.56*rand+.19*V+.07*group)
      const seed=.63*side+2.17*group+.42*s+.24*child+.87*p.waveShift
      const crest=(down-135)*(.051-.010*roll)+seed
      const out=cos(crest),rise=sin(crest)
      if(front){
        const heavy=loose*roll
        const lowerLock=heavy*S(96,226,down)
        // Continue the curl below the frame, rounding the lower hem.
        y-=S(116,301,down)*heavy*(46+24*group+6*child+7*s)
        const right=S(100,161,x)
        x+=lowerLock*(13+8*(1-f)+6*child+18*rise-21*right)
        const w=lower*loose
        const base=-69+68*S(121,201,down)+37*S(188,304,down)
        const room=5*f+roll*(12*f+32*f*cos(crest+.7)+8*rise)+5*s+3*child
        z=mix(z,base+room,w*(.21+.4*roll))
        z-=S(-39,-96,y)*S(-181,-123,y)*loose*(15+12*roll)
        const hem=loose*S(143,211,down)
        z+=hem*(9+15*roll)*curl*cos(.052*(down-191)+.47*side)
        x-=loose*(1-roll)*7*S(104,173,down)*S(54,100,x)
        y-=34*loose*(1-curl)*S(115,210,down)
      }else{
        const mantle=loose*S(61,167,down)
        const core=S(25,108,x)
        const body=-163-49*S(96,199,down)-5*S(195,299,down)
        const bend=f*(10+10*roll+(10+22*roll)*out)+3*child+5*r
        z=mix(z,body-bend,mantle*(.40+.53*roll))
        z+=loose*(7+17*roll)*S(105,222,down)
        z-=mantle*roll*7*cos(.052*(down-200)+.67*side)
        x-=mantle*roll*(.31+.69*core)*(11+19*S(100,148,x)-8*rise)
        y+=S(127,308,down)*loose*roll*(21*core+14+7*group)
      }
    }
    const layer=loose*curl*S(70,165,down)
    if(layer){
      // Preserve the turn of the outer curls at the shoulder.
      const u=.052*(down-159)+side*.52+1.8*(group-.5)+.45*s+.32*child+p.waveShift
      if(front){
        const contour=S(76,127,x)
        z+=layer*(roll*(4-24*cos(u))+5*(1-roll)*sin(u))
        x+=layer*roll*(1+9*sin(u))*(1-.67*contour)
        y-=layer*(1-roll)*(6+13*rand+4*child)
      }else{
        z-=layer*(4+6*roll)*(1+cos(u+1.3))
        x-=layer*(1-roll)*9*S(75,124,x)
      }
    }
    // Front locks form a veil of curved sections. Lay out the strands
    // across the whole section, then turn that section around its vertical
    // axis as it passes the shoulder. Centre and rim stay independent.
    if(loose>0){
      const h=-y
      const bank=loose*S(49,147,h)
      const f=pick(3.481*id+.724)
      const lift=side*.47+1.15*group+.23*r+.16*child+p.waveShift
      const a=(h-124)*(.065-.019*roll)+lift
      if(front){
        const cross=2*f-1+.09*r+.105*child
        const drop=S(146,202,h)
        const bend=S(59,104,h)*S(184,126,h)
        const freeTip=S(230,291,h)
        const wide=36+roll*(27+6*freeTip)+6*p.lockSpread
        const center=74+roll*(12+12*freeTip)+4*drop+4*side*p.sideTuck
        const turn=(4+12*curl+6*roll)*sin(a+.3+1.36*(f-.5)+.37*s)
        const ret=S(175,218,h)*(1-roll)*(12*curl+5)
        const twist=.34*cos(a+.35*child+.8*f)*curl
        const arc=S(140,200,h)
        const soft=(1-curl)*(10*arc-20*S(217,272,h))
        const width=center+wide*cross*cos(twist)+turn-ret+soft
        x=mix(x,width,bank*(.76+.12*drop))
        // Curve the hem over a rounded brush. The backing stays a
        // little longer while the outer veil comes back to the collar.
        const rim=S(156,237,h)*(1-curl)
        y+=rim*(clamp((h-255)*.013,-.25,.25)*43+5*cross-1)
        x-=rim*S(218,282,h)*cross*8
        z+=bank*cross*wide*sin(twist)+loose*bend*(21+18*roll+13*V)*(1-.42*curl*(1-roll))
        z+=bank*curl*((9+9*roll)*cos(a-.62)+(10*roll-8)*drop)
        y+=bank*(1-roll)*(3*child+2*r+curl*drop*(12+8*group))
      }else{
        x+=bank*edge*(8*curl*sin(a)+5*(1-curl)+6*roll)
        y-=bank*(1-curl)*(8+6*group)
        z+=bank*(1-roll)*(1+3*curl)
      }
    }
    d[j]=x*side-.01*P[j];d[j+1]=y-.01*P[j+1];d[j+2]=z-.01*P[j+2]
 }
 // Short tresses can terminate on the ridge of the shoulder instead
 // of taking either of the full-length routes. Bend the ends laterally
 // over the clavicle. Rows at either side have different tangent axes.
 const seam=S(.27,.73,fill)*(1-flip)*(.89+.11*curl)
 if(seam<=0)return
 let u=1
 while(u<n-6&&.01*P[3*(first+u)+1]+d[3*(first+u)+1]>-31)u++
 const at=(h)=>[0,1,2].map(k=>P[3*(first+h)+k]*.01+d[3*(first+h)+k])
 const point=at(u)
 if(side*point[0]<24)return
 const a=pick(id*7.3+.145)
 const fold=(front?1:-1)
 const sweep=19+24*V+11*rand
 const z0=-109+14*child+8*s+6*r+29*(a-.51)-12*roll
 const x0=85+10*s+9*r+5*child+3*rand+6*roll
 const amp=2+9*curl+6*roll
 const h=5*r+4*s+3*child+9*(group-.5)-7*roll-2
 const lane=(g)=>side*(x0+amp*sin(g+.5*phase)+3*curl)
 const path=[
   point,[mix(point[0],lane(.1),.43),point[1]-14,mix(point[2],z0+fold*sweep,.47)],
   [lane(.62),-69+h,z0+fold*(sweep*.53+3*s)],
   [lane(1.45),-89+h,z0+fold*(sweep*.27+2*r)],
   [lane(2.32),-107+h,z0-fold*9],
   [lane(3.34),-126+h,z0-fold*(19+7*curl)],
   [lane(4.2)+side*(6+10*V),-137+h,z0-fold*14],
   [lane(5)+side*(13+17*rand),-141+h,z0+fold*sweep*.35],
   [lane(5.6)+side*(4+11*rand),-137+h,z0+fold*(sweep+17)]
 ]
 paint(path,first+u,n-u,t=>seam*S(0,.21,t))
}
