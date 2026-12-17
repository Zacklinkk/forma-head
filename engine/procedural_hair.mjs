import * as T from 'three'
import {v3} from '../src/features.js'
import {seeded,mix,smooth,rad,clamp} from '../src/rig.js'
import {scalp} from '../src/lib/scalp.js'

const {abs,sin,cos,PI,exp}=Math
const rootProfile=[[0,73],[8,73],[17,74],[27,71],[39,63],[47,54],[54,40],[61,25],[65,9],[68,-7],[70,-15],[73,-12],[76,1],[80,8],[88,10],[94,7.5],[99,3],[104,-9],[108,-31],[114,-51],[121,-61],[136,-69],[153,-77],[178,-82],[180,-82]]
function bottom(a){
 let d=abs(a/rad)%360
 if(d>180)d=360-d
 for(let j=1;j<rootProfile.length;j++){
   let [s,t]=rootProfile[j-1],[u,v]=rootProfile[j]
   if(d<=u)return mix(t,v,(d-s)/(u-s))+.86*sin(a*11.82)
 }
 return -82
}
function ellipsoid(a,b){
 let I=abs(a/PI)%2
 if(I>1)I=2-I
 const u=clamp(I*96,0,95.999),v=clamp((b+1.45)/(PI/2+1.45)*96,0,95.999)
 const i=~~u,k=~~v,m=i*97+k
 let r=1.+.0001*mix(mix(scalp[m],scalp[m+1],v-k),mix(scalp[m+97],scalp[m+98],v-k),u-i)
 if(Math.abs(a)>1.7&&b<-.49)r=mix(r,1.01,smooth(-.49,-1.05,b))
 return v3(73*sin(a)*cos(b)*r,12+97*sin(b)*r,-74+102*cos(a)*cos(b)*r)
}
function altitude(p){
 const dx=p.x/73,dy=(p.y-12)/97,dz=(p.z+74)/102
 const s=ellipsoid(Math.atan2(dx,dz),Math.atan2(dy,Math.hypot(dx,dz)))
 return p.clone().sub(s).dot(surfNormal(p))
}
const surfNormal=p=>v3(p.x/68,(p.y-12)/101,(p.z+74)/112).normalize()
function lowAngle(a){
 return Math.asin(clamp((bottom(a)-12)/98,-.985,.915))
}
function scalpPoint(a,b,lift=0){
 let p=ellipsoid(a,b)
 return p.addScaledVector(surfNormal(p),lift)
}
// Art-directed 3D Bézier landmarks in six sections per sweep. Interpolate families of guides.
const crown=[
 [
 [[12,77,0],[11,93,16],[10,92,24],[5,81,30],[-2,68,30],[-11,52,26]],
 [[9,91,-14],[2,109,12],[-8,104,31],[-14,81,35],[-17,66,33],[-22,49,27]],
 [[10,96,-23],[-7,118,4],[-30,107,21],[-38,84,25],[-46,62,21],[-51,41,13]],
 [[11,100,-36],[-12,128,-12],[-43,109,11],[-60,81,14],[-64,55,3],[-64,38,-9]],
 [[12,106,-51],[-19,132,-26],[-54,119,-8],[-74,86,-6],[-76,56,-16],[-73,21,-32]],
 [[11,106,-65],[-16,134,-48],[-58,121,-28],[-82,89,-31],[-84,55,-39],[-75,14,-54]],
 [[11,107,-85],[-24,128,-74],[-59,114,-61],[-83,85,-57],[-87,48,-69],[-75,10,-74]],
 [[9,99,-104],[-22,124,-102],[-64,107,-99],[-83,74,-90],[-85,43,-85],[-77,11,-95]],
 [[7,89,-127],[-27,107,-135],[-55,83,-142],[-79,56,-132],[-80,28,-123],[-68,-10,-113]]
 ],
 [
 [[12,76,-1],[15,99,18],[20,96,24],[28,91,25],[37,80,22],[49,62,10]],
 [[12,89,-12],[22,108,8],[44,101,13],[55,85,12],[60,61,5],[63,43,-9]],
 [[12,96,-24],[27,120,2],[54,107,7],[62,83,3],[69,55,-11],[68,29,-18]],
 [[13,100,-32],[34,129,-10],[58,111,-4],[72,84,-11],[75,48,-20],[71,17,-31]],
 [[14,104,-48],[36,129,-30],[65,110,-24],[83,82,-28],[83,54,-37],[75,15,-42]],
 [[13,106,-67],[39,133,-57],[68,109,-52],[86,75,-52],[83,45,-59],[74,13,-68]],
 [[13,105,-85],[39,128,-83],[70,104,-77],[87,75,-74],[82,41,-70],[73,12,-76]],
 [[8,99,-110],[32,116,-110],[65,91,-111],[82,64,-102],[81,29,-90],[75,3,-99]],
 [[6,91,-128],[18,106,-135],[52,87,-145],[72,63,-134],[77,28,-122],[68,-9,-117]]
 ]]
