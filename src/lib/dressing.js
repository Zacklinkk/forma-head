import {smooth as S,clamp}from '../rig.js'
import {materialWidth}from './fringe-chart.js'
const {sin,cos,sqrt,abs,atan2,round,min,max}=Math
// Split hanging locks into sections in the original scalp chart. Control
// points at equal material distances move toward one winding path per group.
// Preserve an independent lining and a changing number of free ends.
export function barrelSections(data,c,d){
 const {head,style,points:P,zones}=data
 const strength=c.barrel||0,body=c.blowout||0
 if(head.kind!==2&&head.kind!==3||!(body||strength))return
 const bob=head.kind===2,turn=!!(c.tipTurn>0)
 const family=[],groups=new Map(),section=bob?6.63:7.78,weight=clamp((.87*abs(body)+.66*abs(strength)))
 let offset=head.cap
 for(let k=0;k<style.length;k+=7){
   const a=offset,n=style[k]
   offset+=n
   if(n!==(bob?30:40))continue
   const j=3*(a+(bob?13:15))
   const x=P[j]*.01,z=P[j+2]*.01+74
   const theta=atan2(x,z),level=data.lift[j/3-head.cap]*.01
   const band=level>18.+2.7*sin(theta*5.24)?.5:-.5
   const r=data.clusters[k/7]*7.752
   const lane=round(theta*section+.45*sin(theta*5.24)+.22*cos(.72*r)+.54*band)
   const side=x<0?-1:1,front=zones[k/7]===1
   const key=lane*8+band*2+(front?3:0)
   if(!groups.has(key))groups.set(key,{phi:lane*2.457+band*.93,front,band,side,q:new Float32Array(3*n),n,count:0})
   const g=groups.get(key)
   g.count++
   for(let b=0,j=3*a;b<n*3;b++,j++)g.q[b]+=P[j]*.01+d[j]
   family.push([g,a,.43*sin(r)+.37*cos(1.217*r)+.20*(style[k+6]-.5),S(7,15,style[k+2])])
 }
 for(const {count,q}of groups.values())for(let i=0;i<q.length;i++)q[i]/=count
 const amp=(bob?10.1:17.7)*strength+body*(bob?2.:3.2)
 const period=(bob?7.3:10.6)*(1.-.39*(c.waveSpace||0))
 for(const [g,a,sub,fine]of family){
  const {phi,n,q,side,front,band}=g
  const end=sin(phi*1.27-.37),w=.76+.17*end+.15*band
  const delta=(bob?6.4:13.3)*(end+.49*sin(phi*.719))
  for(let m=1;m<n;m++){
    const j=3*(a+m),b=3*m,t=m/(n-1)
    const f=S(.12,.57,t),tail=S(.73,.99,t)
    if(!f)continue
    let x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
    const gather=weight*f*(.75+.12*sub-.11*fine)*(.91-.42*tail)
    const hang=S(.18,.52,t)
    const phase=period*(t-.37)*(.986+.062*end)+phi+.31*sub+sin(phi*.61+.13)*.33
    const coef=amp*w*f*(.47+.53*hang)
    const arc=sin(phase)+.224*cos(1.839*phase)
    const bend=cos(phase*.955)+.19*sin(1.763*phase)
    const reach=(.52+.48*hang)*(front?1:.74)
    const grouping=(front?6.2:3.8)*hang*body
    const axial=front?body*tail*(3.+13.*sin(phi*.73)):0
    d[j]+=gather*(q[b]-x)+side*(coef*reach*arc+grouping*sin(phi)+axial)
    d[j+1]+=.23*gather*(q[b+1]-y)+weight*hang*(tail*delta+.25*coef*bend+(front?6.*sub:0))
    d[j+2]+=gather*(q[b+2]-z)+coef*(front?.73:1)*bend+grouping*cos(phi)
    if(bob&&turn)d[j]+=side*body*4.6*tail
  }
 }
}
// Local cubic interpolation through tangential comb and release points.
// Values are defined in the fitted head frame; the original root is exact.
function curve(points,k,t){
 const h=(points.length-1)*t,i=min(h|0,points.length-2),a=h-i
 const A=points[max(i-1,0)][k],B=points[i][k],C=points[i+1][k],D=points[min(points.length-1,i+2)][k]
 return B+.5*a*(C-A+a*(2*A-5*B+4*C-D+a*(3*(B-C)+D-A)))
}
export function looseTemple(data,c,d){
 const {head,style,points:P,clusters}=data
 if((head.kind||0)<2)return
 const veil=c.faceVeil||0,body=c.blowout||0,fringe=c.curtain||0
 if(!(veil||body||fringe))return
 const tied=head.kind>3,bob=head.kind===2
 let i=head.cap
 for(let k=0;k<style.length;k+=7){
  const n=style[k],a=i*3;i+=n
  if(n!==23&&n!==27)continue
  const phase=4.113*clusters[k/7],r=.63*sin(phase)+.37*cos(1.27*phase)
  const u=.5+.5*sin(phase*.617+.54*cos(phase))
  const fall=sin(phase*2.7+.36),small=style[k+2]>=11
  const accent=n===23
  const amount=clamp((abs(veil)*1.43+abs(body)*.47+abs(fringe))*(accent?1.14:1))
  const root=[P[a]*.01+d[a],P[a+1]*.01+d[a+1],P[a+2]*.01+d[a+2]]
  const s=P[a+round(n*.54)*3]<0?-1:1
  const [x,y,z]=root
  const width=clamp(1+d[a]*s*.0089,.85,1.14)
  
  const part=n===27?23*(c.parting||0):0
  const candidate=sin(.375*phase+.14)*712.83
  const short=candidate-Math.floor(candidate)
  const lane=materialWidth(head.kind,k/7,.01*P[a])
  const cut=fringe>0&&abs(lane)<38&&small&&short<fringe*(tied?.58:.32)
  // A few thin free locks are allowed to cross the temple. Their neighbours
  // curl towards the ear at eye level, leaving space between the sections.
  const hairline=clamp(1-(abs(x)-21)/31)
  const forward=clamp(veil*.67+u*.51+.14*fall)
  const swing=c.frameAngle||0,len=c.frameLength||0
  const line=clamp(.58*u+.23*fall+.17*small)
  const h=3.2+5.1*body+2.5*fall
  const air=4.8*r+1.3*fall
  const X=v=>v*s*width
  const end=-(accent?11+69*line:bob?64+43*line:91+77*line)-21.*len+11.4*r-(bob?30:27)*(c.hairLength||0)
  const F=3.9*(style[k+6]-.5)
  const outer=4.6*r+5.1*fall+4*swing
  const outerZ=.73*d[a+2]+F-6.7*r
  let points
  if(cut){
    // Select by family, then distribute the ends independently. A single
    // threshold for length and width produces two solid bars at the brow.
    const random=sin(1.279*phase)*431.14
    const lane=random-Math.floor(random)
    const span=accent?(tied?24:27):39
    const tip=clamp((lane*2-1)*span+x*(accent?.89:.32)+F+part*.48,-52,52)
    const rootShift=.69*x+.21*tip+F
    const drift=sin(phase*3.58)*4.16+2.4*fall
    const drop=(c.fringeLen||0)*11+5.9*fall+2.6*r+S(27,51,abs(tip))*15.3
    const angle=clamp(abs(tip)/55)
    const b=clamp((.67+.45*r+.16*fall)*.82,.26,1.1)
    const dep=18.4-13.1*angle*angle+F*.87+outerZ*.11
    points=[root,[rootShift,y+1.87+h*.38,z+6],
        [rootShift*.67+tip*.24,min(y+1,69+h*.63+3*r),dep-5.2+3.4*b],
        [tip*.56+rootShift*.31+drift,55-drop*.15,dep+2.9*b],
        [tip*.83+.17*rootShift+drift,43-drop*.48,dep+5.8*b],
        [tip+.57*drift,30-drop*.69,dep+2.*b],
        [tip-1.16*drift+3.3*fall,19-drop,dep+1.8+2.84*r]]
  }else if(accent){
    const ring=hairline*(small?.84:.51)*forward
    const tx=72+outer-8.8*ring-6.4*line,zz=-11.4+18*ring+.76*outerZ-(tied?9.*(1-u):.0)
    points=[root,[x+X(3.6),y+5.5+h*.42,z+6.2],
       [x*.55+X(19+h*.35),y+3+h,z*.75+8.1+4.1*ring],
       [X(52+outer*.77-11*ring),59+2.32*r+h*.34,zz+5+6.3*hairline],
       [X(65+outer*.47-12*ring),35+air,zz+2.9],
       [X(72+outer-5.7*ring),14+3*r,zz-8.6-11*swing],
       [X(tx+2.4*air),-4+.27*end,zz-11+2*r],
       [X(tx-1.01*air+5*sin(phase+1)),-8+.57*end,zz-8.2+5.6*fall],
       [X(tx+7.*r+5*swing),end,zz-6.7-7.2*fall]]
  }else{
    const loc=28+3.21*r+sin(phase*1.8)*4
    const crown=.63*y+31+11*body+2*fall
    const arc=19.5*forward+(s<0?.87:-.26)*4*veil
    const lane=clamp(1.04+.18*r-.09*forward,.8,1.23)
    points=[root,[x*.71+part*.27+X(6),y+8+h,z+5],
       [x*.32+part*.83+X(17),crown+5+air,loc*.42+z*.73],
       [part*.73+X(32*lane),85+h-arc*.69+air,loc+F-6*u],
       [part*.32+X(49.6*lane),68-arc+air,loc+F-6-7*u],
       [X(67+3*fall-7*forward),29+air,loc-14+F-11*u],
       [X(77+outer+6.*u),9+end*.21,loc-31+F-18*u],
       [X(72+outer+3*air),end*.54,loc-38+8*fall],
       [X(68+outer+8.6*sin(phase*1.73)),end*.82,loc-35+7*fall],
       [X(68+7*fall+outer),end,loc-32+7.3*r]]
  }
  const w=cut?.988:amount*(accent?(tied?(.45+.45*u):.89):.644)
  for(let m=1;m<n;m++){
    const t=m/(n-1),j=a+3*m
    for(let b=0;b<3;b++){
      const q=curve(points,b,t)
      d[j+b]+=w*(q-P[j+b]*.01-d[j+b])
    }
  }
 }
}
// Each tie is a second pin. Match the entering tangent to the elastic
// itself, irrespective of which side of the crown the path came from.
export function combTie(data,d){
 const {head,style,points:P,zones,joins}=data
 if(!head.tie)return
 const high=head.kind===4,ny=high?.694:-.86,nz=high?-.72:-.51
 let offset=head.cap
 for(let k=0;k<style.length;k+=7){
   const n=style[k],a=offset;offset+=n
   if(zones[k/7]!==3)continue
   const b=(a+round(joins[k/7]*(n-1)/65535))*3
   const x=P[b]*.01+d[b],y=P[b+1]*.01+d[b+1],z=P[b+2]*.01+d[b+2]
   const near=(b-3*a)/3
   const distance=Math.hypot(x-P[3*a]*.01-d[3*a],y-P[3*a+1]*.01-d[3*a+1],z-P[3*a+2]*.01-d[3*a+2])
   const jet=high?4:1.5+2.5*S(18,74,distance)
   for(let m=1;m<=min(7,near-1);m++){
     const j=b-3*m
     const dy=P[j+1]*.01+d[j+1]-y,dz=P[j+2]*.01+d[j+2]-z
     const push=max(0,ny*dy+nz*dz+min(3*jet,.855*jet*m))*S(8.,3.,m)
     d[j+1]-=ny*push;d[j+2]-=nz*push
     const w=S(4.7,.3,m)*.873
     d[j]+=w*(x-P[j]*.01-d[j])
     d[j+1]+=w*(-m*ny*jet-dy+ny*push)
     d[j+2]+=w*(-m*nz*jet-dz+nz*push)
   }
 }
}

