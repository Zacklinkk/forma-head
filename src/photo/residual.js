// Bounded Gauss-Newton correction at the observed render. A landmark
// displacement is expressed in the calibrated capture camera, then projected
// off the 2D similarity modes removed by the validation metric. No part of
// this step can change the camera or optimize at the expense of a hidden point.
import {rad,clamp}from '../rig.js'
import {assigned,getRegion,project}from './model.js'
import {variables,evaluate,solveSPD,mixFit,inspect}from './solver.js'
export function correctRender(model,old,first,guide,seen,settings,ref,delta,gaps,round){
 const {anchors:ids,ax,ay,d,s}=ref
 const c=mixFit(old,guide,1,settings.enabled)
 const vars=variables(model,first.views,c,{...settings,regions:settings.enabled}).filter(x=>x.group!=null)
 if(!vars.length)return
 const n=vars.length,m=ids.length
 // A fixed focal length is used in preview.capture() for every preset.
 const scale=seen.h/(2*Math.tan(rad*6.7)*(model.D-63.7))
 const px=scale*Math.hypot(d,s)
 const projectAt=t=>project(model,evaluate(model,t),[0,0,0,0,0,0],{ids,distance:model.D})
 const base=projectAt(c)
 const weight=new Float64Array(2*m),target=new Float64Array(2*m)
 const coords=new Float64Array(2*m)
 let total=0
 for(let j=0;j<m;j++){
   const i=ids[j],k=j*2
   const a=seen.points[i][0]-ax,b=seen.points[i][1]-ay
   const u=coords[k]=d*a-s*b,v=coords[k+1]=s*a+d*b
   total+=u*u+v*v
   const [x,y]=delta[i],r=Math.hypot(x,y)/px,g=assigned[i]
   // Give areas near their acceptance limits an extra share of the fit.
   const w=(gaps[g]>1?2.6:gaps[g]>.85?1.45:1)*Math.min(1,1.36/Math.max(.03,r))
   const amount=Math.min(round?.62:.74,2.8/Math.max(.001,r))
   target[k]=x/px*amount;target[k+1]=y/px*amount
   weight[k]=weight[k+1]=w
 }
 const columns=vars.map(({k:name,b})=>{
   const val=c[name]||0
   const eps=val+.003>b?-.003:.003
   const tmp=projectAt({...c,[name]:val+eps})
   const col=new Float64Array(2*m)
   let x=0,y=0,h=0,l=0
   for(let j=0;j<m;j++){
     const i=ids[j]*2,k=2*j
     const u=(tmp[i]-base[i])*scale/eps/px,v=(tmp[i+1]-base[i+1])*scale/eps/px
     const a=col[k]=d*u-s*v,b=col[k+1]=s*u+d*v
     x+=a/m;y+=b/m;h+=a*coords[k]+b*coords[k+1];l+=b*coords[k]-a*coords[k+1]
   }
   h/=total;l/=total
   for(let j=0;j<m;j++){
     const k=2*j
     col[k]-=x+h*coords[k]-l*coords[k+1]
     col[k+1]-=y+l*coords[k]+h*coords[k+1]
   }
   return col
 })
 const H=new Float64Array(n*n),rhs=new Float64Array(n)
 for(let i=0;i<n;i++){
   const col=columns[i]
   for(let j=0;j<m*2;j++){
     const a=weight[j]*col[j]
     rhs[i]+=a*target[j]
     for(let k=0;k<=i;k++)H[i*n+k]+=a*columns[k][j]
   }
   for(let k=0;k<i;k++)H[k*n+i]=H[i*n+k]
   const sd=vars[i].sd*(round?.38:.51)
   H[i*n+i]+=1/(sd*sd)
 }
 // Clamp to the editor bounds. Fix variables that want to move through
 // a stop, then re-solve the remaining system with that displacement.
 const fixed=new Map()
 let step
 for(let it=0;it<5;it++){
   const A=H.slice(),b=rhs.slice()
   for(const [j,locked]of fixed){
     for(let i=0;i<n;i++){
       b[i]-=A[i*n+j]*locked
       A[i*n+j]=A[j*n+i]=0
     }
     A[j*n+j]=1;b[j]=locked
   }
   step=solveSPD(A,b,n)
   let count=fixed.size
   for(let i=0;i<n;i++){
     if(fixed.has(i))continue
     const {k,sd,a,b}=vars[i],v=c[k]||0,limit=Math.min(.225,sd*.56)
     const t=clamp(step[i],Math.max(a-v,-limit),Math.min(b-v,limit))
     if(t!==step[i]){step[i]=t;fixed.set(i,t)}
   }
   if(count===fixed.size)break
 }
 const solution={...guide.solution}
 for(let j=0;j<n;j++){
   const {k}=vars[j]
   solution[k]=+((c[k]||0)+step[j]).toFixed(3)
 }
 for(const {k} of vars)if(k.endsWith('Bias')){
   const cap=Math.max(0,1-Math.abs(solution[k.slice(0,-4)]||0))
   solution[k]=clamp(solution[k],-cap,cap)
 }
 const changed=Object.keys(solution).filter(k=>getRegion(k)>=0&&Math.abs((old[k]||0)-solution[k])>.0005)
 const result={...first,solution,changed,post:guide.post.map(q=>q.slice()),head:null}
 result.after=inspect(model,result,solution)
 return result
}