function loft(g,u){
 let i=Math.floor(u),t=u-i
 return g[0].map((a,j)=>{
   let q=v3(...g[i][j]),r=v3(...g[i+1][j]),left=v3(...g[Math.max(0,i-1)][j]),right=v3(...g[Math.min(i+2,g.length-1)][j])
   return q.clone().multiplyScalar(2*t*t*t-3*t*t+1).addScaledVector(r,3*t*t-2*t*t*t)
    .addScaledVector(r.clone().sub(left),.5*t*(1-t)**2).addScaledVector(right.clone().sub(q),.5*t*t*(t-1))
 })
}
export function ribbonData(seed=2254){
 let r=seeded(seed),rnd=x=>(r()-.5)*2*x
 const paths=[]
 const emit=(curve,width,level,free,bank,twist=0,weight=1)=>{
  paths.push({pts:curve,width,slot:1+4*level+(r()*4|0),free,bank,twist,tint:r()*weight})
 }
 // Roots are staggered in growth bands. The envelope is continuous from crown to nape.
 for(let group=0;group<1030;group++){
   const a0=(r()-.5)*PI*2
   if(abs(a0)<.855+rnd(.1))continue
   let edge=group<272
   let frac=edge?.0:r()**1.35*.915
   const low=lowAngle(a0)
   let bulk=.4+r()*.5
   let count=edge?3:4
   const twist=rnd(.12),lambda=rnd(.86)
   for(let j=0;j<count;j++){
     const a=a0+rnd(.034)
     const lo=lowAngle(a)
     let b=mix(lo,1.47,frac)+rnd(edge?.052:.096)
     let vert=smooth(-.25,.89,b)
     let root=Math.min(1.43,b+.26+.37*vert+rnd(.062))
     const waves=.6+r(),curl=(.041+.112*vert)*Math.sign(a)*(.83+rnd(.72))
     const ph=r()*6.28,stiff=.81+r()*.36
     let strand=j===count-1, height=rnd(.88)
     let v=Array.from({length:14},(_,k)=>{
        let t=k/13,ang=a-curl*(1-t)+.008*sin(t*5+ph)
        let h=mix(root,b,t),m=smooth(-.03,.31,h-lowAngle(ang)),taper=smooth(.74,1.,t)
        // Mostly tangent guide flow near the otic region. Avoid springing out from the root.
        let d=m*(3.37+13.9*smooth(-.24,1.29,h))*(.82+bulk*.31)
        let dep=d+smooth(-.028,.125,t)*(.78+height+Math.sin(t*3.5+ph)*.86+lambda+(strand?1.13:0.))
        dep*=smooth(-.21,.31,t)
        dep-=smooth(.64,1.,t)*(1.12+smooth(-.34,.78,h)*.73)
        dep-=(1.-m)*.79
        let pt=scalpPoint(ang,h,dep)
        pt.x+=.45*waves*sin(t*3+ph)*Math.sin(t*PI)
        return pt
     })
     // Smooth the paths through narrowly spaced scalp samples without moving the endpoints.
     for(let z=0;z<2;z++){
      const q=v.map(p=>p.clone())
      for(let k=1;k<v.length-1;k++)v[k].multiplyScalar(.46).addScaledVector(q[k-1],.27).addScaledVector(q[k+1],.27)
     }
     emit(v,strand?1.09+r()*1.41:j===0?4.4+r()*1.05:3.16+r()*1.18,strand?3:j===0?0:j===1?1:2,.1+vert*.28,rnd(.179),rnd(.084))
   }
 }
 // Layered fans descend from the vertex over the occipital ridge.
 for(let i=0;i<448;i++){
   const r0=(i+r())/448
   let a0=PI+(r0-.5)*2.92,b0=.025+.61*r(),a1=a0-(a0-PI)*.37-.151
   const phase=r()*PI*2,dir=rnd(.18)
   for(let j=0;j<3;j++){
    let a=a0+rnd(.036),f=b0+rnd(.15),root=1.41+rnd(.078),bend=rnd(.05)
    let da=rnd(.035),height=1.72+rnd(1.82)
    let v=[]
    for(let k=0;k<21;k++){
      let t=k/20,ang=mix(a1,a,t)+.039*sin(4*t+phase)+da*t+dir*t*(1-t)*2.7+bend
      let y=mix(root,Math.max(-.125,f),t)
      let h=(4.5+14.4*smooth(-.26,1.41,y))*smooth(-.16,.27,t)
      h+=Math.sin(t*4.52+phase)*1.8+Math.sin(t*PI)*height+1.04*j-4.3*t*t*t
      if(abs(ang-PI)>1.12)h*=1.-.51*smooth(.86,1.84,abs(ang-PI))*(.38+.62*t)
      v.push(scalpPoint(ang,y,h))
    }
    for(let q=0;q<2;q++){
     const old=v.map(k=>k.clone())
     for(let k=1;k<v.length-1;k++)v[k].multiplyScalar(.42).addScaledVector(old[k-1],.29).addScaledVector(old[k+1],.29)
    }
    emit(v,(5.71-1.66*j)*(.72+r()*.49),j===0?(i%2):j+1,.49+r()*.21,rnd(.31),rnd(.24))
   }
 }
 // Fringe and crown. Bundles share a common shape while tips split and overlap.
 for(let side=0;side<2;side++){
   let guides=crown[side],sign=side===0?-1:1
   for(let cl=0;cl<121;cl++){
    let mid=(cl+r())/121*7.97
    let sideDrift=rnd(3.1),height=rnd(3.14),flow=rnd(2.42),curve=rnd(3.3),curl=rnd(.35),phase=r()*6.28
    let bang=smooth(2.9,.5,mid)
    let end=side?rnd(4.6):rnd(6.7)
    let cnt=6+(r()*3|0)
    for(let j=0;j<cnt;j++){
     let u=clamp(mid+rnd(.077),0,7.999),v=loft(guides,u)
     let wispy=j>=cnt-2,alb=wispy?1.82:1
     let dx=rnd(1.46*alb),dy=rnd(1.46*alb),dz=rnd(1.28*alb),drift=rnd(2.2)
     const weight=v3(sideDrift+dx,height+dy,flow+dz)
     for(let k=0;k<6;k++){
       let p=v[k],t=k/5
       p.addScaledVector(weight,.6+.4*t)
       p.x+=(curve+.32*dx)*sin(4.7*t+phase)+sign*drift*t*t
       p.y+=2.46*cos(4*t+phase)+t*t*(end+dy*1.4)
       if(side===0&&k>=3)p.y+=(1.+4.6*sin(mid*3.6+.6))*smooth(3.2,.86,u)*t
       if(side===1&&k>=3)p.y+=2.4*bang*t
       if(k===1){p.y+=2.4+2.73*sin(1.42*mid+side);p.x-=sign*(3.+4.*smooth(.4,3.,u))}
       if(k===3){p.x+=sign*1.7*sin(2.4*mid+.83);p.z-=2.4*bang;p.y+=1.23*sin(mid*3.1)}
       if(k===4){p.z+=3.48*sin(mid*1.19+.1)-2.6*bang;p.y+=1.12*cos(2.*mid)+1.7*bang}
       p.z+=1.34*sin(5.9*t+phase)+bang*1.29
       if(wispy)p.addScaledVector(surfNormal(p),(.52+Math.sin(t*PI))*2.9)
       if(k===0){p.y-=13.;p.z-=18.*bang}
       if(k===1){p.y+=-1.+2.6*sin(mid*2.7+height);p.z-=4.3*bang}
       if(k===2)p.y+=1.6*sin(mid*4.1+.4)
       if(k<4)p.z+=(flow*1.6+dz)*(.79-.58*bang)
       if(k===1||k===2)p.y+=1.2-1.85*exp(-((mid-5.2)**2)/2.)
       if(k===5){
        // Fine tips extend beyond the silhouette. The broad locks recede before the forehead.
        if(j<3)p.y+=bang*7.5
        if(j>=4)p.y-=bang*1.52
        if(side===0)p.y+=smooth(3.15,.81,u)*4.2*sin(mid*8.6+.8)
        if(side===0&&mid<1.53)p.x+=6.*smooth(1.8,.25,mid)
        if(side===0)p.z-=4.5*bang
        if(side===0)p.y+=2.6*bang
        p.z-=bang*(1.+r()*4.2)
        if(side===0)p.x+=bang*(r()-.51)*12.
        else p.x+=3.*bang
       }
     }
     let p=new T.CatmullRomCurve3(v,false,'centripetal').getPoints(wispy?26:22)
     let level=[0,0,1,2,2,3,3,3][j]
     emit(p,[5.19,3.98,3.24,2.02][level]*(.84+.34*r()),level,(.6+r()*.45)*(1-.55*u/8),rnd(.39),curl+rnd(.37))
    }
   }
 }
 // Breakaway crown filaments catch the rim light instead of tracing a single solid silhouette.
 for(let k=0;k<354;k++){
   let side=r()>.495?1:0,u=.26+7.3*r()
   let v=loft(crown[side],u),zlift=rnd(7.7),dx=rnd(4.7),v0=(side===1?1:-1)
   let height=2.4+r()**2*10.3
   for(let j=0;j<6;j++){
    let t=j/5,p=v[j]
    p.x+=dx+Math.sin(4*t+u)*3.4+v0*(j===2?4.7:0)
    p.y+=(j===1?height:j===2?.63*height:rnd(2.6))+(j===0?-6.4:0)
    p.z+=zlift+(j===2?2.5:0)-(j===0?8.:0.)
   }
   let span=.56+r()*.41,c=new T.CatmullRomCurve3(v,false,'centripetal')
   emit(Array.from({length:18},(_,j)=>c.getPoint(j/17*span)),1.24+r()*.81,3,.91+r()*.35,rnd(.52),rnd(.29))
 }
 // Scattered wisps cross the part, with longer tips over the left brow.
 for(let i=0;i<165;i++){
   let x=r(),side=i%5===0
   let dx=rnd(4.),dy=rnd(6.),z=rnd(2.6)
   let ps=side?
   [[12,84,-8],[19+18*x,116+dy,12-15*x],[38+19*x,103+dy,23-17*x],[48+17*x,79+dy,17-19*x],[53+15*x+dx,58+dy-17*x,9-16*x]]:
   [[11,85,-9],[11-16*x,108+dy,17-9*x],[6-27*x,104+dy,30-8*x],[-8-31*x,82+dy,36-9*x],[-10-39*x+dx,49+dy+6.*sin(4.15*x),31-14*x]]
   let p=new T.CatmullRomCurve3(ps.map(([a,b,c])=>v3(a+dx*.44,b,c+z))).getPoints(19)
   emit(p,.74+r()*1.41,i%4===0?2:3,1.,rnd(.27),rnd(.18))
 }
 // Broad crescent of short rooted hairs follows the part instead of tracing the skin line.
 for(let side=0;side<2;side++){
  let d=side?1:-1
  for(let i=0;i<120;i++){
    let u=(i+r())/120
    let off=12+d*(1+u*33),y=79.-u*u*8.5+rnd(4.)
    let o=rnd(2.),dy=rnd(5.6),z=rnd(3.7)-4.
    let v=[
     [off,y-6.,-3-15*u*u],[off-d*3.8,y+11+dy,14-12*u*u],[off+d*2.7,y+14.7+dy,20.4-9*u*u],
     [off+d*10,y+9+dy,21-8*u*u],[off+d*16+o,y-3+dy-6*u,19-7*u*u]
    ].map(([a,b,c],k)=>v3(a+o*1.3,b,c+z))
    let pts=new T.CatmullRomCurve3(v,false,'centripetal').getPoints(13)
    emit(pts,2+r()*1.22,i%2===1?2:1,.51,rnd(.28),rnd(.33))
  }
 }
 // Short mixed-length strands emerging at the part bridge the two sweeps.
 for(let j=0;j<255;j++){
    let side=j%2?1:-1
    let z0=-22-r()*69
    let x0=9.+rnd(6.4),length=12.+r()*30.,h=130.9+rnd(5.5)
    let lean=rnd(6.2),p=rnd(2.32)
    let points=[
     [x0-1.2*side,95,z0-9],[x0+side*2.9,121+lean,z0-2.1],
     [x0+side*(8.+p),h,z0+1.9],
     [x0+side*length*.71,h+1.4+lean*.69,z0+9.],
     [x0+side*length,h-r()*19.-4.,z0+17.+rnd(9.)]
    ].map(([x,y,z])=>v3(x+rnd(.34),y,z+rnd(.61)))
    const pts=new T.CatmullRomCurve3(points,false,'centripetal').getPoints(19)
    emit(pts,1.01+r()*1.46,j%6?3:2,.76+r()*.36,rnd(.34),rnd(.21))
 }
 // Temple hairs are swept back and taper at the auricular attachment.
 for(let sign of [-1,1]){
  for(let i=0;i<115;i++){
   let a0=sign*(1.05+r()*.89),b0=lowAngle(a0)+r()*.47
   let phase=r()*PI*2,amp=rnd(.9),curl=rnd(.2)
   let z=r(),pts=[]
   for(let k=0;k<=12;k++){
    let t=k/12
    let a=a0+sign*(t-.33)*(.108+.074*amp)
    let b=b0+(1-t)*(.19+.14*z)
    let d=-.7+smooth(.0,.6,t)*(3.+2.*z)+1.3*Math.sin(t*4+phase)
    d*=smooth(-.07,.23,b-lowAngle(a))
    let p=scalpPoint(a,b,d)
    p.x+=sign*(.91+amp*.67)*t
    pts.push(p)
   }
   emit(pts,.88+r()*1.26,i%3?3:2,.11,rnd(.28),curl)
  }
 }
 // Fine, broken strands split the front into irregular overlapping wisps.
 const strokes=[
  [[9,89,-9],[7,103,18],[2,93,31],[-10,74,34],[-16,61,29],[-22,50,24]],
  [[4,86,-10],[5,101,17],[6,93,28],[3,76,30],[-4,63,28],[-9,52,23]],
  [[8,89,-11],[4,105,14],[-16,96,31],[-35,72,30],[-40,61,25],[-43,47,17]],
  [[-12,88,-18],[-30,92,12],[-43,87,19],[-52,67,22],[-57,53,13],[-55,37,8]],
  [[14,77,-8],[16,91,5],[26,96,23],[40,83,23],[47,71,19],[53,56,14]],
  [[10,86,0],[17,103,13],[33,98,24],[49,87,21],[57,65,11],[57,44,6]],
  [[10,85,-7],[12,92,12],[16,88,19],[24,81,23],[30,77,19],[35,70,12]]
 ]
 for(let i=0;i<318;i++){
   let f=i%strokes.length,stroke=strokes[f],phase=r()*PI*2
   let dx=rnd(4.),dy=rnd(4.6),dz=rnd(1.3),curl=rnd(3.5)
   let pts=stroke.map(([x,y,z],k)=>{
    let t=k/5
    return v3(x+dx+2*sin(t*5.+phase)+curl*t*t,y+dy+2.1*cos(t*4.6+phase),z+dz+1.4*sin(t*6.+phase))
   })
   let qa=new T.CatmullRomCurve3(pts,false,'centripetal').getPoints(22)
   emit(qa,.58+r()*1.38,i%8===0?2:3,.89+r()*.33,rnd(.41),rnd(.48))
 }
 // Fit asymmetry to measured crown heights in units of the inter-pupillary distance.
 for(const g of paths)for(const p of g.pts){
   const a=smooth(35.,128.,p.y),left=1.-smooth(-26.,14.,p.x)
   const middle=exp(-((p.x-9.)**2)/115.)
   p.y+=a*(-9.35*left-2.15+6.55*middle)
   p.x*=1.-.034*smooth(53.,88.,abs(p.x))*smooth(19.,76.,p.y)
   p.x-=1.35*a*left
   if(g.free>.37){
    let side=Math.sign(p.x)*smooth(48,83,abs(p.x))
    let temp=smooth(89,49,p.y)*smooth(18.,46.,p.y)*side
    p.x+=temp*(1.8*sin(.18*p.z+p.y*.099)+.59*cos(.38*p.z+.15*p.y))
    p.z+=temp*1.79*sin(.12*p.y+p.x*.2)
    p.z+=2.4*a*sin(.174*p.x+p.y*.117)
   }
 }
 // Individual tapered guard hairs, interspersed at the frontal hairline, ear and nape.
 for(let i=0;i<1440;i++){
   let a=(i/1440-.5)*2*Math.PI+rnd(.014),f=abs(a)<.94
   const side=Math.sign(a-.14),nape=abs(a)>2.31,temple=abs(a)>1.14&&abs(a)<1.75
   let b=lowAngle(a)+rnd(.049)+(f?.026:.04),L=(.105+r()*.193)*(f?.83:1.)
   const split=r()>.82,phase=r()*6.283,dl=rnd(.038),hi=r()*.035
   let pts=[]
   for(let k=0;k<10;k++){
    let t=k/9,ang=a+side*(f?.125*t:temple?.082*t:.037*t)+dl*(t-.5)
    let y=b+(f?(.046*Math.sin(t*Math.PI)-.082*t):L*(1-t)-.051*t)+hi-.02*Math.sin(t*3.8+phase)
    if(f&&split)y-=t*.087
    let dep=(f?2.32:1.3)*Math.sin(Math.PI*t*.9)+r()*.28
    let p=scalpPoint(ang,y,dep)
    p.x+=Math.sin(5*t+phase)*.43*t
    pts.push(p)
   }
   emit(pts,(f?.67:1.02)*(.6+r()*.90),i%5?3:2,f?.216:.095,rnd(.23),rnd(.12))
 }
 // More short tapered groups at the nape and the two temples. Start above
 // the silhouette, angle with the local growth pattern, end in different planes.
 for(let i=0;i<610;i++){
  const s=i%2?1:-1,nape=i>280
  const a0=s*(nape?2.03+1.11*r():1.048+.81*r())
  const low=lowAngle(a0),b0=low+(nape?.43:.235)+.23*r()
  const root=a0-.019*s,mid=rnd(.047),p=r()*6.28
  const near=Math.abs(a0)<1.285
  const btip=low+(near?rnd(.077):rnd(.052))-.019
  for(let k=0;k<2;k++){
    let twist=rnd(.12),off=rnd(.027),end=btip+rnd(.024)
    let pts=[]
    for(let j=0;j<11;j++){
     const t=j*.1
     const a=root+off+mid*t+rnd(.0018)*t+.015*sin(p+4.2*t)
     let angle=mix(b0,end,t)
     const dep=(.3+4.1*sin(t*2.73)+.85*sin(4.*t+p))*(.83+.3*k)
     const v=scalpPoint(a,angle,dep)
     pts.push(v)
    }
    emit(pts,(k?1.56:2.27)*(.72+.52*r()),k?3:2,.119,rnd(.23),twist)
  }
 }
 // Continuous occipital overlay between the vertex and the short undercut.
 // Carry it over the break in scalp curvature, with a few reverse-combed locks.
 for(let i=0;i<328;i++){
   const f=(i+r())/328
   const angle=Math.PI+(f-.5)*2.52,phase=r()*Math.PI*2
   let strandAngle=angle-(angle-Math.PI)*.167+rnd(.093),curl=rnd(.059)
   const long=r()>.38,root=(long?.798:.435)+rnd(.205)
   let end=Math.max(lowAngle(angle)+.09,(long?-.47:-.694)+rnd(.181))
   const H=rnd(2.3),bend=rnd(.045)
   for(let j=0;j<4;j++){
    const off=rnd(.024),dy=rnd(.095),dz=rnd(.78)
    let pts=[]
    for(let k=0;k<19;k++){
      const t=k/18,u0=sin(PI*t),u=sin(2.*PI*t+phase)
      let a=mix(strandAngle,angle,t)+off+t*bend+.013*u+curl*u0
      const b=mix(root,end+dy,t),dep=(11.7+6.27*sin(t*PI)+H+1.22*u+dz)*smooth(-.14,.31,t)
      pts.push(scalpPoint(a,b,dep))
    }
    emit(pts,(5.1-j*.896)*(.89+r()*.29),j,.18+.111*r(),rnd(.2),rnd(.17))
   }
 }
 // Short interleaving growth above the temples. These tapered groups point
 // partly backwards so that they cross the longer, falling side locks.
 for(let i=0;i<581;i++){
   const dir=i%2?-1:1
   const ang=.87+r()*.98
   const low=lowAngle(dir*ang)
   let theta=Math.max(low+.034,.05)+r()**1.18*.83
   const len=.154+r()*.26,lean=.048+r()*.26,phase=r()*2*PI
   let height=.96+r()*.42
   for(let k=0;k<3;k++){
    const a=ang+rnd(.022),b=theta+rnd(.045),offset=rnd(1.),sway=rnd(.046)
    let pts=[]
    for(let j=0;j<13;j++){
     const t=j/12,h=Math.sin(t*PI*.8),w=Math.sin(t*6.28+phase)
     let u=a+lean*t+.02*w+sway*h
     let v=b-len*(t-.54)+.02*Math.sin(t*4.87+phase)+.017*k
     let dep=(4.1+14.5*smooth(-.2,.72,b))*height*h+1.32*w+offset
     const p=scalpPoint(dir*u,v,dep)
     p.z-=t*t*(4.44+Math.sin(4*t+phase)*1.93)
     pts.push(p)
    }
    emit(pts,(k===0?1.68:k===1?.92:.59)*(.76+r()*.47),k?3:2,.26+.142*r(),rnd(.35),rnd(.23))
   }
 }
 return paths
}

export function baseShell(){
 const out=[]
 const NA=128,NB=25
 for(let i=0;i<=NA;i++){
  let a=2*PI*i/NA-PI,low=lowAngle(a)
  for(let j=0;j<=NB;j++){
   let u=j/NB,b=mix(low,PI/2,u)
   let margin=smooth(.01,.26,b-low)
   let rise=(4.1+9.45*smooth(-.18,1.2,b))*margin
   let p=scalpPoint(a,b,rise-2.1-9.*smooth(1.36,.33,abs(a))*(1.-smooth(.19,.54,b-low)))
   const n=surfNormal(p),t=scalpPoint(a,b-.012).sub(scalpPoint(a,b+.012)).normalize()
   out.push({p,n,t,i,j,u})

  }
 }
 return out
}