// Large travelling bends of a blow-dried section. Do this after the smaller
// locks: opposite phases of neighbouring fibres should not cancel the contour
// of an entire wave. Phase uses material height, not the current view.
export function finishSections(data,c,d){
 const {head,points:P,style,zones,joins,clusters}=data
 const kind=head.kind||0
 if(kind<2)return
 const bob=kind===2,body=c.blowout||0,roll=c.barrel||0
 if(!body&&!roll)return
 const sep=c.separation||0,width=c.waveSpace||0
 let cursor=head.cap
 for(let k=0;k<style.length;k+=7){
  const start=cursor,n=style[k],g=k/7
  cursor+=n
  const zone=zones[g],tied=zone===3
  if(n<23||!zone||!tied&&kind>=4)continue
  const a=tied?round(joins[g]*(n-1)/65535):0
  const phase=clusters[g]*4.738
  const free=.89+.11*sin(phase)
  const mid=3*(start+round(n*.51)),s=P[mid]<0?-1:1
  const seed=atan2(abs(P[mid]*.01),P[mid+2]*.01+74)
  const fore=S(2.18,.94,seed)
  const sweep=1.03+.174*sin(5.21*seed+.87*s)+.06*free
  const loose=.79+.32*sin(phase*2.71)
  const freq=(bob?.0502:.039)*(1-.29*width)
  const wide=roll*(bob?8.4:15.8)
  for(let m=a+1;m<n;m++){
    const j=3*(start+m),t=(m-a)/(n-a-1)
    const y=P[j+1]*.01+d[j+1],gap=S(0,.33,t)
    const r=P[j+1]*.01
    if(tied){
      const tail=S(.04,.55,t)
      const v=(t*7.4+.3*sin(phase))*sweep
      d[j]+=tail*roll*10.2*cos(v)
      d[j+2]+=tail*roll*8.2*sin(v+.4)
      continue
    }
    const x=P[j]*.01+d[j],z=P[j+2]*.01+d[j+2]
    const low=S(57,-33,y)
    const w=gap*(.36+.64*free)
    const u=w*(.25+.75*low)
    const a0=(17.-r)*freq+.21*s+.68*seed+.31*sin(phase)+.57
    const amp=wide*u*(.82+.18*sweep)
    const out=cos(a0)*.79+.24*sin(1.82*a0-.29)
    const across=S(20,78,abs(x))
    const backing=S(-78,-174,z)
    d[j]+=amp*(out*s*across+.58*backing*sin(a0-.63))
    d[j+2]+=amp*(sin(a0-.5)*(.42+.56*across)-backing*.76*out)
    if(bob){
      // Tuck the central nape without making a uniform straight knife edge.
      const tip=S(.37,1.,t)*body
      d[j+1]-=tip*(2.2+5.9*fore+7.*sin(phase*.39))
      d[j+2]+=tip*backing*(9.+3.*loose)
    }else{
      // Keep staggered, shorter layers outside the long drape. There must
      // be a substantial width over the shoulder and fine, separate tips.
      const edge=u*S(-45.,-154.,y)
      const fluff=(body+.27*sep)*loose*edge
      d[j]+=fluff*s*(8.6+8.5*sin(phase)+.055*(119.-abs(x)))
      d[j+1]+=fluff*(7.4*loose+10.5*cos(phase*.36))
    }
  }
 }
}

