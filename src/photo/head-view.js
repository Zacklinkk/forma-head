import plain from '../lib/head-bare.json' with {type:'json'}
import covered from '../lib/head-cameras.json' with {type:'json'}
import {projectedVolume}from '../lib/registration.js'
import {geometry} from './model.js'
import {rad,clamp,smooth}from '../rig.js'
import {safeShape}from '../limits.js'
import {lens}from './head-surface.js'
import {at,occlusion}from './head-scan.js'
const {sin,cos,abs,atan2,hypot,asin}=Math
const mix=(a,b,t)=>a+(b-a)*t
function project(x,y,z,yaw,pitch,D){
 const s=sin(yaw),c=cos(yaw),t=sin(pitch),u=cos(pitch)
 y+=12;z+=48
 const X=x*c+z*s,Z=z*c-x*s
 const k=(D-63.7)/Math.max(64,D-Z*u-y*t)
 return [X*k,(-y*u+Z*t)*k]
}
function segment(rows,key,x){
 let i=0
 while(i+2<rows.length&&rows[i+1][key]<x)i++
 const a=rows[i],b=rows[i+1]
 return [a,b,clamp((x-a[key])/(b[key]-a[key]),-.5,1.5)]
}
// The full-face camera trades a little pitch for eyelid and jaw shape.
// Estimate an independent rigid camera for the vault using calibrated
// detector responses from known views and robust interior correspondences.
export function headCamera(model,view,pose,old,solution,im,prior=null){
 if(view.profile||!im.mat)return lens(view,pose)
 const ref=old.feminine>.5?4:Math.abs(old.alar||0)+Math.abs(old.mandible||0)+Math.abs(old.chin||0)>.5?3:0
 // Distinguish detector bias when the top is bare. No edge coordinate
 // or distance to a hair pixel enters this camera.
 const parts=im.parts||im.plane?.map
 let hair=0,seen=0
 if(parts){
   for(let j=0;j<parts.classes.length;j+=5){
     if(parts.classes[j]===1)hair++
     if(parts.classes[j]===3||parts.classes[j]===1)seen++
   }
 }
 const bank=parts&&(hair<Math.max(1,.065*seen)||im.appearance?.scalp?.state==='bare')?plain:covered
 const {P,rows}=bank.cams[ref],flat=rows.filter(q=>!q.pitch)
 const ry=-asin(clamp(im.mat[9],-.99,.99))/rad,rx=atan2(im.mat[8],im.mat[10])/rad
 const [a,b,f]=segment(flat,'rx',rx)
 const estimates=rows.filter(q=>q.pitch===10).map(q=>{
   const r=rows.find(h=>h.pitch===-10&&h.angle===q.angle)
   return {angle:q.angle,gain:(q.ry-r.ry)/20}
 })
 const az=mix(a.angle,b.angle,f)
 const [lo,hi,g]=segment(estimates,'angle',az)
 const startP=clamp((ry-mix(a.ry,b.ry,f))/mix(lo.gain,hi.gain,g),-24,24)
 const startY=clamp(mix(az,pose[4]/rad,.16),-74,74)
 const initial=geometry(model,safeShape(old)),final=projectedVolume(geometry(model,safeShape(solution)),model.P,prior)
 const pts=[]
 for(let j=0;j<bank.ids.length;j++){
   const id=bank.ids[j],[x,y]=im.points[id]
   const w=id>=468?2.4:j<10?1.55:j<20?.77:j<26?.44:.37
   const seen=[1,4,6].includes(at(im,x,y))?0:1-occlusion(im,x,y,Math.max(1,1.55*view.mag))
   const side=1-.62*smooth(14,56,Math.abs(az))*smooth(4,36,Math.sign(az)*P[j*3])
   const refPt=P.slice(3*j,3*j+3)
   const goal=refPt.map((_,c)=>mix(initial[id*3+c],final[id*3+c],view.spatial?.78:.23))
   const u=project(...refPt,a.angle*rad,0,model.D),v=project(...refPt,b.angle*rad,0,model.D)
   const extra=u.map((val,l)=>mix(a.points[2*j+l]-val,b.points[2*j+l]-v[l],f))
   pts.push({goal,extra,x,y,w:seen*side*w,soft:1})
 }
 function camera(Y,T){
   let cx,cy,r,s
   const yaw=Y*rad,pitch=T*rad
   for(const p of pts){
     const [u,v]=project(...p.goal,yaw,pitch,view.distance)
     p.u=u+p.extra[0];p.v=v+p.extra[1];p.soft=1
   }
   for(let pass=0;pass<4;pass++){
     let u0=0,v0=0,x0=0,y0=0,total=0
     for(let p of pts){
       const w=p.w*p.soft
       u0+=w*p.u;v0+=w*p.v;x0+=w*p.x;y0+=w*p.y;total+=w
     }
     u0/=total;v0/=total;x0/=total;y0/=total
     let aa=0,bb=0,cc=0
     for(let p of pts){
       const w=p.w*p.soft,u=p.u-u0,v=p.v-v0,x=p.x-x0,y=p.y-y0
       aa+=w*(u*x+v*y);bb+=w*(u*y-v*x);cc+=w*(u*u+v*v)
     }
     r=aa/cc;s=bb/cc;cx=x0-r*u0+s*v0;cy=y0-s*u0-r*v0
     for(const p of pts){
       p.du=(cx+r*p.u-s*p.v-p.x)/view.mag;p.dv=(cy+s*p.u+r*p.v-p.y)/view.mag
       p.soft=Math.min(1,2.65/Math.max(.001,hypot(p.du,p.dv)))
     }
   }
   const res=pts.flatMap(p=>[p.du,p.dv])
   const weights=pts.flatMap(p=>[p.w*p.soft,p.w*p.soft])
   return {cx,cy,r,s,res,weights,yaw,pitch}
 }
 // Refine rotation with an IRLS similarity solve at each candidate.
 // Spatially separated internal anchors distinguish a nod from zoom.
 let Y=startY,T=startP
 for(let j=0;j<4;j++){
   const e=camera(Y,T),h=.08,ys=camera(Y+h,T),ts=camera(Y,T+h)
   const py=.28,pt=.16
   let A=py,B=0,C=pt,d=(startY-Y)*py,l=(startP-T)*pt
   for(let k=0;k<e.res.length;k++){
     const w=e.weights[k],dy=(ys.res[k]-e.res[k])/h,dt=(ts.res[k]-e.res[k])/h
     A+=w*dy*dy;B+=w*dy*dt;C+=w*dt*dt
     d-=w*dy*e.res[k];l-=w*dt*e.res[k]
   }
   const hess=A*C-B*B
   Y=clamp(Y+(d*C-B*l)/hess,startY-4.5,startY+4.5)
   T=clamp(T+(l*A-B*d)/hess,startP-5.5,startP+5.5)
 }
 const amount=smooth(14,42,abs(startY))
 Y=mix(startY,Y,.47+.39*amount)
 T=mix(startP,T,.22+.57*amount)
 const {cx,cy,r,s,yaw,pitch}=camera(Y,T)
 const t=hypot(r,s)/view.mag
 if(!Number.isFinite(t)||t<.75||t>1.25)return lens(view,pose)
 const lensPose=[(cx-view.origin[0])/view.mag,(cy-view.origin[1])/view.mag,Math.log(clamp(t,.9,1.1)),atan2(s,r),yaw,pitch]
 const L=lens(view,lensPose)
 // Separate internal forehead references from the *exterior* scalp outline.
 // Reject covered points even when the face network returned a location.
 L.forehead=bank.browTop.map((id,j)=>{
   const q=im.points[id],edit=im.foreheadEdits?.[id],sample=edit||q
   const visible=at(im,...q)===3&&occlusion(im,q[0],q[1],2.25*L.mag)===0
   if(!visible&&!edit)return null
   const refPt=bank.cams[ref].forehead.slice(3*j,3*j+3)
   const u=project(...refPt,a.angle*rad,0,model.D),v=project(...refPt,b.angle*rad,0,model.D)
   const delta=u.map((val,l)=>mix(a.forehead[2*j+l]-val,b.forehead[2*j+l]-v[l],f))
   const point=Array.from(final.subarray(id*3,id*3+3))
   const p=L.point(...point)
   const pred=[p[0]+r*delta[0]-s*delta[1],p[1]+s*delta[0]+r*delta[1]]
   const derivatives={}
   for(const k of ['foreheadHeight','foreheadDepth','skullWidth','templeSpan','crown']){
     const shifted=L.point(...point.map((z,i)=>z+(model.columns[k]?.[id*3+i]||0)*.02))
     derivatives[k]=shifted.map((n,i)=>(n-p[i])/.02/L.mag)
   }
   return {id,sample,pred,derivatives,edited:!!edit,far:Math.sign(yaw)*point[0]>10&&abs(yaw)>.36}
 })
 return L
}
