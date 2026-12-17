import {smooth as S}from '../rig.js'
import {shirtGeometry}from '../wardrobe.js'
const {abs,atan2,sin,cos,max,sqrt}=Math
// A short, rolled bob needs an uninterrupted backing behind the ear.
// Order the real rear locks at mid-length before combing. Spread the
// underlayer over the nape and roll the broken upper layers into it.
const charts=new WeakMap()
function chart(data){
 if(charts.has(data))return charts.get(data)
 const {style,head,points:P,zones,clusters}=data
 let p=head.cap
 const back=[],front=[]
 for(let k=0;k<style.length;k+=7){
   const n=style[k],a=p,id=k/7
   p+=n
   if(n!==30)continue
   const j=(a+16)*3,phi=atan2(P[j],-7400-P[j+2])
   const r=clusters[id]*2.607
   const row={id,a,r,phi,s:Math.sign(phi)}
   if(zones[id]===2)back.push(row)
   else front.push(row)
 }
 back.sort((x,y)=>x.phi-y.phi)
 for(let i=0;i<back.length;i++)back[i].at=2*(i+.5)/back.length-1
 const result=back.concat(front)
 charts.set(data,result)
 return result
}
export function shortCurl(data,c,d){
 if(data.head.kind!==2)return
 const power=S(-.02,-.49,c.hairLength||0)
 if(!power)return
 const P=data.points
 const roll=c.barrel||0,side=c.sideVolume||0,depth=c.backVolume||0,fit=c.hairFit||0
 const body=c.blowout||0,flip=c.tipTurn||0
 for(const {a,id,phi,r,s,at}of chart(data)){
   const u=.6*sin(r)+.4*cos(r*1.831),v=cos(1.277*r),f=sin(2.471*r)
   const lining=S(.43,-.57,u)
   const tilt=.53*v+.48*cos(2.77*phi)
   for(let m=8;m<30;m++){
     const j=(a+m)*3,t=m/29
     const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
     const lower=S(7,-83,y),tips=S(.61,.98,t)
     const amp=S(86,17,y)*S(.24,.59,t)*power
     if(!amp)continue
     const phase=y*(.065+.005*v)+phi*3.99+.36*v+.91*tilt
     const wave=sin(phase)
     const shelf=S(-9.,-81.,y)*S(-122.,-81.,y)
     const drift=S(28.,-23.,y)*S(-104.,-57.,y)
     const curl=(.74+.28*f)*roll
     if(at!==undefined){
       // Respect the ear rim above the jaw, then bring the ends in.
       const rim=S(.35,.94,abs(at))
       const reach=89+10.4*body+9.2*side-7.*fit
       const ring=reach-33.1*lower+3.3*u+(.84-lining*.48)*(8.*wave*roll+4.7*tilt)
       const xx=ring*at+4.2*v+f*2.6+3.4*wave
       const depthFactor=sqrt(max(0,1.-.948*at*at))
       const shell=102.+7.*body+10.4*depth-9*fit-29.*lower+4.2*v+(6.+5.1*roll)*u
       const zz=-80.-depthFactor*shell-5.*wave-4.8*f+9.3*tips*rim
       const w=amp*(.56+.35*lining+.07*lower)
       d[j]+=w*(xx-x)
       d[j+2]+=w*(zz-z)
       d[j+1]+=amp*tips*(-6.7*lining+7.1*v-4.1*rim+3.1*tilt-5.3*wave)
     }else{
       const grip=amp*lower*S(46.,88.,abs(x))
       d[j]-=s*grip*(19.9-4.3*flip+3.7*u)
       d[j+2]+=grip*(7.*v-4.2*wave-3.7)
       d[j+1]+=amp*tips*(9.*u-6.2*v+2.6*cos(5.*phi))
     }
     // Short S-curl, with the upper layer separated from the long lining.
     const rad=S(32,92,abs(x))
     const flair=cos(phase-.27*phi)
     const tuck=lower*(6.+6.6*shelf+3.6*tilt)
     const crest=sin(y*.078+4.61*abs(phi)+2.13*tilt+2.*s)
     d[j]+=s*amp*rad*(-tuck+curl*(4.4*wave+7.4*crest*drift))
     d[j+1]+=amp*tips*rad*(5.6*crest+5.1*u+4.8*shelf)
     d[j+2]+=amp*rad*curl*(8.5*flair+5.2*f)
   }
 }
}

