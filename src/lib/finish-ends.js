import {smooth as S,clamp}from '../rig.js'
import {materialWidth}from './fringe-chart.js'
const {sin,cos,abs,round,floor,max}=Math
// Group in the undisturbed chart, not by world position in a particular pose.
// A cut across the ends of a lock contracts before it separates into wisps.
// Both shoulders use the same operation and have different windings.
const cache=new WeakMap()
function fringes(data){
 if(cache.has(data))return cache.get(data)
 const {head,style,zones,points:P,clusters,joins}=data
 const bob=head.kind===2
 let i=head.cap
 const sections=new Map(),free=[]
 for(let k=0;k<style.length;k+=7){
   const id=k/7,n=style[k],a=i
   i+=n
   if(n<20)continue
   const tie=zones[id]===3
   const off=tie?round(joins[id]*(n-1)/65535):0
   const f=clusters[id]*3.486
   const mid=3*(a+round((n+off)*.5))
   const side=P[mid]<0?-1:1
   const detail={s:side,a,n,id,off,f}
   if(n===21||n===23||n===27){free.push(detail);continue}
   if(!tie&&n!==(bob?30:40))continue
   const front=zones[id]===1
   // Sort by the path as it leaves the lateral arc. This remains fixed as
   // the shoulder is turned, and as the artist combs a lock.
   const j=3*(a+round(n*(tie?.79:.58)))
   const x=.01*P[j],z=.01*P[j+2],u=.01*P[j+1],r=.56*sin(f)+.44*cos(1.89*f)
   const score=front?(.79*z-.42*abs(x)+.086*u+4.87*r):x+.23*(z+110)*(side*.69)+4.6*r
   const key=tie?'tail':front?'face'+side:'back'
   if(!sections.has(key))sections.set(key,[])
   sections.get(key).push({...detail,score,front,tie})
 }
 const result=[]
 for(const [key,a]of sections){
   a.sort((x,y)=>x.score-y.score)
   const count=key==='tail'?21:key==='back'?(bob?24:31):bob?7:9
   let j=0,x=-1.
   for(let i=0;i<count;i++){
     const next=i===count-1?1.:(i+1+.19*sin(i*3.741))*2/count-1
     const m=round((next+1)*.5*a.length)
     const group=a.slice(j,m)
     if(group.length)result.push({group,rank:(x+next)/2,i,key})
     j=m;x=next
   }
 }
 const out={result,free}
 cache.set(data,out)
 return out
}
export function finishEnds(data,c,d){
 const {head,style,points:P}=data
 if((head.kind||0)<2)return
 const bob=head.kind===2,tied=head.kind>=4
 const {result,free}=fringes(data)
 const roll=c.barrel||0,body=c.blowout||0
 const veil=c.faceVeil||0,curl=c.hemTurn||0,wide=c.sideVolume||0
 const sep=c.separation||0,layers=c.layers||0,turn=c.tipTurn||0
 const power=clamp(.86*abs(body)+.36*abs(roll)+.21*abs(sep))
 const pace=1.-.33*(c.waveSpace||0)
 const blink=c.disorder||0
 const q=new Float64Array(160)
 for(const {group,rank,i}of result){
   const {n,off,front,tie,s}=group[0],n0=n-off-1
   const shadow=front?3.7*s:tie?-2.37:1.19
   const phi=i*2.464+shadow
   const u=sin(phi*1.643),v=cos(phi),r=.59*sin(phi*.764)+.41*cos(phi*1.776)
   const amount=(.81+.16*sin(phi*1.29))
   const high=i%3===1
   const start=off+max(1,floor(n0*(tie?.045:bob?.31:.345)))
   q.fill(0)
   for(const l of group){
     const a=l.a*3
     for(let b=3*start;b<3*n;b++)q[b]+=P[a+b]*.01+d[a+b]
   }
   for(let b=3*start;b<3*n;b++)q[b]/=group.length
   const clump=.61+.24*sep+.068*u
   for(const l of group){
     const {a,id,f}=l
     const g=.61*sin(f)+.39*cos(f*2.31),h=cos(f*1.68),fine=S(7,15,style[id*7+2])
     const fly=clamp(.54+.59*g+.29*h+.37*fine-.39*u)
     const together=clamp(clump+.134*g-.087*fly-.082*blink,.29,.95)
     for(let m=start;m<n;m++){
       const b=3*m,j=3*a+b,t=(m-off)/n0
       const enter=tie?S(.06,.57,t):S(bob?.34:.38,bob?.76:.779,t)
       if(!enter)continue
       const tip=S(.68,1.,t)
       const aim=power*enter
       const weight=aim*together*(1.-.27*tip*fly)
       let x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
       const p=phi*.73+u*1.61+.27*g
       const wave=(t-(tie?.05:.44))*(bob?11.6:tie?8.4:13.8)*pace+p
       const spin=sin(wave+.27*cos(1.32*wave)),cross=cos(wave+.74)
       const release=fly*(.43+.57*fine)
       const split=front&&!bob?S(.386,.798,t):0
       const inner=.5+.5*cos(f*1.591)
       const follow=clamp(.674+.10*sep+.22*inner-.82*S(.32,.94,release))
       const cover=weight*(.89+.087*tip)
       const gather=cover*(tie?.562:1.)+(1.-cover)*split*power*follow*(.911-.14*tip)
       let X=q[b],Y=q[b+1],Z=q[b+2]
       if(tie){
         const span=28.+25.*(c.tailBloom||0)
         const strand=sin(rank*5.+.34*r+.5)
         const fan=S(.18,.94,t)
         X+=span*(.64*u+.78*spin+.65*rank)+tip*14.*h
         Y+=t*(43.*r+27.*v+13.*h)-16.*tip
         Z+=span*(.62*cross+.58*v+.18*g)
         // The tail swings around the tie in a broad changing S. Do not
         // gather the entire fall into one vertical bundle at the end.
         const amp=head.kind===4?1.:.77
         const swing=sin(t*7.8+1.8+strand*.76)
         d[j]+=aim*amp*(13.7*sin(6.88*t+.88*u-.45)+6.*v*fan+9.2*strand*tip)
         d[j+1]+=aim*(tip*(13.*r+8.2*g)+amp*fan*8.*u)
         d[j+2]+=aim*amp*(14.6*swing+13.*v*fan-27.8*tip)
         if(head.kind===4){
           // Keep an airy opening below a high tie, then let the fall
           // lengthen under its own weight and turn around the shoulder.
           const rise=S(.04,.27,t)*S(.54,.21,t),extend=S(.23,.95,t)
           const length=clamp(.72+.34*(c.hairLength||0))
           d[j+1]+=power*(-rise*5.4-extend*length*(44.+8.*strand+7.*h))
           d[j+2]+=power*(-rise*3.+extend*(7.*u+6.3)*fan)
           d[j]+=power*extend*(12.6*sin(5.2*t+.3*strand)+7.*v)
         }
       }else if(bob){
         const side=l.s
         const reach=S(.34,.77,t)
         const waveSize=(4.8+roll*7.6)*amount
         const arc=front?1.:S(15.,71.,abs(X))
         const drop=high?11.+8.4*layers:-6.6
         X+=side*arc*(spin*waveSize+u*5.-reach*tip*(10.7+8.6*roll-6.2*turn))
         Y+=reach*(drop+6.8*r+8.6*v+5.6*h)-tip*(2.+7.3*roll)
         Z+=waveSize*cross*(front?1.2:.79)+4.9*v+(front?4.:5.6*tip)
       }else{
         const near=S(.45,.78,t),swing=S(.66,.992,t)
         const lilt=.78+.19*v+.16*h
         const W=(9.6+12.4*roll+4.*sep)*amount
         const end=swing*(.6+.4*near)
         if(front){
           // A section can fall in front of the collar, continue across
           // the shoulder, or flick back. Its neighbours stay on the same
           // side of the garment and follow a matching tangent.
           const gap=40.+10.8*body+6.1*wide
           const at=89.-rank*gap+7.6*u+6.4*v+5.8*wide
           const out=S(.54,.74,t),flick=S(.81,.971,t)
           const sweep=sin((t-.48)*(13.8+3.74*r)*pace+shadow*.23+.62*u-.75)
           const swing=(1.-.61*abs(curl))*(W*(.69*spin+.96*sweep)+7.4*r)
           const flip=flick*(16.*turn+13.2*curl+6.1*g+17.4*u)
           // The whole fan traces an S. Near the tips it breaks into
           // separate ribbons of unequal lengths and clear negative space.
           X+=(s*at-X)*near*.83
           X+=s*(swing+7.6*cross*v+flip+end*(3.8*h-6.7))
           Z+=W*(cross*.71+.61*sweep)+11.3*r+end*(9.4*g-4.1*v)-4.*out
           const stagger=(high?17.+23.*layers:-16.)+r*22.+14.*u+6.5*g
           Y+=out*(stagger-18.4)+11.4*near*spin
         }else{
           const band=104.+11.*body+6.2*wide
           const target=band*rank+W*(spin*.87+v*.43)
           const hold=near*(.83-.23*abs(rank))
           X+=(target-X)*hold+W*.44*spin+8.4*r
           Y+=near*(23.7*r+8.3*h+u*18.1+(high?13.+9.7*layers:-9.7))
           Z+=W*(cross*.71+.46*r)-4.6*g
         }
         Y+=near*(1.-lilt)*4.
       }
       d[j]+=gather*(X-x)
       d[j+1]+=gather*(Y-y)*.81
       d[j+2]+=gather*(Z-z)
     }
   }
 }
 // Down-comb the short fringe on a tied cut by its root order. A small
 // number of adjoining families is easy to mistake for two solid tufts.
 if(tied&&c.curtain>0){
   const bangs=[]
   for(const {a,n,f,id}of free){
     const j=3*(a+n-1),x=P[j]*.01+d[j]
     if(n!==23||abs(x)>54||P[j+1]*.01+d[j+1]<-12||P[j+2]*.01+d[j+2]<1)continue
     bangs.push([.82*x+.18*P[3*a]*.01+3.4*sin(f),a,n,f,id])
   }
   bangs.sort((x,y)=>x[0]-y[0])
   for(let k=0;k<bangs.length;k++){
     const [,a,n,f,id]=bangs[k],u=sin(f),v=cos(f*.867)
     const rank=2*(k+.5)/bangs.length-1
     const tip=43.2*rank+2.8*sin(14*rank)+2.1*u+6.7*(c.parting||0)
     for(let m=2;m<n;m++){
       const t=m/(n-1),j=3*(a+m)
       const turn=sin(5.35*t+.66*v+2.4*rank)
       const x=tip*(.89+.11*t)+4.9*turn+1.7*v
       const w=S(.16,.83,t)
       d[j]+=.92*w*(x-P[j]*.01-d[j])
       d[j+1]+=w*(8.9*rank*rank-4.5+2.5*u)
       d[j+2]+=S(.12,.56,t)*(4.4+3.1*turn-4.2*w+1.9*v)
     }
   }
 }
 // Exceptionally fine, unbound pieces in front of the ear. Use adjacent
 // guide families so a wisp has a visible root and a tapered free tip.
 for(const l of free){
    const {a,n,id,f}=l
    const j0=a*3,x0=materialWidth(head.kind,id,P[j0]*.01)
    const end=3*(a+n-1)
    if(P[end+1]*.01+d[end+1]>(n===21?35:tied?1:-7))continue
    const s=x0===0?l.s:x0<0?-1:1
    if(l.s!==s)continue
    const r=sin(f*1.28),u=cos(1.93*f),v=cos(.51*f)
    const choice=sin(f*.426)*4157.381
    const select=choice-floor(choice)
    const pick=S(select-.13,select+.13,(tied?.69:.24)*max(0,veil)*(n===21?.72:1))
    if(!pick)continue
    const side=S(2,20,abs(x0))*S(67,53,abs(x0))
    const w=pick*side*clamp(.98+.27*veil-.085*u)
    if(!w)continue
    const wisp=sin(f*1.77),wind=.71*r+.29*v
    const drop=-55.-22.*u-17.*v-31.*(c.frameLength||0)-(n===27?64:0)
    const narrow=clamp(.48+.39*u+.29*r)
    const run=max(0,veil)*.59+.37*narrow
    for(let m=1;m<n;m++){
       const j=3*(a+m),t=m/(n-1)
       const ease=w*S(.016,.41,t)
       if(!ease)continue
       const u0=(t-.36)/.64,p=8.42*t+.76+1.61*wind
       const swing=sin(p)+.22*cos(1.8*p)
       const X=58.+4.1*r+3.2*v-14.2*S(.43,.16,t)-run*(4.1+6.7*cos(4.*t-1.4))
                     +swing*(5.7+3.2*roll)+1.9*wisp+6.4*S(.42,.77,t)
       const Y=42.-(42.-drop)*u0+4.7*wisp
       const Z=8.7+run*8.7-abs(swing)*2.7+5.9*r+4.8*v-9.2*S(.42,.76,t)
       d[j]+=ease*(s*X-P[j]*.01-d[j])
       d[j+1]+=ease*(Y-P[j+1]*.01-d[j+1])
       d[j+2]+=ease*(Z-P[j+2]*.01-d[j+2])
    }
 }
}
