import {clamp,smooth}from '../rig.js'
import {commonBand}from '../tuning.js'
import {oval}from './model.js'
const {abs,max,min,sin,cos,exp}=Math
const levels=[.54,.64,.73,.8,.865,.91,.945,.97]
// Width of the convex support at image height h. Search *both* sides of
// the camera-plane contour. A tangent has no fixed landmark index on skin.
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
 const cosR=cos(roll)*exp(-m),sinR=sin(roll)*exp(-m)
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
    // Axial measures use the registered 3D face (no camera projection).
    const lip=P[2]
    const chin=.45*P[3*model.strips[9].cross.start+2]+.55*P[3*model.strips[10].cross.start+2]
    return [...a,lip-chin,P[3*4+2]-lip]
 }
 return {observed,scan}
}
const dead=(x,r)=>Math.sign(x)*max(abs(x)-r,0)
// A small trust-region step. Use only near-frontal, unoccluded and
// unedited observations. The user's side photo and edits have priority.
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
 const gain=clamp(opts.envelope??1,0,1.35)
 const morph=opts.profileLimit??1
 // A frontal smile and chin shadow can advance the whole mentum and
 // retract the upper lip at once. Guard only the unlikely joint tail.
 // Matching side input or an explicit choice of depth disables this term.
 const oral=opts.regions?.[2]!==false&&!opts.depth
 const projection=oral?confidence*morph:0
 const span=dead(tail,tail>0?1.64:6.3)*gain*rim
 const jaw=dead(early,4.05)*gain*rim
 const short=dead(err[0],3.25)*gain*rim
 const seat=projection*max(0,5.86-b[9])
 const projectionExcess=projection*max(0,b[10]-17.25)
 const summary={source:a,prior:b,tail,early,amount:0}
 if(max(abs(jaw),abs(span),abs(short),seat,projectionExcess)<.002)return summary
 const target=[-.52*short,...levels.map(h=>
    -clamp(.9*span,-4.2,7.7)*smooth(.59,.933,h)-clamp(.51*jaw,-3.,3.)*smooth(.88,.59,h)),
    min(3.7,seat*.83),-min(2.6,projectionExcess*.58)]
 const weights=[.63,.29,.42,.41,.37,.38,.42,.31,.22,1.4*projection,.73*projection]
 const vars={chinRound:.235,jawSlope:.26,jawTaper:.235,chinWidth:.114,jawRound:.114,mandible:.116,chin:.078,lowerHeight:.13}
 if(projection&&(seat+projectionExcess>.015))Object.assign(vars,{chinOut:.196,mentalPad:.15,maxilla:.164,lipDepth:.213,oralSupport:.116})
 const kv=Object.entries(vars),n=kv.length
 const jac=kv.map(([key,sd])=>{
   const h=ctrl[key]>.66?-.082:.082
   const t=scan(render({...ctrl,[key]:(ctrl[key]||0)+h}))
   return t.map((q,j)=>(q-b[j])*sd/h)
 })
 const H=new Float64Array(n*n),rhs=new Float64Array(n)
 for(let i=0;i<n;i++){
    H[n*i+i]=1
    for(let k=0;k<target.length;k++){
       const f=jac[i][k]*weights[k]
       rhs[i]+=f*target[k]
       for(let j=0;j<n;j++)H[n*i+j]+=f*jac[j][k]
    }
 }
 const step=solve(H,rhs,n)
 const factor=min(1,2.16/Math.hypot(...step))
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