// A layered blowout has its widest arc between the parietal ridge and
// the ears. Simply adding to Y creates a ledge behind the crown. Tilt the
// outer arcs around the fitted skull, diffusing only surplus radial lift.
// Keep the lining, endpoint, manual comb strokes and elastic independent.
export function roundCanopy(data,c,d,skin){
 const {head,style,points:P,zones,clusters}=data
 const bob=head.kind===2
 if(!bob&&head.kind!==3)return
 const body=c.blowout||0,curl=c.barrel||0
 const amplitude=clamp(.72+.28*abs(body)+.075*abs(curl))
 const fit=c.hairFit||0,sideVol=c.sideVolume||0,topVol=c.crownVolume||0,rearVol=c.backVolume||0
 // Estimate the change in height, breadth and occipital depth from
 // scalp anchors on this head. No reliance on the camera or model ID.
 let roof=0,left=0,right=0,back=0
 const S0=skin.rest,S1=skin.shape
 for(let j=0;j<S0.length;j+=3){
   if(S0[j+1]<0)continue
   if(S0[j+1]>S0[roof+1])roof=j
   if(S0[j+2]<S0[back+2])back=j
   if(S0[j+1]<16)continue
   if(S0[j]>S0[right])right=j
   if(S0[j]<S0[left])left=j
 }
 const off=p=>S1[p]-S0[p]
 const cy=12+.32*off(roof+1),cz=-72+.27*off(back+2)
 const X=104+10*body+9*sideVol-8*fit+.5*(off(right)-off(left))
 const Y=111+15*body+11*topVol-9*fit+.68*off(roof+1)
 const Z=115+7*body+11*rearVol-8*fit-.73*off(back+2)
 let cursor=head.cap
 for(let k=0;k<style.length;k+=7){
   const base=cursor,n=style[k],id=k/7
   cursor+=n
   if(n<23||!zones[id])continue
   const h=clusters[id]*3.7964,phase=.63*sin(h)+.37*cos(2.11*h),delta=sin(1.69*h)
   const fine=S(4,14,style[k+2])
   const s=P[3*(base+round(.6*n))]<0?-1:1
   const facing=zones[id]===1
   const longLock=n===(bob?30:40)
   const crease=(.39+.66*fine)*(.46+.48*phase+.23*delta)
   const tilt=sin(h*.38)*.65+cos(h*1.27)*.35
   const yy=Y+2.64*phase+1.62*delta
   const xx=X+3.9*delta
   const zz=Z+4.1*phase
   for(let m=1;m<n;m++){
     const j=3*(base+m),t=m/(n-1)
     const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
     const u=x/xx,v=(y-cy)/yy,r=(z-cz)/zz
     const behind=S(-57,-179,z),lift=S(33,103,y)
     const reach=S(0,2.54,m)*amplitude
     if(y>23){
       const crown=S(23,109,y)*reach
       const mid=S(1.,.12,abs(r))
       const weight=max(.01,sqrt(u*u+v*v+r*r))
       const bend=weight-1
       const reduce=.5*(bend+sqrt(bend*bend+.00141))
       const push=reduce*(.64+.29*behind)/weight
       // The underlayer is untouched. Only winding locks emerging from
       // the part get an extra crest, with individual length and pitch.
       const arch=S(-82,-142,z)*S(-192,-144,z)*S(30,75,y)*S(142,86,y)
       const bridge=mid*lift*body*(6.7+2.49*phase)*S(.73,1.,weight)
       d[j]+=crown*(-x*push*.84+3.1*mid*tilt)
       d[j+1]+=crown*(bridge-(y-cy)*push*1.32-12.1*behind*behind*S(54.,129.,y))
       d[j+1]+=reach*arch*(9.6+3.64*delta)
       d[j+2]-=crown*((z-cz)*push*.79+mid*tilt*3.7)+reach*arch*7.1
     }
     if(y<78&&longLock){
       const arc=reach*body*S(77.,14.,y)*S(bob?-143.:-278.,-44.,y)
       const region=S(23,82,abs(x))
       const phaseY=(bob?.045:.031)*y+.82*delta+.25*s
       const volume=arc*region*(.57+.41*phase+.22*fine)
       d[j]+=s*volume*(6.1+3.9*tilt+4.4*sin(phaseY))
       d[j+2]+=arc*(3.84*delta+3.5*tilt+4.4*region*cos(phaseY))
       if(bob){
         const bend=reach*S(.63,.99,t)
         const lift=4.8+17.9*crease+6.7*tilt+10.*behind
         d[j+1]+=bend*lift
         d[j]-=s*bend*(6.7+.36*lift-7.4*(c.tipTurn||0))*region
         d[j+2]+=bend*(9.3*behind+3.8*phase-4.4*(facing?1:0))
       }else if(facing){
         const fall=reach*S(-35,-144,y)
         // Fan across the clavicle. Keep a strand's path continuous as
         // the moving garment takes over the support at shoulder height.
         d[j]+=s*fall*(12.4*tilt+15.6*phase-8.8+6.7*sin(phaseY))
         d[j+1]+=fall*(15.8*tilt-10.1*delta-7.64)
         d[j+2]+=fall*(5.1*phase+5.7*delta)
       }
     }
   }
   for(let m=1;m<n-1;m++){
     const p=(base+m)*3
     const w=amplitude*S(34,107,P[p+1]*.01+d[p+1])*.191
     if(!w)continue
     for(let j=p;j<p+3;j++)d[j]+=w*((P[j-3]+P[j+3]-P[j]*2)*.01+d[j-3]+d[j+3]-d[j]*2)
   }
 }
}

