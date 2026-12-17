import {smooth as S,clamp}from '../rig.js'

// Blow-drying is a rest-shape edit. Each family gets a root lift, a broad
// barrel arc, a freely falling section and a separate, tapered end. The
// root and the tie (when present) are constraints in material coordinates.
export const bodyKeys=['blowout','barrel','faceVeil','tailBloom','curtain','hemTurn']
const {min,max,cos,sin,abs,sqrt,atan2,round}=Math
export function blowout(data,c,d){
 const {head,style,points:P,zones,clusters,joins,lift}=data,kind=head.kind||0
 if(kind<2)return
 const body=c.blowout||0,curl=c.barrel||0,veil=c.faceVeil||0,bloom=c.tailBloom||0
 if(!(body||curl||veil||bloom))return
 const bob=kind===2,tied=kind>=4,high=kind===4
 const pitch=1-.29*(c.waveSpace||0),split=c.parting||0
 let offset=head.cap
 for(let k=0;k<style.length;k+=7){
  const id=k/7,n=style[k],zone=zones[id],a=offset
  offset+=n
  if(n<20)continue
  const tiedLock=zone===3
  const join=tiedLock?round(joins[id]*(n-1)/65535):n-1
  const face=zone===1&&(n===23||n===27||n===21)
  const center=round(join*(tiedLock?.42:bob?.52:.416))
  const px=P[3*(a+center)]*.01,pz=P[3*(a+center)+2]*.01
  const side=px<0?-1:1
  const theta=atan2(px,pz+74)
  const phi=clusters[id]*4.7323,seed=style[k+6],fine=S(2,15,style[k+2])
  // Neighbours share the direction and most of the phase, with persistent
  // variation between layers. This survives comb strokes and head resizing.
  const section=theta*6.1+.31*cos(theta*11.8+.42)
  const cl=.57*sin(phi)+.43*cos(.372*phi)
  const r=.66*sin(1.45*phi)+.34*cos(.51*phi)
  const lane=.5+.5*sin(theta*10.4+.46*cl+.91)
  const level=clamp(.46+.21*fine+.24*cl+.14*(seed-.5)+.12*r)
  const liftScale=.19+.82*level+.21*lane
  const phase=.49*cl+.29*r+section+1.31*level
  const end=.52*cos(2.39*phi)+.48*sin(7.37*theta+.46*r)
  const sx=P[3*a]*.01,sz=P[3*a+2]*.01
  const part=10+17*split
  const idFace=n===23?.98:n===27?.83:.62
  let distance=0
  for(let m=1;m<n;m++){
   const p=3*(a+m),t=m/(n-1)
   const ax=P[p]-P[p-3],ay=P[p+1]-P[p-2],az=P[p+2]-P[p-1]
   distance+=sqrt(ax*ax+ay*ay+az*az)*.01
   const x=P[p]*.01+d[p],y=P[p+1]*.01+d[p+1],z=P[p+2]*.01+d[p+2]
   let dx=0,dy=0,dz=0
   if(tiedLock&&m>=join){
    if(m===join)continue
    const u=(m-join)/(n-1-join)
    const ease=S(.005,.32,u),lift=S(0,.169,u)*S(.58,.20,u)
    const turn=5.73*u*pitch+phase
    // One bend immediately outside the elastic, then a loose, layered fan.
    const fan=bloom*ease*(.29+.90*level)
    const xt=x-(high?15:-6)
    dx+=fan*(.36*xt+9.4*sin(turn)+7.2*r+6.9*u*end)
    dz+=fan*(11.3*cos(turn*.82+1.4)+11.8*end-6.6+4.6*r)
    dy+=bloom*(lift*((high?7.3:11.1)+6.*cl)+ease*u*(19.*end+8.9*cl+4.4*r))
    dx+=curl*ease*(6.13*cos(pitch*(8.84*u+1.1)+section)+6*r)
    dz+=curl*ease*(6.79*sin(pitch*9.12*u+section)+4.1*end)
   }else{
    const root=S(.7,23+9*level,distance)
    const lock=tiedLock?S(join-1,join-9,m):1
    const weight=root*lock
    const gain=weight*body
    const top=S(34,112,y)
    const tip=S(bob?-109:-189,13,y)
    const front=S(-89,9,z)*S(-41,53,y)
    const rear=S(-87,-175,z)
    const zoneSide=S(21,87,abs(x))
    const thick=S(2.2,24,lift[a+m-head.cap]*.01)
    const coat=.43+.57*thick
    const vol=gain*liftScale*coat
    // Lift the outer canopy earlier than the lining. Leave a graduated
    // channel down the part, and a longer arch between crown and occiput.
    const channel=S(2,35,abs(x-part+8+sin(z*.033)*6))
    const crest=(tied?18.4:22.8)+2.9*sin(phase+.035*z)+3.6*rear
    const hairTop=top*crest*(tied?1:1.23-.43*channel)
    dy+=vol*hairTop
    dy+=vol*zoneSide*(2.2+4.9*cos(phase-.94))*tip*(1-top)
    dx+=vol*clamp(x/69,-1,1)*tip*((tied?13.6:14.8)-4.6*top+3.25*sin(phase+.7))
    dz+=vol*tip*(front*(tied?5.8:4.2)-rear*(tied?10.9:12.9))
    if(tiedLock){
     const draw=S(0,.34,m/join)*S(1,.69,m/join)
     const behind=draw*body*zoneSide
     dy-=behind*(5.4+5.7*lane)*S(103,18,y)
     dz+=behind*(5.9*cos(phase)+3.4*end)
     dx+=gain*top*(4.2*sin(.069*sz+.056*sx+.34*cl)+4.23*cos(.082*sz))
    }else{
     const fall=S(94,12,y)
     const upper=S(-12,75,y)
     const around=S(76,18,y)*S(bob?-120:-241,-36,y)
     const play=weight*(.23+.85*level)
     const run=(bob?.052:.033)*pitch*(94-y)
     const arc=run+phase+.69*sin(.53*run+phase*.27)
     const move=play*(curl*(bob?8.1:7.4)+body*3.4)
     const wing=move*(.71*fall+.29)*(.82*sin(arc)+.31*sin(arc*1.84+.4))
     const twist=move*(.63*fall+.37)*(.76*cos(arc)+.26*sin(arc*1.52+1.2))
     dx+=wing*side*(.31+.69*zoneSide)+twist*rear*.64
     dz+=twist*(.44+.56*zoneSide)-wing*rear*.58
     dy+=move*(.29*cos(arc+.25)*upper+.49*fall*end)
     // The cheeks, nape and shoulder ends do not share one cylindrical shell.
     const bodyArc=play*around*body*.43
     dx+=bodyArc*zoneSide*side*(7.2+6.4*sin(section*1.47-.44)+3.*cl)
     dz+=bodyArc*(rear*(-9.+7.*cos(phase))+5.6*r)
     const ends=S(.55,.99,t)
     dy+=play*ends*body*((bob?16.2:26.)*end+7.*r)
     if(!bob&&!face){
      // Fan the lower curtain in and out behind the shoulder. Avoid two
      // uniformly vertical ropes on the chest in frontal views.
      const free=S(-39,-174,y)*weight*body
      dx+=side*free*(zone===1?15.1*cos(theta*7.+1.2)+8.1*cl+9.:13.3*sin(section*.87)+4.5*cl)
      dz+=free*(7.*end-4.6)
     }
    }
    if(face){
     const arc=S(.034,.32,t)*S(.91,.46,t)
     const wing=clamp(.45+.26*cl+.18*r+.21*fine)
     const amount=weight*idFace*veil
     const f=amount*(.29+.85*wing)
     const wisp=S(.3,.8,wing)
     dx-=side*f*(arc*(11.+7.*wisp)+S(.46,.92,t)*(10.+2.6*r))
     dy-=f*arc*(14.6+16.5*wing)
     dz+=f*(arc*(8.+6.*wing)+S(.34,.91,t)*(9.2+5.*r))
     dy+=amount*S(.45,.96,t)*(14.5*end+5.1-9.3*wisp)
     dx+=f*side*sin(6.*t+1.2*r)*3.8
    }
   }
   d[p]+=dx;d[p+1]+=dy;d[p+2]+=dz
  }
 }
}

