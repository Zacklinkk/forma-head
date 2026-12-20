import {clamp,smooth}from '../rig.js'
import {commonBand}from '../tuning.js'
import {oval}from './model.js'
import {at}from './head-scan.js'
const {abs,max,min,sin,cos,hypot}=Math
const levels=[.54,.64,.73,.8,.865,.91,.945,.97]

const JAW_CHIN_PAIRS=[
 [58,288],[172,397],[136,365],[150,379],[149,378],[176,400],[148,377]
]

// Expand inward-pinched frontal MediaPipe jaw/chin landmarks out to the true exposed
// facial-skin boundary (cls===3 face-skin terminating at background 0, neck-skin 2, or collar 4),
// excluding ear-level points and rejecting hair occlusion (cls===1).
export function refineFrontalJawObs(view){
 const im=view?.image
 const parts=im?.parts||im?.plane?.map
 const rgb=im?.rgba||im?.plane?.rgb
 const yawDeg=abs(im?.pose?.yaw??view?.yaw??0)
 if(!view||view.profile||im?.synthetic||!parts?.classes||!rgb||yawDeg>18)return 0
 if(Object.keys(im.edits||{}).length||im.excluded?.strokes?.length)return 0

 const pts=im.points,w=im.w,h=im.h
 if(!pts||pts.length<468)return 0
 const cx=.5*(pts[234][0]+pts[454][0]),cy=.5*(pts[10][1]+pts[152][1])
 const norms=new Map()
 for(let idx=0;idx<oval.length;idx++){
   const id=oval[idx]
   const prev=oval[(idx-1+oval.length)%oval.length],next=oval[(idx+1)%oval.length]
   const tx=pts[next][0]-pts[prev][0],ty=pts[next][1]-pts[prev][1]
   const len=hypot(tx,ty)||1
   let nx=-ty/len,ny=tx/len
   if(nx*(pts[id][0]-cx)+ny*(pts[id][1]-cy)<0){nx=-nx;ny=-ny}
   norms.set(id,{nx,ny})
 }
 const lumAt=(x,y)=>{
   const ix=4*(clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1))
   return .28*rgb[ix]+.58*rgb[ix+1]+.14*rgb[ix+2]
 }
 const measureOne=id=>{
   const info=norms.get(id)
   if(!info||view.importance[2*id]<=.05)return 0
   const {nx,ny}=info,[px,py]=pts[id]
   if(at(im,px-nx*1.5,py-ny*1.5)!==3)return 0
   const l0=lumAt(px-nx*2,py-ny*2)
   const shadowThresh=max(20,.20*l0)
   const limPx=min(11,4.6*view.mag)
   let maxD=0,hitBoundary=false
   for(let d=.5;d<=limPx;d+=.5){
     const u=px+nx*d,vy=py+ny*d
     if(u<2||vy<2||u>w-3||vy>h-3)break
     const cls=at(im,u,vy)
     if(cls!==3){
       // Valid outer jaw boundary: background(0), neck body-skin(2), or clothing(4); reject hair occlusion(1/5/6)
       hitBoundary=(cls===0||cls===2||cls===4)
       break
     }
     if(ny>.30&&(l0-lumAt(u,vy))>=shadowThresh){hitBoundary=true;break}
     maxD=d
   }
   if(!hitBoundary||maxD<.5)return 0
   // When transitioning to brightly-lit neck skin (cls===2) along a steep downward normal (ny > 0.72), cap tightly at 2.2mm
   const nextCls=at(im,px+nx*(maxD+1),py+ny*(maxD+1))
   const capMM=(nextCls===2&&ny>.68)?2.1:3.4
   return min(capMM,maxD/view.mag)
 }

 let shifted=0
 for(const [idL,idR]of JAW_CHIN_PAIRS){
   const mmL=measureOne(idL),mmR=measureOne(idR)
   if(mmL<=0&&mmR<=0)continue
   const symCap=max(min(mmL,mmR)+1.5,.72*(mmL+mmR))
   const useL=clamp(min(mmL,symCap)*.82,0,3.4)
   const useR=clamp(min(mmR,symCap)*.82,0,3.4)
   if(useL>.15){
     const {nx,ny}=norms.get(idL)
     view.obs[2*idL]+=nx*useL;view.obs[2*idL+1]+=ny*useL;shifted++
   }
   if(useR>.15){
     const {nx,ny}=norms.get(idR)
     view.obs[2*idR]+=nx*useR;view.obs[2*idR+1]+=ny*useR;shifted++
   }
 }
 return shifted
}