// Re-distribute a bob along rings that run under the occiput and over
// the helix. Use the material mid-length to select a lock's azimuth.
// A convex interpolation with the combed guides preserves tilt, layering,
// tip turn and variation between the inner lining and the surface.
export function graduate(data,c,d){
 const {head,style,points:P,clusters}=data
 if(head.kind!==2&&head.kind!==3)return
 const bob=head.kind===2,roll=c.barrel||0,body=c.blowout||0,volume=c.sideVolume||0,back=c.backVolume||0
 const length=c.hairLength||0,turn=c.tipTurn||0,wave=c.wave||0,fit=c.hairFit||0
 const part=(c.parting||0),veil=c.faceVeil||0,layer=c.layers||0
 const spread=clamp(.8+.28*body)
 let cursor=head.cap
 for(let i=0;i<style.length;i+=7){
   const a=cursor,n=style[i],id=i/7
   cursor+=n
   if(n!==27&&(!bob||n!==30))continue
   const h=clusters[id]*4.249
   const u=.62*sin(h)+.38*cos(h*2.41),v=sin(.57*h),w=.69*cos(h)+.31*sin(h*1.436)
   const t0=3*(a+13),side=P[t0]<0?-1:1
   if(n===27){
     if(P[t0+1]*.01+d[t0+1]<3||Math.abs(P[t0]*.01+d[t0])<42)continue
     // Long oblique veil across the start of the part; preserve the
     // exposed forehead on the other side. Decay before the eye.
     const sweep=clamp(.54+side*(-part*.59-.18)+.39*u+.21*w)
     const amp=clamp(.38+veil*.91+.13*v)*(.25+.80*sweep)
     const growth=clamp(.62+.88*u+.15*v,.05,1)
     for(let m=1;m<17;m++){
       const j=3*(a+m)
       const reach=S(1.,6.,m)*S(15.,8.,m)
       const bow=reach*amp*growth*(.52+.16*sin(2.87*h)+.17*w+.17*S(.6,0,abs(part)))*(.77+.23*S(1.,.0,abs(sin(1.86*h))))*(1-.53*(c.curtain||0))
       d[j]-=side*bow*(14+6.2*v+6.7*sweep)
       d[j+1]-=bow*(18.5+5.2*w+6.4*sweep)
       d[j+2]+=bow*(7.2+3.4*u)
     }
     continue
   }
   const x=(P[t0]*.01+d[t0]),z=P[t0+2]*.01+d[t0+2]+74
   const angle=atan2(x,z)
   const fore=S(1.75,.81,abs(angle)),rear=S(1.61,3.,abs(angle))
   const k=atan2(P[t0]*.01,P[t0+2]*.01+74)
   const shift=atan2(sin(k-angle),cos(k-angle))
   const alpha=angle+shift*.28
   const bunch=sin(alpha*8.+.43*u)
   const hairline=S(1.29,.82,abs(alpha))
   const arc=5.7+roll*4.7
   const turnIn=18.-turn*12.+4.3*u
   const base=97.8+8.6*body+volume*10.2+back*rear*10.1-fit*8.6
   const cut=-111.+10.7*rear-10.*fore-(length<0?22.:42.)*length
   const tip=cut+(6.3+7.3*layer)*u+6.7*v+3.6*w+5.7*bunch
   const bend=(roll*7.4+3.8*wave)
   for(let m=7;m<n;m++){
     const j=(a+m)*3,t=m/(n-1)
     const f=S(.215,.66,t),l=S(.49,1.,t)
     const u0=(t-.38)/.62
     const change=sin(u0*arc+alpha*2.18+u*.67+.19*side)
     const phi=alpha+(.064*w-.154*fore*side)*S(.59,.98,t)+.048*f*change+.055*v
     const reach=S(.47,.76,t)
     const radial=base+u*8.56+w*3.6+2.4*bunch+reach*3.3-((1.-fore*.29)*turnIn+3.8*rear)*S(.63,.983,t)
     const line=radial+(bend*.79+1.9)*change-(u0-.48)**2*11.5
     const px=sin(phi)*line
     const pz=cos(phi)*line-74.-rear*(8.1-5.6*reach+1.9*body)+reach*hairline*8.48
     const py=53.4+(tip-53.4)*u0-7.*rear*(1.-u0)+3.9*change+1.86*v
     const w0=spread*f*(.47+.35*rear+.15*S(.43,.81,t))
     d[j]+=w0*(px-P[j]*.01-d[j])
     d[j+1]+=f*(.52+.21*rear+.09*l)*(py-P[j+1]*.01-d[j+1])
     d[j+2]+=w0*(pz-P[j+2]*.01-d[j+2])
     const p=P[j+2]*.01+d[j+2],y=P[j+1]*.01+d[j+1]
     // Reduce only excessive separation behind the nape. The long inner
     // locks reach the neck, while short outer locks finish in a roll.
     const nape=S(-104,-165,p)*S(93,32,y)
     const roll=S(9,-88,y)
     const clearance=-187.3+4.65*v-6.7*body-9.1*back+8.3*fit+roll*(39.-8.*u)
     const tuck=max(0,clearance-p)
     d[j+2]+=nape*(tuck*.81+roll*(8.3+3.9*w)+5.15*S(85,27,y))
     d[j+1]-=nape*roll*7.4
     const under=S(-22,-102,y)*S(-105,-155,p)
     d[j]*=1.-.34*under
     d[j]-=.043*under*P[j]*.01
   }
 }
}