// Signed volume about the chosen cut. Move each shaft along the local
// ellipse normal, with zero weight at the root and at the elastic. Long
// ends spread more than their lining. Contact is solved after this pass.
export function inflation(data,d,bulk){
 if(!bulk)return
 const {head,style,zones,points:P,joins,clusters}=data
 let base=head.cap
 for(let k=0;k<style.length;k+=7){
   const a=base,n=style[k],g=k/7
   base+=n
   if(n<20)continue
   const tied=zones[g]===3
   const join=tied?round(joins[g]*(n-1)/65535):n-1
   const h=4.37*clusters[g]
   const rand=.57*sin(h)+.43*cos(2.16*h)
   const w=bulk*(.86+.16*rand+.13*style[k+6])*(n===23?.58:n===27?.79:1.)
   let dist=0
   for(let m=1;m<n;m++){
     const j=3*(a+m),x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
     if(tied&&m>=join){
       if(m===join)continue
       const t=(m-join)/(n-join-1),sep=S(.0,.4,t)*w
       d[j]+=sep*(.22*x+6.95*rand)
       d[j+1]+=sep*(1.-t)*7.4
       d[j+2]+=sep*(6.9*cos(h)-6.31)
       continue
     }
     const dx=P[j]-P[j-3],dy=P[j+1]-P[j-2],dz=P[j+2]-P[j-1]
     dist+=.01*sqrt(dx*dx+dy*dy+dz*dz)
     const gain=w*S(0,36,dist)*(tied?S(join-1,join-8,m):1)
     const top=S(8,104,y),side=S(12,88,abs(x)),back=S(-58,-173,z)
     const fall=S(-182,-19,y)
     const coat=.31+.69*S(1,21,data.lift[a+m-head.cap]*.01)
     const f=gain*coat
     d[j]+=f*clamp(x/63,-1,1)*(7.4+fall*10.7-5.6*top)
     d[j+1]+=f*(top*(18.2-2.5*side)+2.74*rand)
     d[j+2]+=f*(S(-69,8,z)*(3.8+fall*6.2)-back*(6.9+9.55*fall))
   }
 }
}
