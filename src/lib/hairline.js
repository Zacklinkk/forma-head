// Evaluate new roots on actual dermal triangles. We intersect meridians in
// an ellipsoidal frame, but neither an ellipse nor a cap is the support surface.
import {smooth,clamp}from '../rig.js'
const {PI,sin,cos,abs,sqrt,atan2,exp}=Math,DEG=180/PI
const maps=new WeakMap()
export const edgeKeys=['frontEdge','cornerEdge','centerPeak','sideburns','napeEdge']
function atlas(skin){
 if(maps.has(skin))return maps.get(skin)
 const W=216,H=96,r=skin.rest,F=skin.conn
 const grid=Array.from({length:W*H},()=>[]),V=new Float32Array(r.length)
 const U=new Float32Array(skin.n),Y=U.slice()
 for(let i=0,j=0;i<skin.n;i++,j+=3){
   if(r[j+1]<-131){Y[i]=-1;continue}
   const x=V[j]=r[j]/73,y=V[j+1]=(r[j+1]-12)/97,z=V[j+2]=(r[j+2]+74)/102
   U[i]=W*(atan2(x,z)/(PI*2)+.5)
   Y[i]=H*(atan2(y,sqrt(x*x+z*z))/PI+.5)
 }
 for(let i=0;i<F.length;i+=3){
  const a=F[i],b=F[i+1],c=F[i+2]
  let A=U[a],B=U[b],C=U[c]
  let low=Math.min(Y[a],Y[b],Y[c]),high=Math.max(Y[a],Y[b],Y[c])
  if(low<0||low>94||high<1)continue
  if(Math.max(A,B,C)-Math.min(A,B,C)>W*.5){
   if(A<W*.5)A+=W;if(B<W*.5)B+=W;if(C<W*.5)C+=W
  }
  const l=Math.floor(Math.min(A,B,C)-.16),h=Math.floor(Math.max(A,B,C)+.16)
  for(let y=Math.floor(low-.16);y<=Math.min(H-1,Math.floor(high+.16));y++)
   for(let x=l;x<=h;x++)grid[(x+W)%W+y*W].push(i)
 }
 const result={sample(a,b,prior,x,out){
  const K=Math.floor(W*(a/(2*PI)+.5))%W,L=Math.floor(H*(b/PI+.5))
  const list=grid[K+L*W];if(!list?.length)return false
  let cost=Infinity
  const A=sin(a)*cos(b),B=sin(b),C=cos(a)*cos(b)
  for(let k=0;k<list.length;k++){
   const j=list[k]
   const i0=3*F[j],i1=3*F[j+1],i2=3*F[j+2]
   const p=V[i0],q=V[i0+1],r=V[i0+2]
   const s=V[i1],t=V[i1+1],u=V[i1+2]
   const d=V[i2],e=V[i2+1],f=V[i2+2]
   const h=A*(t*f-u*e)+B*(u*d-s*f)+C*(s*e-t*d)
   const v=A*(e*r-f*q)+B*(f*p-d*r)+C*(d*q-e*p)
   const w=A*(q*u-r*t)+B*(r*s-p*u)+C*(p*t-q*s)
   const z=h+v+w
   if(Math.abs(z)<1e-9||h/z<-.0001||v/z<-.0001||w/z<-.0001)continue
   const radial=(p*(t*f-u*e)+q*(u*d-s*f)+r*(s*e-t*d))/z
   const error=abs(radial-prior)
   if(radial<.445||error>cost||error>.193)continue
   cost=error
   for(let k=0;k<3;k++)out[k]=(h*x[i0+k]+v*x[i1+k]+w*x[i2+k])/z
   out[3]=j;out[4]=h/z;out[5]=v/z
  }
  return cost<Infinity
 }}
 maps.set(skin,result);return result
}
export function edgeEffect(c,t){
 const F=(c.frontEdge||0)*smooth(58,29,t)*12.7
 const H=(c.cornerEdge||0)*smooth(13,39,t)*smooth(64,43,t)*13.84
 const M=-(c.centerPeak||0)*exp(-.5*(t/9.7)**2)*8.56
 const B=-(c.sideburns||0)*smooth(47,61,t)*smooth(79,71,t)*13.62
 return F+H+M+B+(c.napeEdge||0)*smooth(112,145,t)*15.4
}
export function moveEdges(data,skin,c,delta,inspect=null){
 if(!edgeKeys.some(k=>c[k]))return
 const {points:P,style,head}=data
 const A=atlas(skin),point=new Float64Array(6)
 const shift=(start,n,zone,join)=>{
   const k=3*start,x=P[k]*.01/73,y=(P[k+1]*.01-12)/97,z=(P[k+2]*.01+74)/102
   const a=atan2(x,z),b=atan2(y,sqrt(x*x+z*z)),t=DEG*abs(a)
   const h=y*97+12
   const edge=73-6*smooth(10,30,t)-21*smooth(31,49,t)-24*smooth(45,60,t)-34*smooth(56,70,t)
   const line=t<82?edge:-55-26*smooth(111,174,t)
   const strength=smooth(52,6,h-line)*smooth(-48,-11,h-line)
   let motion=clamp(edgeEffect(c,t),-17.1,17.1)*strength/99
   if(abs(motion)<.0003)return
   const length=sqrt(x*x+y*y+z*z)
   let hit=false
   for(let j=0;j<5;j++){
    if(A.sample(a,b+motion,length,skin.shape,point)){
      const dx=point[0]-P[k]*.01-delta[k],dy=point[1]-P[k+1]*.01-delta[k+1],dz=point[2]-P[k+2]*.01-delta[k+2]
      if(dx*dx+dy*dy+dz*dz<(abs(motion)*139+1.9)**2){hit=true;break}
    }
    motion*=.64
   }
   if(!hit)return
   const dx=point[0]-P[k]*.01-delta[k],dy=point[1]-P[k+1]*.01-delta[k+1],dz=point[2]-P[k+2]*.01-delta[k+2]
   if(inspect)inspect(start,point[3],a,b+motion,point[4],point[5])
   let arc=0
   for(let j=0,i=k;j<n;j++,i+=3){
    if(j){
      const u=P[i]-P[i-3],v=P[i+1]-P[i-2],w=P[i+2]-P[i-1]
      arc+=.01*sqrt(u*u+v*v+w*w)
    }
    const weight=(1.-smooth(3.,head.kind===1?43.:zone===0?61.:82.,arc))*
       (zone===3?1-smooth(.28,.91,j/((n-1)*join)):1.)
    delta[i]+=dx*weight;delta[i+1]+=dy*weight;delta[i+2]+=dz*weight
   }
 }
 let start=head.cap
 for(let off=0;off<style.length;off+=7){
   const n=style[off],j=off/7
   shift(start,n,data.zones?.[j]||0,(data.joins?.[j]||0)/65535)
   start+=n
 }
 // The sub-surface undercoat has a one-to-one mapping to the first
 // section of data. Refit it only where it nears a moved edge.
 for(let k=0;k<head.cap;k++)if(k%26<8)shift(k,1,0,0)
}

// A tied cut has only temple roots in its original face-frame group.
// When the stylist cuts a fringe, redistribute that subset on the dermal
// surface above the forehead. Record the triangle for each moving root.
export function placeForelock(skin,pins,first,root,X,level){
 if(!skin.conn||!skin.rest)return
 const a=clamp(X/53,-.81,.81),b=clamp(.838+level/95-.18*a*a,.57,1.17)
 const q=new Float64Array(6)
 if(!atlas(skin).sample(a,b,1,skin.shape,q))return
 pins?.change(first,skin.conn,q[3],q[4],q[5])
 for(let k=0;k<3;k++)root[k]=q[k]
}