// A ponytail is one continuous comb from the brow, around both parietal
// ridges and through a fixed tie. Grow most of the short forehead overlay
// into that flow. Release a minority of wisps along the temples.
export function tieFinish(data,c,d){
 const {head,points:P,style,zones,joins,clusters}=data
 if(!head.tie)return
 const high=head.kind===4,body=c.blowout||0,bloom=c.tailBloom||0,veil=c.faceVeil||0
 const active=clamp(.25+abs(body)+.57*abs(veil))
 let cursor=head.cap
 for(let k=0;k<style.length;k+=7){
   const n=style[k],start=cursor,i=k/7,a=start*3
   cursor+=n
   const h=clusters[i]*6.12,f=.52*sin(h)+.48*cos(.568*h),r=cos(1.34*h+.82),v=sin(.417*h+3.92)
   const seed=style[k+6]
   const x=P[a]*.01+d[a],y=P[a+1]*.01+d[a+1],z=P[a+2]*.01+d[a+2]
   const s=x<0?-1:1
   if(zones[i]===3){
      const join=round(joins[i]*(n-1)/65535)
      const near=S(-89,-9,z),top=S(34,84,y),side=S(39,73,abs(x))
      const crown=top*near*active
      const fall=(c.barrel||0)*.46+.7*bloom
      const bundle=sin(.078*x+.022*z+.67*r)
      for(let m=1;m<join-1;m++){
        const j=3*(start+m),t=m/join
        const front=crown*S(0,.21,t)*S(.66,.21,t)
        const direction=high?1.:.68
        const z0=P[j+2]*.01+d[j+2]
        const cross=S(-51,-139,z0)
        const sideward=active*S(0,.21,t)*S(.91,.62,t)*side
        d[j]+=front*(6.4*r+3.1*f+2.6*v)*direction+sideward*s*(3.4+4.4*f)
        d[j+1]+=front*(high?-3.1+3.64*r:4.81+4.38*f)+sideward*(2.6*v-3.1*f)
        d[j+2]+=front*(8.2+3.3*f-2.8*v)*direction+sideward*(5.51*r+1.1*v)*cross
        if(high){
         const x1=P[j]*.01+d[j],y1=P[j+1]*.01+d[j+1]
         const soft=active*S(0.,.19,t)*S(.94,.71,t)*S(77,120,y1)
         const z1=P[j+2]*.01+d[j+2]
         const drop=((z1+71)*.073)**2+14.5*(x1/72)**2
         const b=y1-(132.7+5.9*body-drop+3.94*r+2.6*f+8.2*(c.crownVolume||0))
         const soften=.5*(b+sqrt(b*b+3.34))
         d[j+1]-=soft*soften*.84
         d[j+2]-=soft*soften*(z1+71)*.0049
         d[j]-=soft*soften*x1*.0038
        }
      }
      // Give each family its own mass and distal length. The head end
      // and the elastic stay fixed, the loose tips are allowed to curl.
      for(let m=join+1;m<n;m++){
        const j=3*(start+m),t=(m-join)/(n-1-join)
        const phase=(7.3+2.*f)*t+2.4*bundle+1.32*f
        const rise=S(.04,.48,t)
        const flounce=fall*rise*(.69+.31*r)
        d[j]+=flounce*(9.*sin(phase)+7.*bundle+6.*r+3.3*f)
        d[j+1]+=rise*t*(high?-11.:0)+fall*rise*t*(16.*bundle-11.8*f+6.1*r)
        d[j+2]+=flounce*(12.3*cos(phase*.86)+6.7*v-2.4)
        if(high){
          const crest=S(0,.15,t)*S(.51,.19,t)
          d[j+1]+=crest*(3.16*f-1.4)
          d[j+2]-=crest*(6.5+4.4*bundle)
        }
      }
   }else if(n===23){
     // The intentionally short eyebrow fringe is already cut.
     if(abs(P[a+3*(n-1)]*.01+d[a+3*(n-1)])<54&&P[a+3*(n-1)+1]*.01+d[a+3*(n-1)+1]>-12)continue
     const near=S(64,27,abs(x)),wave=S(.33,.91,r*.34+v*.26+seed*.4)
     const free=S(.46,.89,.51*r+.27*v+.22*f+.24*veil)
     const path=s*(4.9*f+3.6*r)
     const here=vee=>s*vee+path
     const drop=-7.-37.*free-12.*v-29.*(c.frameLength||0)
     const y0=y+6.7+4.8*f+3.2*body
     const arcs=[
       [x,y,z],
       [x+5*s,y0,z-2.7+7.6*free],
       [.46*x+here(30-9*free),y0+4.7+6*r,z-8.6+14.1*free],
       [here(60-13*free),64+8.3*f-7.5*free,-21.4+9.*f+28.4*free],
       [here(70-11*free),44+6.4*v,-33.6+42.7*free],
       [here(76-9.3*free),24+10.4*r,-46.2+44.*free+8.*v],
       [here(75-4.7*free),14+drop*.23,-55.+38.*free+7.2*v],
       [here(75+3.4*f),2.+drop*.51,-57.+38.*free+9.3*v],
       [here(69+5.*v),drop,-54.+34.*free+7.7*r]]
     const weight=active*(.87-.51*wave)*(.61+.39*near)
     for(let m=1;m<n;m++){
       const j=a+3*m,t=m/(n-1)
       for(let b=0;b<3;b++)d[j+b]+=weight*(curve(arcs,b,t)-P[j+b]*.01-d[j+b])
     }
   }else if(n===11&&z> -39){
      const q=active*S(-39,-6,z)*S(30,63,y)
      for(let m=1;m<n;m++){
        const j=a+3*m,t=m/(n-1)
        const bow=sin(2.89*t)
        d[j+2]+=q*(bow*(4.6+3.86*r)-t*t*(15.1+4.42*f))
        d[j+1]+=q*t*(19.3+5.8*v+4.7*r)
        d[j]+=q*t*(s*3.74+6.69*v+3.3*f)
      }
   }
 }
}

