// Contact buffers rasterized from the actual deformed head in three
// orthogonal directions, cached between edits to the supporting surface.
import {smooth}from '../rig.js'
import {contactBends}from './comb-contact.js'
const {min,max,abs,sqrt}=Math
// Include the full upper shoulder, where long side layers start to
// separate into the front and back garment drapes.
const DX=328,DY=348,DZ=302,BX=164,BY=191,BZ=232
function plane(w,h){
 const hi=new Float32Array(w*h),lo=new Float32Array(w*h)
 return {w,h,hi,lo,clear(){hi.fill(-10000);lo.fill(10000)}}
}
function splat(m,x,y,z,b1,b2,b3,c1,c2,c3){
 const b=b1-x,d=b2-y,c=c1-x,e=c2-y,den=b*e-c*d
 if(abs(den)<1e-6)return
 const x0=max(0,Math.ceil(min(x,b1,c1))),x1=min(m.w-1,Math.floor(max(x,b1,c1)))
 const y0=max(0,Math.ceil(min(y,b2,c2))),y1=min(m.h-1,Math.floor(max(y,b2,c2)))
 if(x0>x1||y0>y1)return
 const inv=1/den,dp=b3-z,dq=c3-z
 for(let j=y0;j<=y1;j++){
  const dy=j-y
  for(let i=x0,a=j*m.w+x0;i<=x1;i++,a++){
   const u=(e*(i-x)-c*dy)*inv
   if(u<-.0001)continue
   const v=(b*dy-d*(i-x))*inv
   if(v<-.0001||u+v>1.0001)continue
   const f=z+u*dp+v*dq
   if(f<m.lo[a])m.lo[a]=f
   if(f>m.hi[a])m.hi[a]=f
  }
 }
}
function gap(map,x,y,z,positive){
 const u=x|0,v=y|0,w=map.w,i=u+v*w,P=positive?map.hi:map.lo
 const a=x-u,b=y-v
 const s=P[i],t=P[i+1],p=P[i+w],q=P[i+w+1]
 // A silhouette can leave one texel empty. Blend only covered samples
 // rather than mixing a missing depth into neighbouring measurements.
 if(abs(s)>1000||abs(t)>1000||abs(p)>1000||abs(q)>1000){
   const A=abs(s)>1000?0:(1-a)*(1-b),B=abs(t)>1000?0:a*(1-b)
   const C=abs(p)>1000?0:(1-a)*b,D=abs(q)>1000?0:a*b
   const w=A+B+C+D
   if(w<.2)return -10000
   const h=(A*s+B*t+C*p+D*q)/w
   return positive?h-z:z-h
 }
 const d=(1-b)*((1-a)*s+a*t)+b*((1-a)*p+a*q)
 return positive?d-z:z-d
}
export function contactField(data){
 let depth=null,prev=''
 const {head,style,points:P}=data
 const bump=new Float32Array(P.length)
 const finish=contactBends(data)
 function build(S,sig){
   // The caller advances its support epoch on a sculpt or registration.
   if(depth&&prev===sig)return
   prev=sig
   depth??=[plane(DZ,DY),plane(DX,DZ),plane(DX,DY)]
   const [X,Y,Z]=depth,p=S.shape,I=S.conn
   X.clear();Y.clear();Z.clear()
   for(let i=0;i<I.length;i+=3){
    const a=3*I[i],b=3*I[i+1],c=3*I[i+2]
    const y=p[a+1]+BY,v=p[b+1]+BY,q=p[c+1]+BY
    if(y<0&&v<0&&q<0)continue
    const x=p[a]+BX,u=p[b]+BX,r=p[c]+BX
    const z=p[a+2]+BZ,w=p[b+2]+BZ,t=p[c+2]+BZ
    splat(Z,x,y,z,u,v,w,r,q,t)
    splat(X,z,y,x,w,v,u,t,q,r)
    if(y>BY+6||v>BY+6||q>BY+6)splat(Y,x,z,y,u,w,v,r,t,q)
   }
 }
 return (d,skin,signature,final=false,rolls=0)=>{
  build(skin,signature)
  const [X,Y,Z]=depth
  if(final==='bend'||final==='shoulder')return finish?.(d,skin,signature,
     (x,y,z)=>gap(Z,x+BX,y+BY,z+BZ,true),final==='shoulder',rolls)
  const short=head.kind===1
  const curtain=head.kind>=2
  let pin=head.cap,touched=0
  for(let ix=0;ix<style.length;ix+=7){
    const n=style[ix],start=pin,stop=pin+=n
    const tie=data.zones?.[ix/7]===3?start+Math.round(data.joins[ix/7]*(n-1)/65535):-1
    for(let pass=0;pass<2;pass++){
      let total=0
      for(let i=start+1;i<stop;i++){
        const j=3*i
        bump[j]=bump[j+1]=bump[j+2]=0
        if(i===tie)continue
        const x=P[j]*.01+d[j]+BX,y=P[j+1]*.01+d[j+1]+BY,z=P[j+2]*.01+d[j+2]+BZ
        if(x<1||x>=DX-1||y<2||y>=DY-1||z<1||z>=DZ-1)continue
        const weight=smooth(.0,.23,(i-start)/(n-1))
        const near=(pass?.17+.31*weight:(short?.31:.78)*weight+.085)
          +(curtain&&n>=18?.64*weight*smooth(-100,-39,y-BY)*smooth(47,20,y-BY):0.)
        const back=z<BZ-78,side=x>BX
        // The helix is thin and its axis can be almost tangent to the
        // strand. For long locks arriving from above it, route the lock
        // over the continuous outside surface. Check the span between
        // control points as well, so an ear cannot poke through mid-span.
        if(curtain&&n>=18&&abs(x-BX)>55&&y<BY+26&&y>BY-71&&z<BZ+18&&z>BZ-112){
          const around=smooth(-110,-91,z-BZ)*smooth(18,-12,z-BZ)
          const arc=around*smooth(-68,-47,y-BY)*smooth(24,7,y-BY)*smooth(.03,.23,(i-start)/(n-1))
          if(arc>.001){
           let outward=gap(X,z,y,x,side)+1.92
           // Leave room for tangential motion relative to the sharp
           // rim. At the cheek use a smaller swept margin.
           const e=1.+smooth(-23,-53,z-BZ)*1.21
           for(let step=-e;step<e+.001;step+=e*2){
            outward=max(outward,gap(X,z+step,y,x,side)+.95,gap(X,z,y+step,x,side)+.95)
           }
           for(let k=-3;k<4;k+=6){
            if(k===-3&&i===start+1||k===3&&i===stop-1)continue
            const X2=P[j+k]*.01+d[j+k]+BX,Y2=P[j+k+1]*.01+d[j+k+1]+BY,Z2=P[j+k+2]*.01+d[j+k+2]+BZ
            if(abs(X2-x)>42||abs(Y2-y)>42||abs(Z2-z)>42)continue
            const h=gap(X,.5*(z+Z2),.5*(y+Y2),.5*(x+X2),side)+.98
            outward=max(outward,h)
           }
           if(outward>0){
            bump[j]=(side?1:-1)*min(12.6,outward)*arc
            total++
            if(arc>.68)continue
           }
          }
        }
        if(!curtain&&!short&&Math.abs(x-BX)>62&&z>BZ-104&&z<BZ-48&&y>BY-46&&y<BY+20&&weight>.3){
          // A cropped return can hook around the folded rim. Check the
          // projected outside of the ear before picking the shortest axis.
          const w=smooth(62.,78.,abs(x-BX))*smooth(20.,8.,y-BY)*weight
          const h=max(gap(X,z,y,x,side),gap(X,z+1.,y,x,side),gap(X,z-1.,y,x,side))
          const lift=w*min(8.6,h+1.38)
          if(lift>0){bump[j]=(side?1:-1)*lift;total++}
        }
        const a=gap(Z,x,y,z,!back)+near
        if(a<=0)continue
        const b=gap(X,z,y,x,side)+near
        if(b<=0)continue
        const c=y<BY+14?1000:gap(Y,x,z,y,true)+near
        if(c<=0)continue
        const f=min(a,b,c)
        const radius=min(4.7,1.+.405*f)
        const wx=max(0.,1.-(b-f)/radius),wz=max(0.,1.-(a-f)/radius),wy=max(0.,1.-(c-f)/radius)
        const scale=min(f,16.)/sqrt(wx*wx+wy*wy+wz*wz)
        bump[j]=(side?1:-1)*max(abs(bump[j]),scale*wx)
        bump[j+1]=scale*wy
        bump[j+2]=(back?-1:1)*scale*wz
        total++
      }
      if(total===0)break
      // If the ear lifts the bend preceding a short, free tip, carry the
      // tip with the bend. Letting it hook back under the helix creates
      // an abrupt turn even when both endpoints clear the skin.
      if(!short&&!curtain&&n<=17){
        const last=3*(stop-1)
        const a=P[last]*.01+d[last]
        // The helix can catch the bend two samples before the tip.
        // Carry the remaining short span out of its crease together.
        for(let j=last-6;j<=last-3;j+=3){
          if(bump[j]*a<=0)continue
          const y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
          if(y< -54||y>16||z< -105||z> -52)continue
          const w=smooth(64,76,abs(a))*smooth(0,3.8,abs(bump[j]))*.91
          if(abs(bump[j+3])<abs(w*bump[j]))bump[j+3]=w*bump[j]
        }
        const wobble=bump[last-3]
        const h=P[last+1]*.01+d[last+1],z=P[last+2]*.01+d[last+2]
        if(wobble*a>0&&abs(a)>63&&h>-59&&h<18&&z>-112&&z<-41){
          const offset=smooth(62.,76.,abs(a))*.89*wobble
          if(abs(offset)>abs(bump[last]))bump[last]=offset
        }
      }
      if(!pass)touched+=total
      const w=pass?.068:.25
      for(let i=start+1;i<stop;i++){
        if(i===tie)continue
        const j=i*3
        for(let v=j;v<=j+2;v++){
          const av=((i===start+1?0:bump[v-3])+(i+1===stop?bump[v]:bump[v+3]))*.5
          d[v]+=bump[v]*(1.-w)+av*w
        }
      }
    }
  }
  if(final&&finish)finish(d,skin,signature,(x,y,z)=>gap(Z,x+BX,y+BY,z+BZ,true),false,rolls)
  return touched
 }
}