// The lower lining passes over the moving neck. Approximate its posterior
// support function at six heights, independently on each side. Sample the
// fitted skin, not the reference head or a constant collar diameter. Keep
// this extra clearance below the ear, away from the short front fringe.
let restShirt
function collarDrop(vol){
 if(!restShirt){
   const shirt=shirtGeometry()
   restShirt=shirt.attributes.position.array.slice()
   shirt.dispose()
 }
 const p=restShirt.slice()
 let high=Infinity
 for(let j=0;j<p.length;j+=3){
   if(vol?.posterior||vol?.body)vol.add(p[j],p[j+1],p[j+2],p,j)
   if(p[j+2]<-94)high=Math.min(high,-p[j+1])
 }
 return high
}
export function clearNape(data,skin,c,d){
 if(data.head.kind!==2||!(c.hairLength<-.02))return
 const ease=S(-.02,-.49,c.hairLength)
 const {head,style,zones,points:P}=data,Q=skin.shape
 const collar=collarDrop(skin.volume)
 const N=21,bands=6,rays=2*N,ring=new Float32Array(bands*rays)
 const nx=[],nz=[]
 for(let i=0;i<N;i++){
   const u=i*Math.PI*.5/(N-1);nx.push(sin(u));nz.push(cos(u))
 }
 for(let k=0;k<Q.length;k+=3){
   const x=Q[k],y=-Q[k+1],z=-Q[k+2]
   if(y<63||y>146||z<56||abs(x)>89)continue
   const row=Math.min(bands-1,max(0,Math.round((y-69)/14)))
   for(let i=0;i<N;i++){
     const pos=row*rays+i,Z=(z-88)*nz[i],X=x*nx[i]
     ring[pos]=max(ring[pos],Z+X);ring[pos+N]=max(ring[pos+N],Z-X)
   }
 }
 function radius(b,j,t){return ring[b*rays+j]*(1-t)+ring[b*rays+j+1]*t}
 let start=head.cap
 for(let k=0;k<style.length;k+=7){
   const n=style[k],a=start
   start+=n
   if(n!==30||zones[k/7]!==2)continue
   // Graduate the lower half instead of cutting every tip on one plane.
   // Leave room for the collar to stay still while the head turns.
   const phase=data.clusters[k/7]*2.607
   const limit=collar-11.+2.9*sin(phase)-1.7*cos(phase*1.831)
   let longest=0
   for(let h=14;h<n;h++){
     const j=3*(a+h)+1
     longest=max(longest,-(P[j]*.01+d[j]))
   }
   const excess=longest-limit
   const shorten=ease*S(-12.,-5.,excess)*.5*(excess+sqrt(excess*excess+11.))
   if(shorten>0)for(let h=14;h<n;h++)d[(a+h)*3+1]+=shorten*S(.46,1.,h/(n-1))
   for(let h=11;h<n;h++){
     const j=3*(a+h),y=-(P[j+1]*.01+d[j+1])
     if(y<59)continue
     const x=P[j]*.01+d[j],z=-P[j+2]*.01-d[j+2]
     if(z<66||abs(x)>78)continue
     const X=abs(x),Z=max(0,z-88),dist=sqrt(X*X+Z*Z)
     if(dist<1e-4)continue
     const arc=atan2(X,Z)*2/Math.PI*(N-1)
     const u=Math.min(N-2,Math.floor(arc)),f=arc-u,i=x>=0?u:u+N
     const band=Math.min(bands-1,max(0,(y-69)/14))
     const b=Math.min(bands-2,Math.floor(band)),v=band-b
     const limit=(1.-v)*radius(b,i,f)+v*radius(b+1,i,f)
     const gap=limit+4.8-dist
     if(gap<=-6)continue
     const push=ease*S(59,94,y)*S(66,86,z)*S(-6,-2,gap)*Math.min(18,.5*(gap+sqrt(gap*gap+1.5)))
     d[j]+=x*push/dist
     d[j+2]-=Z*push/dist
   }
 }
}