// Some long layers are deliberately independent of the exterior wave.
// A monotone transport in rear azimuth fills the continuous lining. A hard
// radial expansion of all layers opens gaps over the neck as crests separate.
export function lining(data,c,d){
 const {head,points:P,style,zones,clusters}=data
 if(head.kind!==3)return
 let start=head.cap
 const lines=[]
 for(let k=0;k<style.length;k+=7){
    const n=style[k],i=k/7,a=start
    start+=n
    if(n!==40||zones[i]!==2||style[k+2]>7)continue
    const j=3*(a+15)
    const angle=atan2(P[j],-P[j+2]-7400)
    if(abs(angle)<1.24)lines.push([angle,a,i])
 }
 lines.sort((a,b)=>a[0]-b[0])
 const body=c.blowout||0,wave=c.barrel||0
 const reach=79+6.*body+9.*(c.sideVolume||0)
 const depth=9.*(c.backVolume||0)-6.*(c.hairFit||0)+6.*body
 for(let h=0;h<lines.length;h++){
   const [angle,a,i]=lines[h]
   const s=((h+.5)/lines.length)*2.-1
   const r=clusters[i]*4.391
   const u=sin(r),v=cos(1.553*r),w=cos(r*.763)
   const phi=3.93*angle+v*.4+.61*sin(6.21*s)
   const gate=S(1.28,.98,abs(angle))
   for(let m=7;m<40;m++){
     const j=(a+m)*3,t=m/39
     const y=P[j+1]*.01+d[j+1]
     const vol=gate*S(.18,.47,t)*(.94-.31*S(.7,1.,t))
     const off=sin(y*.046+phi)
     const arch=S(72,24,y)
     const clavicle=S(-110.,-213.,y)
     const x=reach*s+3.4*u+3.7*off+5.9*wave*off+10.1*clavicle*s+6.1*v*clavicle
     const z=-164.-depth+23.*s*s-6.*arch+20.*S(-26.,-107.,y)-46.*clavicle+(4.1+4.*wave)*cos(y*.044+phi)+4.8*w
     d[j]+=vol*(x-P[j]*.01-d[j])
     d[j+2]+=vol*(z-P[j+2]*.01-d[j+2])
     d[j+1]-=vol*clavicle*8.1
   }
 }
}

