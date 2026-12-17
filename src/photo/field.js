// Shared, regularised volume fit. Never apply an image-space offset to one
// surface vertex. Solve one displacement field for all views and all tissues.
// The observations are camera projections of anatomical anchors. Feature
// widths remain on the explicit rig, followed by a bounded smooth correction.
import {composeWarp}from './learned.js'
import {clamp,smooth}from '../rig.js'
import {solveSPD,inspect}from './solver.js'
import {lens,contour}from './head-surface.js'
import {assigned,primary,traces}from './model.js'
const {abs,max,min,hypot,exp}=Math
const active=new Set([...primary,...traces.flat()])
const nodes=[],radius=[],sd=[],partners=[]
function group(s,scale,list){
 for(const [x,y,z]of list){
  const a=nodes.length
  for(const k of x?[1,-1]:[1]){nodes.push([x*k,y,z]);radius.push(s);sd.push(scale)}
  if(x)partners.push([a,a+1])
 }
}
group(34,2.5,[[0,94,-75],[0,86,-118],[48,69,-27],[60,56,-112],[0,15,-162],[66,8,-52],[61,-10,-123],[61,-58,-20],[0,-106,-9],[0,-43,7]])
group(21,2.0,[[0,48,6],[0,1,18],[0,-36,34],[0,-76,24],[0,-105,12],[28,-93,8],[46,-78,-16],[55,-56,-12],[41,-38,3],[62,-21,-40],[70,26,-66],[37,8,12],[77,-19,-71],[75,-41,-71],[74,3,-78],[58,36,-121],[0,55,-157]])
group(12,1.18,[[0,-5,23],[0,-35,40],[16,-43,24],[0,-49,25],[0,-67,27],[0,-82,26],[0,-106,19],[23,-68,20],[19,-1,17],[32,-1,17],[46,-1,10],[37,17,14],[18,17,21],[34,-28,14],[37,-60,9]])
const previous=nodes.length
group(16,1.48,[[53,36,-8],[61,15,-12],[65,-4,-27],[46,-25,11],[59,-28,1],[69,-29,-26],[66,-42,-47],[43,-50,8],[57,-51,-5],[65,-58,-32],[48,-69,1],[57,-74,-34],[45,-89,-21],[32,-96,2],[28,-106,-13],[41,-91,-42]])
export function fieldBasis(){return {nodes,radius}}
const squares=radius.map(v=>-.5/(v*v))
const n=nodes.length*3
const eyeDepth=(view)=>abs(view.yaw)>27
const rounded=x=>+x.toFixed(5)
export function blendWarp(warp,t){
 if(!warp||!t)return null
 if(t===1)return warp
 return {...warp,coeff:warp.coeff.map(q=>q.map(x=>x*t))}
}
export function alignVolume(model,fit,enabled,asymmetry=false){
 const p=model.P,head=fit.head,limit=fit.spatial?nodes.length:previous
 if(!fit?.views?.length||!enabled.slice(0,4).some(Boolean))return null
 const h=new Float64Array(n*n),rhs=new Float64Array(n),index=new Uint16Array(n),values=new Float64Array(n)
 let count=0
 const coords=[]
 function row(x,y,z,dir,error,w,cap){
   if(w<.002||!Number.isFinite(error)||!Number.isFinite(dir[0]+dir[1]+dir[2]))return
   const d=hypot(...dir)
   if(!d)return
   const soft=min(1,cap/max(.01,abs(error)))
   let m=0
   for(let j=0;j<limit;j++){
     const [a,b,c]=nodes[j]
     const f=((a-x)**2+(b-y)**2+(c-z)**2)*squares[j]
     if(f< -4.0)continue
     const r=exp(f)
     for(let l=0;l<3;l++){
       const q=r*dir[l]/d
       if(abs(q)<.002)continue
       index[m]=j*3+l;values[m++]=q
     }
   }
   if(!m)return
   count++;coords.push([x,y,z])
   for(let j=0;j<m;j++){
     const i=index[j],u=values[j]*w*soft
     rhs[i]+=u*clamp(error,-5.8,5.8)
     for(let k=0;k<m;k++)h[n*i+index[k]]+=u*values[k]
   }
 }
 const net=inspect(model,fit,fit.solution,1,fit.learned?.warp)
 const synth=max(1,fit.views.filter(v=>v.image.synthetic).length)
 let depth=0
 for(let j=0;j<fit.views.length;j++){
  const v=fit.views[j],im=v.image,L=lens(v,fit.post[j])
  const weight=im.synthetic?.16/synth:j===0?1:v.profile&&im.suggested?.19:.82
  if(eyeDepth(L))depth+=weight
  for(const i of v.ids){
   if(i>=488)continue
   const k=v.profile?i-478:i
   if(!enabled[assigned[i]]||(!v.profile&&!active.has(i)&&!(fit.spatial&&assigned[i]===3&&v.importance[2*i]>.085)&&!im.edits?.[k]))continue
   if(v.profile&&i>=485&&im.suggested&&!im.edits?.[k])continue
   const [u,t]=net[j].xy[i],q=im.points[k]
   const x=p[i*3]*(v.profile&&i>=485&&L.yaw>0?-1:1),y=p[i*3+1],z=p[i*3+2]
   const manual=!!im.edits?.[k],lip=assigned[i]===2
   // Prioritise the two cheeks and rim of the jaw. Eyelid and mouth
   // opening belong to the dynamic rig and must not be frozen into shape.
   const gain=manual?1:assigned[i]===3?.98:lip?.39:assigned[i]===0?.61:.70
   for(let axis=0;axis<2;axis++){
    const w=weight*gain*min(manual?14:2.45,v.importance[2*i+axis])
    const error=(q[axis]-(axis?t:u))/L.mag
    row(x,y,z,L.r.slice(axis*3,axis*3+3),error,w,manual?5.3:2.15)
   }
  }
  if(!head?.enabled)continue
  const view=head.views[j],cur=contour(head.mesh,head.final,view.L),R=head.mesh.base
  const {ox,oy,mag,dx,dy,r}=view.L
  for(const q of view.obs){
   if(!q.target||!q.weight||!q.fit)continue
   const k=q.k,i=cur.pair[k*2]*3
   if(i<0)continue
   const delta=((q.target[0]-ox)*dx[k]+(q.target[1]-oy)*dy[k]-cur.radius[k])/mag
   const dir=[0,1,2].map(l=>dx[k]*r[l]+dy[k]*r[l+3])
   const manual=q.kind==='edit'
   row(R[i],R[i+1],R[i+2],dir,delta,view.weight*q.weight*(manual?1:.54),manual?5:1.9)
  }
 }
 if(count<40)return null
 const penalty=(j,l)=>(l===2?1+5.2/(1+depth*5):1)*1.4/(sd[j]*sd[j])
 for(let i=0;i<n;i++)h[i*n+i]+=penalty((i/3)|0,i%3)
 // Prevent a perspective error or an occlusion from creating a twist.
 for(const [i,j]of partners)for(let axis=0;axis<3;axis++){
   const a=i*3+axis,b=j*3+axis
   const w=penalty(i,axis)*(asymmetry?.96:28.)
   h[a*n+a]+=w;h[b*n+b]+=w
   h[a*n+b]+=axis?-w:w;h[b*n+a]+=axis?-w:w
 }
 const t=solveSPD(h,rhs,n)
 if(!asymmetry){
   for(const [i,j]of partners)for(let k=0;k<3;k++){
    const a=3*i+k,b=3*j+k,s=k?1:-1
    t[a]=(t[a]+s*t[b])*.5;t[b]=s*t[a]
   }
   for(let i=0;i<nodes.length;i++)if(!nodes[i][0])t[3*i]=0
 }
 // Cap displacements and sample the displacement Jacobian at each control
 // and every observed landmark. Coupled Gaussian weights bound sharp bends.
 let factor=1,maxD=.001,maxJ=.001
 const u=new Float64Array(3),g=new Float64Array(9)
 for(const [x,y,z]of [...nodes,...coords]){
   u.fill(0);g.fill(0)
   for(let i=0;i<nodes.length;i++){
     const x0=x-nodes[i][0],y0=y-nodes[i][1],z0=z-nodes[i][2]
     const s=squares[i],w=(x0*x0+y0*y0+z0*z0)*s
     if(w<-9)continue
     const f=exp(w)
     for(let k=0;k<3;k++){
       const v=f*t[3*i+k]
       u[k]+=v;g[3*k]+=v*x0*2*s;g[3*k+1]+=v*y0*2*s;g[3*k+2]+=v*z0*2*s
     }
   }
   maxD=max(maxD,hypot(...u));maxJ=max(maxJ,hypot(...g))
 }
 if(!Number.isFinite(maxD+maxJ))return null
 const confidence=max(...fit.before.filter((q,i)=>!fit.views[i].image.synthetic).map(q=>q.averages[4]||0))
 const edited=fit.views.some(v=>Object.keys(v.image.edits||{}).length||Object.keys(v.image.headEdits||{}).length)
 factor=min(.93,5.2/maxD,.31/maxJ)*(edited?1:smooth(.4,1.72,confidence))
 if(factor<.015)return null
 const coeff=nodes.map((_,i)=>[0,1,2].map(j=>rounded(t[3*i+j]*factor)))
 return {nodes:nodes.slice(0,limit),radius:radius.slice(0,limit),coeff:coeff.slice(0,limit)}
}
export function mergedVolume(model,fit,enabled,asymmetry=false,precise=true,amount){
 const initial=fit.learned?.warp
 if(!precise)return initial||null
 const delta=alignVolume(model,fit,enabled,asymmetry)
 const guided=fit.views.some(v=>Object.keys(v.image.edits||{}).length||Object.keys(v.image.headEdits||{}).length||v.manualTurn)
 const gain=amount??(guided?.82:fit.views.filter(v=>!v.image.synthetic).length>1?.61:.36)
 return composeWarp(initial,delta,gain,model.P)
}