function spans(top,points){
 const length=Math.max(...points.map(p=>p[1]))-top
 const heights=levels.map(a=>a*length+top)
 const left=heights.map(()=>Infinity),right=left.slice()
 for(let i=0;i<=72;i++){
    const slope=(i-14)*.1024
    let a=-1e5,b=-1e5
    for(let k=0;k<points.length;k++){
      const [x,y]=points[k],t=slope*y
      a=max(a,t-x);b=max(b,t+x)
    }
    for(let j=0;j<heights.length;j++){
      left[j]=min(left[j],a-slope*heights[j])
      right[j]=min(right[j],b-slope*heights[j])
    }
 }
 return [length,...left.map((x,j)=>x+right[j])]
}
export function frame(model,view,camera){
 const [tx,ty,m,roll,yaw,pitch]=camera,D=view.distance
 const c=cos(yaw),s=sin(yaw),u=cos(pitch),v=sin(pitch)
 const cosR=cos(roll)*Math.exp(-m),sinR=sin(roll)*Math.exp(-m)
 const photo=k=>{
    const x=view.obs[2*k]-tx,y=view.obs[2*k+1]-ty
    return [x*cosR+y*sinR,-x*sinR+y*cosR]
 }
 const observed=spans((photo(468)[1]+photo(473)[1])*.5,oval.map(photo))
 const indices=[]
 for(let i=3;i<26;i++){
   const t=model.strips[i]
   for(const slice of [t,t.cross])if(slice){
      for(let j=slice.start;j<slice.start+slice.n;j++)indices.push(j*3)
   }
 }
 const scan=P=>{
    const project=j=>{
     const x=P[j],y=P[j+1]+12,z=P[j+2]+48
     const Z=z*c-x*s,f=(D-63.7)/max(D-Z*u-y*v,64)
     return [(x*c+z*s)*f,(-y*u+Z*v)*f]
    }
    const a=spans((project(1404)[1]+project(1419)[1])*.5,indices.map(project))
    const lip=P[2]
    const chin=.45*P[3*model.strips[9].cross.start+2]+.55*P[3*model.strips[10].cross.start+2]
    return [...a,lip-chin,P[3*4+2]-lip]
 }
 return {observed,scan}
}
const dead=(x,r)=>Math.sign(x)*max(abs(x)-r,0)
export function balance(model,view,camera,ctrl,render,solve,opts={}){
 const {image:im}=view
 const confidence=smooth(.56,.18,abs(camera[4]))*smooth(.36,.13,abs(camera[5]))
 if(!confidence||!model.strips?.[10]?.cross||view.profile||im.synthetic||opts.rimOnly||
    im.excluded?.strokes?.length||Object.keys(im.edits||{}).length||view.manualTurn||
    opts.regions?.[3]===false)return
 const {observed:a,scan}=frame(model,view,camera),b=scan(render(ctrl))
 if(!a.every(Number.isFinite)||!b.every(Number.isFinite)||a[0]<78||a[0]>151)return
 let seen=0
 for(const k of oval.slice(4,-4))if(view.importance[2*k]>.02)seen++
 const rim=confidence*smooth(5,12,seen)
 const err=a.map((x,j)=>b[j]-x)
 const late=.24*err[5]+.28*err[6]+.28*err[7]+.20*err[8]
 const early=.28*err[1]+.41*err[2]+.31*err[3]
 const tail=late-.39*early
 const gain=clamp(opts.envelope??1.15,0,1.45)
 const morph=opts.profileLimit??1
 const oral=!opts.multiView&&opts.regions?.[2]!==false&&!opts.depth
 const projection=oral?confidence*morph:0
 // Widen narrow chins/jowls promptly (0.85mm threshold when model is narrower than photo, vs 2.1mm when wider)
 const span=dead(tail,tail>0?2.10:.85)*gain*rim
 const jaw=dead(early,early>0?2.80:1.10)*gain*rim
 const short=dead(err[0],3.25)*gain*rim
 const seat=projection*max(0,5.86-b[9])
 const projectionExcess=projection*max(0,b[10]-17.25)
 const summary={source:a,prior:b,tail,early,amount:0}
 if(max(abs(jaw),abs(span),abs(short),seat,projectionExcess)<.002)return summary
 const target=[-.52*short,...levels.map(h=>
    -clamp(1.08*span,-8.2,7.7)*smooth(.56,.933,h)-clamp(.72*jaw,-6.0,3.4)*smooth(.88,.56,h)),
    min(3.7,seat*.83),-min(2.6,projectionExcess*.58)]
 const weights=[.63,.40,.58,.58,.56,.64,.70,.58,.44,1.4*projection,.73*projection]
 const vars={
   chinWidth:.44,jawTaper:.34,chinRound:.28,lowerFace:.24,jowl:.22,jawArc:.18,jawRound:.15,
   jawSlope:.24,mandible:.15,chin:.075,lowerHeight:.12
 }
 if(projection&&(seat+projectionExcess>.015))Object.assign(vars,{chinOut:.196,mentalPad:.15,maxilla:.164,lipDepth:.213,oralSupport:.116})
 const kv=Object.entries(vars),n=kv.length
 const jac=kv.map(([key,sd])=>{
   const h=ctrl[key]>.66?-.082:.082
   const t=scan(render({...ctrl,[key]:(ctrl[key]||0)+h}))
   return t.map((q,j)=>(q-b[j])*sd/h)
 })
 const H=new Float64Array(n*n),rhs=new Float64Array(n)
 for(let i=0;i<n;i++){
    H[n*i+i]=.88
    for(let k=0;k<target.length;k++){
       const f=jac[i][k]*weights[k]
       rhs[i]+=f*target[k]
       for(let j=0;j<n;j++)H[n*i+j]+=f*jac[j][k]
    }
 }
 const step=solve(H,rhs,n)
 const factor=min(1,2.85/Math.hypot(...step))
 for(let i=0;i<n;i++){
   const [k,sd]=kv[i]
   const old=ctrl[k]||0,[lo,hi]=commonBand(k)
   const x=clamp(old+sd*factor*step[i],min(old,lo),max(old,hi))
   summary.amount+=abs(x-old)
   ctrl[k]=x
 }
 summary.final=scan(render(ctrl))
 return summary
}
