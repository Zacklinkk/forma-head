// A nose-to-chin pose is poorly conditioned for the much longer nose-to-nape
// distance. Jointly register the *visible* rim with the facial camera as a
// soft constraint. Do not take hair, manual marks or generated sides as scale.
import {clamp}from '../rig.js'
import {solveSPD}from './solver.js'
import {lens,contour,theta}from './head-surface.js'
import {at,boundaryScan}from './head-scan.js'
const {abs,hypot,min,max}=Math
export function profileScale(mesh,P,im,v,pose,base){
 if(!v.profile||!im.suggested||im.synthetic||!im.parts||Object.keys(im.headEdits||{}).length||Object.keys(im.edits||{}).length)return base
 const pin=base.point(0,-41,44)
 const n=4,m=base.mag
 let st=new Float64Array(n)
 // [shift u,v at nose; 100*log scale; 100*roll]. Units are comparable.
 function make(q){
   const c=pose.slice()
   c[2]+=q[2]*.01;c[3]+=q[3]*.01
   const [x,y]=lens(v,c).point(0,-41,44)
   c[0]+=(pin[0]+m*q[0]-x)/v.mag;c[1]+=(pin[1]+m*q[1]-y)/v.mag
   return lens(v,c)
 }
 // If the 7 facial marks imply a badly mis-scaled camera, the rear rim
 // can fall outside a narrow band around the model. Initialise with robust
 // chords from the tip of the nose to bare skin on the far side. Never use a
 // hair or clothing edge, even if it is much closer than the scalp.
 const full=contour(mesh,P,base),back=[],roof=[]
 for(let k=0;k<full.type.length;k+=2){
    const kind=full.type[k]
    if(kind!=='back'&&kind!=='top')continue
    const [x,y]=full.points[k]
    const u=x-pin[0],t=y-pin[1],D=hypot(u,t)
    if(D<133*m)continue
    const atLength=d=>at(im,pin[0]+u*d/D,pin[1]+t*d/D)
    let last=0,i=D*.70
    for(;i<D*1.26;i+=max(.8,m*.66)){
      const v=atLength(i)
      if(v===-1||v===6)break
      if(v>0)last=i
    }
    if(!last||last>D*1.19||atLength(last+5*m)!==0||atLength(last+2*m)!==0)continue
    if([1,3,6].some(d=>![2,3].includes(atLength(last-d*m))))continue
    const ratio=(last+.3*m)/D
    if(ratio>.74&&ratio<1.2)(kind==='back'?back:roof).push(ratio)
 }
 const med=x=>x.slice().sort((a,b)=>a-b)[x.length>>1]
 let L=base
 if(back.length>=6&&roof.length>=6){
   const p=med(roof),b=med(back),bias=Math.log(.55*p+.45*b)
   if(abs(bias)>.045&&abs(p-b)<.18){
    st[2]=clamp(72*bias,-13,10);L=make(st)
   }
 }
 for(let j=0;j<3;j++){
   const rim=contour(mesh,P,L),obs=boundaryScan(im,rim)
   const data=obs.filter(a=>a.kind==='skin'&&a.weight&&abs(theta(a.k))<116)
   if(data.length<33||data.filter(a=>abs(theta(a.k))<28).length<9||data.filter(a=>a.zone==='back').length<8)return j?L:base
   const H=new Float64Array(n*n),b=new Float64Array(n)
   const scales=[1.85,2.5,5.8,5.4]
   for(let i=0;i<n;i++){const prior=22/(scales[i]**2);H[n*i+i]=prior;b[i]=-st[i]*prior}
   for(const {k,target,weight}of data){
    const [xx,yy]=rim.points[k],a=rim.points[(k+rim.points.length-1)%rim.points.length],c=rim.points[(k+1)%rim.points.length]
    const length=hypot(a[0]-c[0],a[1]-c[1])
    if(length<m||length>15*m)continue
    const x=(a[1]-c[1])/length,y=(c[0]-a[0])/length
    const error=((target[0]-xx)*x+(target[1]-yy)*y)/m
    const w=weight*min(1,4.4/max(.05,abs(error)))
    const u=(xx-pin[0]-m*st[0])/(100*m),t=(yy-pin[1]-m*st[1])/(100*m)
    const g=[x,y,u*x+t*y,u*y-t*x]
    for(let i=0;i<n;i++){
     b[i]+=w*g[i]*error
     for(let l=0;l<n;l++)H[i*n+l]+=w*g[i]*g[l]
    }
   }
   const d=solveSPD(H,b,n)
   if(!d.every(Number.isFinite))return base
   const span=[3.8,4.6,13,9]
   st=st.map((x,i)=>clamp(x+.8*d[i],-span[i],span[i]))
   L=make(st)
   if(hypot(...d)<.12)break
 }
 return L
}