// Turn the last length as one shoulder-level C curl. The bend starts
// above the clavicle and changes the tangent at the tips, preserving roots,
// crown and selected rest length. An inward turn is just as controllable.
export function lob(data,c,d){
 const {head,points:P,style,zones,clusters}=data
 const curl=c.hemTurn||0
 if(head.kind!==3||!curl)return
 let cursor=head.cap
 for(let k=0;k<style.length;k+=7){
    const a=cursor,n=style[k],id=k/7
    cursor+=n
    if(n!==40)continue
    const phase=clusters[id]*5.143
    const h=.61*sin(phase)+.39*cos(1.155*phase)
    const r=.55*cos(.83*phase)+.45*sin(2.51*phase)
    const b=3*(a+19),side=P[b]<0?-1:1
    const front=zones[id]===1
    const axis=S(23.,85.,abs(P[b]*.01))
    const length=P[3*(a+n-1)+1]*.01+d[3*(a+n-1)+1]
    const shorten=clamp(-(c.hairLength||0))*.72
    const aim=(front?-201:-224)+17*h+12*r+5.1*axis
    for(let t=14;t<n;t++){
       const j=(a+t)*3,u=t/(n-1)
       const tail=S(.61,.989,u)
       const early=S(.37,.77,u)
       const rise=S(.49,.928,u),flat=S(.46,.74,u)*S(.99,.77,u)
       const swing=.73+.27*axis+.31*h
       const curlX=tail*(18.5+12*r)-flat*17.2
       const curlZ=tail*14.-flat*7.
       const off=abs(curl)*shorten
       d[j]+=curl*side*axis*curlX*swing
       d[j+1]+=off*rise*(aim-length)+abs(curl)*tail*(7.1+4.*h)
       d[j+2]+=curl*((front?1:-1)*curlZ*(.78+.33*r)+5.9*early*h)
       // Medium layers approach the shoulder without making a high arch
       // behind the neck. The moving garment takes the last few millimetres.
       if(!front)d[j+2]+=off*early*(13.1+8.1*axis)
    }
 }
}
