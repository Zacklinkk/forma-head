// Robust check of the colour change at the top of the head. A part mask
// can assign the background immediately above a closely shaved scalp to hair.
// Manual exclusion still wins, even when the image contains a strong edge.
import {clamp,smooth}from '../rig.js'
const {abs,hypot,cos,sin,max,min}=Math
export function quantile(xs,q=.5,def=0){
 if(!xs.length)return def
 const sorted=xs.slice().sort((a,b)=>a-b)
 return sorted[Math.floor((sorted.length-1)*q)]
}
const lum=c=>.26*c[0]+.63*c[1]+.11*c[2]
const chroma=c=>(c[0]-c[2])/max(38,lum(c))
const difference=(a,b)=>Math.sqrt(.28*(a[0]-b[0])**2+.57*(a[1]-b[1])**2+.15*(a[2]-b[2])**2)
const middle=cs=>[0,1,2].map(k=>quantile(cs.map(c=>c[k])))
function atRay(photo,dir,skin){
 const a=dir*Math.PI/180,x=sin(a),y=cos(a),sigma=max(1.,1.2/photo.s)
 const xy=(d,t=0)=>photo.pixel(x*d+y*t,y*d-x*t-7)
 const sample=d=>{
   const mix=[0,0,0]
   for(let i=-1;i<=1;i++){
     const q=photo.color(...xy(d,i*sigma))
     for(let k=0;k<3;k++)mix[k]+=q[k]/3
   }
   return mix
 }
 let end=0,inner=0,limit=169,seen=0,covered=0,hat=0
 for(let i=42;i<=169;i++){
   const [u,v]=xy(i)
   if(u<1||u>=photo.w-1||v<1||v>=photo.h-1){limit=i;break}
   const kind=photo.region(u,v)
   if(kind===6)return
   if(kind===4||kind===5)hat++
   if(kind===1||kind===2||kind===3){
    end=i;seen++
    if(kind===1)covered++
    if(kind===3||kind===2)inner=i
   }
 }
 if(hat>4||seen<27||end<69)return
 const Y=lum(skin),C=chroma(skin)
 let best=0,picked=null
 for(let i=max(68,end-29);i<=min(145,end+8,limit-3*sigma);i++){
   const a=sample(i-sigma*1.64),b=sample(i+sigma*1.64)
   const in0=sample(i-7*sigma),out0=sample(min(limit-2,i+9*sigma))
   const next=sample(min(limit-1,max(i+11*sigma,end+4*sigma)))
   const norm=difference(a,b)/max(28,Y),pre=lum(a)/max(36,Y)
   const skinLike=smooth(.38,.74,pre)*smooth(.59,.16,abs(chroma(a)-C))
   const follow=smooth(.44,.74,lum(in0)/max(36,Y))*smooth(.56,.17,abs(chroma(in0)-C))
   const bg=(difference(b,next)+difference(out0,next))/max(47,Y)
   const conf=skinLike*follow*smooth(.52,.13,bg)*smooth(.103,.36,norm)
   const score=conf*min(1.5,norm)/(1+((i-end)/29)**2)
   if(score>best){best=score;picked={d:i,conf,contrast:norm,skin:pre}}
 }
 // A bright outer edge can be the highlight of grey, sandy or backlit hair.
 // Require a continuous path *inside* it. Hair mistakenly labelled just
 // beyond the edge (dark backgrounds) is a different case.
 if(picked){
   let n=0,block=0
   for(let d of [2.2,4.5,7.8,10.5])for(let side of [-1,0,1]){
     const m=photo.region(...xy(picked.d-d,side*sigma))
     if(m===2||m===3)n++
     if(m===1||m===4||m===5||m===6)block++
   }
   picked.interior=n>=9&&block<=2&&picked.d<=inner+5
 }
 const stripes=[]
 for(let i=63;i<end-2;i+=1.5){
   const c=sample(i)
   if(lum(c)>.6*Y&&abs(chroma(c)-C)<.37)stripes.push(i)
 }
 if(end>=limit-1&&(!picked||picked.d>limit-4*sigma||picked.conf<.4))return
 return {dir,end,inner,covered,picked,visible:quantile(stripes,.96)}
}
export function scalpReading(photo){
 if(!photo?.map||!photo.rgb)return null
 const colors=[]
 for(let x=-16;x<=16;x+=2)for(let y=24;y<=41;y+=2){
   const [u,v]=photo.pixel(x,y)
   if(photo.region(u,v)===3)colors.push(photo.color(u,v))
 }
 if(colors.length<25)return null
 const skin=middle(colors)
 const rays=[]
 for(let i=-78;i<=78;i+=2){
   const q=atRay(photo,i,skin)
   if(q)rays.push(q)
 }
 const middleRays=rays.filter(r=>abs(r.dir)<37)
 const reliable=middleRays.filter(r=>r.picked?.interior&&r.picked?.conf>.57&&r.picked?.d<=129)
 const ratio=reliable.length/max(1,middleRays.length)
 const v=quantile(middleRays.map(q=>q.visible))
 const rim=quantile(middleRays.map(q=>q.end))
 const occluded=quantile(middleRays.map(q=>q.covered))
 const apex=quantile(reliable.map(q=>q.picked.d))
 const continuity=quantile(middleRays.map(q=>q.visible/max(q.end,1)))
 const edge=quantile(middleRays.map(q=>q.inner))
 const bare=middleRays.length>=17&&v>77&&((ratio>.57&&occluded<35&&apex>=83)||(occluded<5&&continuity>.87&&edge>85&&rim<128))
 const sideHair=rays.filter(q=>abs(q.dir)>40&&q.covered>=12).length
 const sparse=!bare&&edge>83&&sideHair>=6&&middleRays.length>=18&&rim>=86&&rim<=135&&v>82&&continuity>.77&&occluded<38
 const state=bare?'bare':sparse?'sparse':middleRays.length>=18?'covered':'unknown'
 return {state,rays,skin,edge,apex,visible:v,continuity,rim,ratio,occluded}
}
// Map only confirmed bare edges to the fit camera's radial coordinates.
// Exposed skin always needs neighbouring directions that corroborate it.
export function verifiedRim(im,line,scan){
 const sc=im.scalp??im.appearance?.scalp
 if(sc?.state!=='bare'||!im.plane||Math.abs(line.L.yaw)>24)return
 const L=line.L,seen=new Map(),r=scan.length
 for(const q of sc.rays){
   const a=q.dir*Math.PI/180,measure=q.picked
   if(!measure?.interior||measure.conf<.4||Math.abs(q.dir)>71)continue
   const [x,y]=im.plane.pixel(Math.sin(a)*measure.d,Math.cos(a)*measure.d-7)
   const dx=x-L.ox,dy=y-L.oy
   const k=(r+Math.round((Math.atan2(dx,-dy)-L.roll)*r/(Math.PI*2)))%r
   const m=scan[k],d=(dx*L.dx[k]+dy*L.dy[k])
   if(!m?.fit||!['hair','unknown','skin'].includes(m.kind)||Math.abs(d-line.radius[k])>24*L.mag)continue
   if(!seen.has(k)||seen.get(k).confidence<measure.conf)seen.set(k,{d,confidence:measure.conf})
 }
 for(const [k,v]of seen){
   let s=0
   for(let t of [-2,-1,1,2]){
     const other=seen.get((k+r+t)%r)
     if(other&&abs(v.d-other.d)<L.mag*7)s++
   }
   if(s<2)continue
   const m=scan[k]
   if(m.kind==='skin'&&Math.abs(m.distance)<3)continue
   m.kind='skin';m.verified=true;m.weight=.71*v.confidence
   m.target=[L.ox+L.dx[k]*v.d,L.oy+L.dy[k]*v.d]
   m.distance=(v.d-line.radius[k])/L.mag
 }
}

