// Regularized inverse graphics. Each view gets its own pose and scale. Only a
// shared vector of visible measurements is passed to the anatomical forward rig.
import {balance}from './lower-envelope.js'
import {conditioned,uncertainty}from './learned.js'
import {useSides}from './turn.js'
import {depthStart}from './start-depth.js'
import {projectedVolume}from '../lib/registration.js'
import {applyGNMStickyLipsPrior}from './gnm-perception.js'
import {compensate} from './response.js'
import {clamp,rad}from '../rig.js'
import {isPaired}from '../cranial.js'
import {safeShape}from '../limits.js'
import {commonBand}from '../tuning.js'
import {prepare,geometry,project,report,getRegion,groupMap,isRim}from './model.js'
const controls={
 eyeSize:.48,spacing:.43,eyeLevel:.42,innerEyeX:.59,innerEyeY:.44,outerEyeX:.51,slant:.4,
 upperLid:.53,lowerLid:.5,upperArc:.22,lowerArc:.19,browInner:.37,browArch:.43,browTail:.42,
 browHeight:.51,browSpan:.46,browLength:.46,browBody:.36,
 noseRootY:.26,alar:.58,nasal:.34,tipWidth:.36,rootWidth:.38,wingY:.43,noseLength:.52,columella:.29,rotation:.31,nostril:.23,
 mouthLevel:.49,mouthWidth:.57,philtrum:.54,upperLip:.64,lowerLip:.63,lipCurve:.29,cornerLevel:.41,lipPeak:.37,lipSide:.35,
 chin:.54,chinWidth:.59,jawDrop:.43,mandible:.52,lowerFace:.4,width:.39,jawArc:.42,
 chinRound:.46,jawRound:.42,cheekX:.29,cheekY:.37,malarX:.29,zygoma:.46,malar:.43,cheekFill:.37,cheekLower:.3,ramus:.23,jowl:.23,masseter:.25,
 midHeight:.42,lowerHeight:.44,temple:.22,
 // Nuisance expression variables separate eye and jaw opening from resting shape.
 smile:.36,squint:.29,jaw:.18,part:.19,round:.13,raise:.2,knit:.21
}
const sideKeys={bridge:.54,tip:.57,eyeDepth:.31,wingZ:.27,chinOut:.56,lipDepth:.42,lipSupport:.4,upperDepth:.34,lowerDepth:.34,cornerDepth:.28,maxilla:.29,gonialShape:.36,mentalPad:.33,browBone:.28,malarPad:.23,buccalPad:.21,jawEdge:.19}
const biasKeys=['eyeLevel','innerEyeX','innerEyeY','outerEyeX','upperLid','lowerLid','slant','browHeight','browArch','browTail','wingY','alar','cornerLevel','mouthWidth','mandible','jawArc','cheekLower','zygoma']
const square=x=>x*x
const clip=(x,a,b)=>Math.min(b,Math.max(a,x))
const lerp=(a,b,t)=>a+(b-a)*t
// Model the photographed opening as a transient pose. A large gap must
// not be absorbed into the philtrum, resting lip thickness or chin length.
function opening(image){
 const p=image.points
 if(!p||image.profile||p.length<469)return 0
 const d=(i,j)=>Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1])
 const gap=d(13,14)*.58+(d(82,87)+d(312,317))*.21
 const projected=Math.max(4,d(33,263))
 return clip(gap/projected,0,.38)
}
function prior(image){
 const e=image.expression||{}
 const mean=k=>.5*((e[k+'Left']||0)+(e[k+'Right']||0))
 const jaw=clip(e.jawOpen||0,0,1),smile=mean('mouthSmile')
 return {
  smile:clip(smile*.88-mean('mouthFrown')*.35,-.46,.79),jaw:jaw*.5,part:jaw*.51,squint:mean('eyeSquint')*.32,
  round:(e.mouthPucker||0)*.65,raise:(e.browInnerUp||0)*.21+mean('browOuterUp')*.48,knit:mean('browDown')*.5
 }
}
export function variables(model,views,current,opts){
 const vars=[]
 function add(k,a,b,x,sd,from,meta={}){
   vars.push({k,a,b,x:clip(x,a,b),mean:clip(from??x,a,b),sd,...meta})
 }
 for(let [n,v]of views.entries()){
  const quality=v.profile?.83:1
  for(let i=0;i<6;i++){
   if(v.profile&&i>=4)continue
   const limit=[180,180,.29,.32,(v===views[0]?9:14)*rad,14*rad][i]*quality
   const d=[45.,45.,.059,.046,3.37*rad,4.5*rad][i]
   add('cam.'+n+'.'+i,v.cam[i]-limit,v.cam[i]+limit,v.cam[i],d,v.cam[i],{view:n,component:i})
  }
 }
 const K={...controls},asym=opts.asymmetry
 if(views.length>1){
  const inferred=views.slice(1).every(v=>v.image.synthetic)
  for(const [key,sigma]of Object.entries(sideKeys))K[key]=inferred?sigma*.57:sigma
 }
 if(asym){
  Object.assign(K,{noseRootX:.23,noseOffset:.35,lipOffset:.27,chinOffset:.24})
  for(let k of biasKeys)if(isPaired(k))K[k+'Bias']=.245
 }
 if(opts.spatial){
   Object.assign(K,{browTurn:.22,malarTurn:.29,cheekTurn:.30,jawTurn:.30,ramusWidth:.22,earHollow:.2,ramusDepth:.17,jawTaper:.28,jawSlope:.22,orbitTurn:.19,malarSweep:.26})
   if(views.some(v=>v.manualTurn)){
     for(const k of ['browTurn','orbitTurn','malarTurn','malarSweep','cheekTurn','jawTurn','jawTaper','jawSlope'])K[k]=.61
     if(asym)for(const k of ['browTurn','orbitTurn','malarTurn','malarSweep','cheekTurn','jawTurn','jawTaper','jawSlope'])K[k+'Bias']=.37
   }
 }
 const aperture=opening(views[0].image)
 const P=applyGNMStickyLipsPrior(aperture,prior(views[0].image))
 const open=clip((aperture-.025)/.17,0,1)
 if(open>.02){
  K.jaw+=.28*open;K.part+=.15*open
  K.lipRaise=.14+.14*open;K.wide=.13+.10*open
  P.lipRaise=.25*open
  P.wide=.22*open*(views[0].image.expression?.mouthStretchLeft||0)
  P.jaw=lerp(P.jaw,clip(aperture*3.42,0,.88),open*.70)
  P.part=lerp(P.part,clip(aperture*2.5,0,.90),open*.55)
 }
 const disabled=opts.regions||[]
 for(let [k,sd]of Object.entries(K)){
  const plain=k.replace(/Bias$/,''),g=getRegion(k)
  if(!model.columns[plain]||disabled[g]===false)continue
  const fixed=plain!==k
  const [lo,hi]=fixed?[-.39,.39]:g===4?[k==='smile'?-.31:0,k==='jaw'?.43+.55*open:k==='smile'?.84:k==='part'?.69+.27*open:.69]:commonBand(k)
  const prev=current[k]||0
  const mean=g===4?P[k]??0:opts.start==='current'?prev:0
  const std=sd*(fixed?.88:g===4?.87:1.06)
  add(k,Math.min(lo,prev),Math.max(hi,prev),g===4?mean:prev,std,mean,{group:g})
 }
 return vars
}
// Positive definite normal equations with diagonal regularization and LM damping.
export function solveSPD(A,b,n){
 for(let r=0;r<n;r++){
  for(let j=0;j<=r;j++){
   let v=A[r*n+j]
   for(let k=0;k<j;k++)v-=A[r*n+k]*A[j*n+k]
   if(r===j)A[r*n+r]=Math.sqrt(Math.max(v,1e-10))
   else A[r*n+j]=v/A[j*n+j]
  }
 }
 const out=Float64Array.from(b)
 for(let r=0;r<n;r++){
  let d=out[r]
  for(let k=0;k<r;k++)d-=A[r*n+k]*out[k]
  out[r]=d/A[r*n+r]
 }
 for(let r=n-1;r>=0;r--){
  let d=out[r]
  for(let k=r+1;k<n;k++)d-=A[k*n+r]*out[k]
  out[r]=d/A[r*n+r]
 }
 return out
}
export const evaluate=(model,c)=>{
 const t=safeShape(c)
 // eyeSize already includes the orbital rim derivative in the precomputed columns.
 t.orbit=(t.orbit||0)-.43*(t.eyeSize||0)
 t.orbitBias=(t.orbitBias||0)-.43*(t.eyeSizeBias||0)
 return geometry(model,t)
}
// Detector offsets for this exact mesh, expression, lighting and eyewear.
// The capture camera has a known projection, so no photograph-specific pose
// is folded into the rig. Cap discrepancies on the occluding silhouette.
export function calibrate(model,c,det,yaw=0,gain=.87){
 const P=evaluate(model,c)
 const setup={ids:Array.from({length:478},(_,i)=>i),distance:model.D}
 const p=project(model,P,[0,0,0,0,yaw*rad,0],setup)
 const inv=(model.D-63.7)*2*Math.tan(rad*6.7)/det.h
 const offsets=new Float64Array(956)
 for(let j=0;j<478;j++){
  const x=(det.points[j][0]-det.w*.5)*inv-p[2*j],y=(det.points[j][1]-det.h*.5)*inv-p[2*j+1]
  const weight=Math.min(1,6.2/Math.hypot(x,y))*gain
  offsets[2*j]=x*weight;offsets[2*j+1]=y*weight
 }
 return offsets
}
export function fit(model,images,current={},opts={}){
 const initial=current
 if(opts.depth&&opts.start==='current')current=depthStart(initial,opts.depth,opts.regions)
 const learned=conditioned(model,images,current,opts)
 if(learned)current=learned.values
 const views=images.map(im=>prepare(model,im,!!im.profile))
 const start={...current}
 if(opts.start==='base'){
  for(let g of groupMap)for(let k of g){
   if(opts.regions?.[getRegion(k)]===false)continue
   if(k in start)start[k]=0
   if(isPaired(k))start[k+'Bias']=0
  }
 }
 for(const view of views){
   compensate(view,start,opts.response??1)
   if(!view.profile){
    // Inner lip indicators have higher leverage when an aperture is visible.
    if(opts.rimOnly){
      let n=0
      for(const id of view.ids){
        if(!isRim(id)&&!view.image.edits?.[id])view.importance[2*id]=view.importance[2*id+1]=0
        if(view.importance[id*2]>0)n++
      }
      if(n<16)throw Error('可见轮廓点过少，请先检查遮挡，或取消「只用主点与轮廓」。')
      view.rimOnly=true
    }
    const k=clip((opening(view.image)-.025)/.095,0,1)
    for(const id of [13,14,82,87,312,317]){
     if(!view.image.edits?.[id])view.importance[2*id+1]*=1+2.2*k
    }
   }
 }
 for(const v of views)useSides(model,v,opts.spatial??0)
 const vars=variables(model,views,start,opts)
 if(learned){
   const info={realViews:images.filter(i=>!i.synthetic).length,raw:learned.raw,editGain:opts.editGain,corrected:images.some(im=>Object.keys(im.edits||{}).length),pinned:views.some(v=>v.manualTurn)}
   for(const q of vars)if(q.view===undefined)q.sd*=uncertainty(q.k,q.group,info)
 }
 const cams=vars.filter(q=>q.view!==undefined).length,N=vars.length
 let state=Float64Array.from(vars,q=>q.x)
 const lengths=views.map(v=>v.ids.length*2),M=lengths.reduce((a,b)=>a+b)
 const imp=Float64Array.from(views.flatMap((v,j)=>v.ids.flatMap(i=>[0,1].map(l=>v.importance[i*2+l]*(j===0?1:v.image.synthetic?.12/Math.max(1,images.filter(i=>i.synthetic).length):v.profile?(v.image.suggested&&!v.image.edits?.[i-478]?.22:1.19):.71)))))
 const baseW=Float64Array.from(imp)
 const pack=(x,base,startIndex=0)=>{
  let c={...base},cams=views.map(v=>[...v.cam])
  for(let i=startIndex;i<N;i++){
   let q=vars[i]
   if(q.view!==undefined)cams[q.view][q.component]=x[i]
   else c[q.k]=x[i]
  }
  return {c,cams}
 }
 const displacement=learned?.warp?projectedVolume(new Float64Array(model.P.length),model.P,learned.warp):null
 const evaluatePose=c=>{
    const P=evaluate(model,c)
    if(displacement)for(let j=0;j<P.length;j++)P[j]+=displacement[j]
    return P
 }
 const fixedGeometry=evaluatePose(start)
 function residual(x,camOnly=false){
  const {c,cams:local}=pack(x,start)
  const P=camOnly?fixedGeometry:evaluatePose(c)
  let y=new Float64Array(M),k=0
  for(let j=0;j<views.length;j++){
   let v=views[j]
   const points=project(model,P,local[j],v)
   for(let i of v.ids){y[k++]=points[2*i]-v.obs[2*i];y[k++]=points[2*i+1]-v.obs[2*i+1]}
  }
  return y
 }
 // Component-wise Huber, plus an anatomical editing prior. No similarity or
 // identity embedding is needed. Prevent expression cues from moving skull depth.
 const loss=(r,x,n)=>{
  let c=0
  for(let i=0;i<M;i++){
   const a=Math.abs(r[i])
   c+=imp[i]*(a>2.5?5.*a-6.25:a*a)
  }
  for(let i=0;i<n;i++)c+=square((x[i]-vars[i].mean)/vars[i].sd)
  return c
 }
 const fitPath=[]
 const step=(cameraOnly,iters)=>{
  const n=cameraOnly?cams:N
  let lambda=.035
  for(let it=0;it<iters;it++){
   const r=residual(state,cameraOnly),old=loss(r,state,n)
   fitPath.push(+old.toFixed(4))
   for(let i=0;i<M;i++)baseW[i]=imp[i]*Math.min(1,2.5/Math.max(.0001,Math.abs(r[i])))
   let cols=[]
   for(let j=0;j<n;j++){
    const h=j<cams?.00012:.0023
    const q=state[j];state[j]=q+h
    const v=residual(state,cameraOnly)
    state[j]=q
    for(let i=0;i<M;i++)v[i]=(v[i]-r[i])/h
    cols.push(v)
   }
   let H=new Float64Array(n*n),rhs=new Float64Array(n),v=new Float64Array(M)
   // Preserve row order and skip only zero contributions. A local
   // control (or a camera for a different view) has very sparse support.
   const nonzero=new Uint32Array(M)
   for(let j=0;j<n;j++){
    let col=cols[j],b=0,m=0
    for(let i=0;i<M;i++){
     const s=col[i]*baseW[i];b+=s*r[i];v[i]=s
     if(s!==0)nonzero[m++]=i
    }
    for(let z=0;z<=j;z++){
      let t=0,p=cols[z]
      if(m<M*.65){
       for(let a=0;a<m;a++){
        const i=nonzero[a];t+=p[i]*v[i]
       }
      }else for(let i=0;i<M;i++)t+=p[i]*v[i]
      H[n*j+z]=H[n*z+j]=t
    }
    const rng=vars[j],penalty=1/square(rng.sd)
    rhs[j]=-b-(state[j]-rng.mean)*penalty
    H[n*j+j]+=penalty
   }
   // Resolve the reduced system after locking outward-moving variables on a bound.
   let solved=null,frozen=new Set()
   for(let active=0;active<4;active++){
    let A=H.slice(),B=rhs.slice()
    for(let j=0;j<n;j++){
     A[j*n+j]*=1+lambda
     if(frozen.has(j)){
      for(let i=0;i<n;i++){A[j*n+i]=0;A[i*n+j]=0}
      A[j*n+j]=1;B[j]=0
     }
    }
    solved=solveSPD(A,B,n)
    let prev=frozen.size
    for(let j=0;j<n;j++){
     if(state[j]<=vars[j].a+1e-7&&solved[j]<0||state[j]>=vars[j].b-1e-7&&solved[j]>0)frozen.add(j)
    }
    if(frozen.size===prev)break
   }
   let better=false,best=old
   for(let scale=1;scale>=.031;scale*=.5){
    let next=state.slice()
    for(let j=0;j<n;j++)next[j]=clip(state[j]+scale*solved[j],vars[j].a,vars[j].b)
    const score=loss(residual(next,cameraOnly),next,n)
    if(Number.isFinite(score)&&score<old){
      state=next;better=true;best=score;lambda=Math.max(.0005,lambda*.47);break
    }
   }
   if(!better)lambda*=10.
   if(better&&Math.abs(best-old)<.000025*Math.max(1,old)||lambda>50)break
  }
 }
 step(true,8)
 const orig=pack(state,start).cams
 const ref=learned?evaluate(model,initial):fixedGeometry
 const before=views.map((v,j)=>report(model,ref,v,orig[j]))
 // A detector can move even on repeated renders of one face, e.g. when
 // the hairstyle changes. Reduce only poorly supported edits. An explicit
 // landmark correction or a real, conflicting second view bypasses this.
 const observations=views.map((v,i)=>v.image.synthetic?null:before[i]).filter(Boolean)
 const pinned=views.some(v=>v.manualTurn)||images.some(p=>p.profile&&!p.suggested||Object.keys(p.edits||{}).length)
 if(!pinned&&observations.length&&opts.noise!==false){
   for(let j=cams;j<N;j++){
     const q=vars[j],g=q.group
     const d=Math.max(...observations.map(t=>(t.averages[4]||0)*.62+(t.averages[g]??t.averages[4]??0)*.38))
     const h=clip((d-.34)/1.31,0,1),alpha=h*h*(3.-2*h)
     const x=start[q.k]||0
     if(g===4){
       q.mean=clip(lerp(x,q.mean,alpha),q.a,q.b)
       state[j]=q.mean
     }
     q.sd*=.082+.918*alpha
   }
 }
 const same=!views.some(v=>v.manualTurn)&&before.every(p=>p.averages[4]<.025)
 if(!same)step(false,14)
 let {c:solution,cams:post}=same?{c:{...start},cams:orig}:pack(state,start)
 const lower=learned&&!learned.raw&&!pinned&&views.length===1&&opts.spatial?
   balance(model,views[0],post[0],solution,evaluatePose,solveSPD,opts):null
 for(let k of Object.keys(solution)){
  if(!k.endsWith('Bias')||!vars.some(q=>q.k===k))continue
  const plain=k.slice(0,-4)
  const room=Math.max(0,1-Math.abs(solution[plain]||0))
  solution[k]=clip(solution[k],-room,room)
 }
 for(let k of Object.keys(solution)){
  if(!Number.isFinite(solution[k]))throw Error('无法稳定拟合这张照片，请尝试正面近照')
  if(!same&&vars.some(q=>q.k===k))solution[k]=+solution[k].toFixed(3)
 }
 const after=views.map((v,j)=>report(model,evaluatePose(solution),v,post[j]))
 const changed=Object.keys(solution).filter(k=>getRegion(k)>=0&&Math.abs((initial[k]||0)-solution[k])>.001)
 return {learned,lower,spatial:opts.spatial||0,before,after,vars:vars.filter(q=>q.k.indexOf('cam.')!==0).map(q=>q.k),start:initial===current?start:{...initial},solution,changed,fitPath,views,orig,post}
}
export function mixFit(current,result,blend,enabled){
 const c={...current}
 for(let k of result.changed){
  let g=getRegion(k)
  if(g<0||enabled?.[g]===false)continue
  c[k]=+lerp(current[k]||0,result.solution[k],clamp(blend)).toFixed(3)
 }
 return c
}
export function inspect(model,result,c,blend=1,warp=null){
 const P=projectedVolume(evaluate(model,c),model.P,warp)
 return result.views.map((v,i)=>report(model,P,v,result.post[i].map((a,j)=>lerp(result.orig[i][j],a,blend))))
}
