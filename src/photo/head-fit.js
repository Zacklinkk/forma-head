import {helixSupport}from './visible-rims.js'
import {profileScale}from './profile-scale.js'
import {projectedVolume}from '../lib/registration.js'
import {estimateVault,priors}from './vault.js'
import {clamp} from '../rig.js'
import {isPaired} from '../cranial.js'
import {commonBand} from '../tuning.js'
import {headCamera}from './head-view.js'
import {boundaryScan}from './head-scan.js'
import {surface,headKeys,earKeys,contour,changedSurface,rays,theta}from './head-surface.js'
import {solveSPD}from './solver.js'

// Shape constraints act only after the face camera and expression have been
// separated. In particular a high bun cannot become a tall cranium.
const sigma={crown:.40,skullWidth:.42,templeSpan:.27,foreheadHeight:.27,foreheadDepth:.31,
 occiput:.38,occiputHigh:.25,occiputLow:.23,earUp:.34,earScale:.35,
 ears:.29,earWidth:.27,earLobe:.21,earTop:.17,earForward:.23,earTilt:.21,earRoot:.33,helixTurn:.28,earJoin:.29}
const engines=new WeakMap()
export function headEngine(stage){
 if(!engines.has(stage))engines.set(stage,surface(stage.meshes.skin.userData.rig,stage.field))
 return engines.get(stage)
}
function evidence(mesh,shape,model,face,old,photos,base,provisional=null,reliable=0){
 return photos.map((image,j)=>{
   if(!image.profile&&provisional)return provisional[j]
   const raw=headCamera(model,face.views[j],face.post[j],old,base,image,face.learned?.warp)
   const L=provisional?profileScale(mesh,shape,image,face.views[j],face.post[j],raw):raw
   const line=contour(mesh,shape,L)
   const obs=boundaryScan(image,line)
   const weight=image.synthetic?.024/Math.max(1,photos.filter(q=>q.synthetic).length):j===0?1:image.profile?(image.suggested&&!Object.keys(image.edits||{}).length?(reliable>=2?.14:reliable?.27:.61):.96):.76
   const tags={skin:0,hair:0,crop:0,obstacle:0,omit:0,unknown:0,edit:0}
   for(const u of obs)if(u.fit)tags[u.kind]++
   return {spatial:face.spatial,L,obs,weight,tags,reference:line.radius,synthetic:!!image.synthetic}
 })
}
function rows(mesh,P,views,keys,delta){
 const records=priors(views[0]?.prior,keys,delta)
 // Joint expansion of the helix and whole ear is poorly conditioned from
 // a frontal view. Constrain the total excursion along their shared axis,
 // leaving traced points and genuinely oblique evidence free to override it.
 if(views[0]?.spatial&&!views.some(v=>v.obs.some(t=>t.kind==='edit'&&t.zone==='ear'))){
    const ed=keys.map(k=>({ears:6.6,earScale:2.1,earWidth:4.3,helixTurn:2.5})[k]||0)
    const q=ed.reduce((a,u,j)=>a+u*delta[j],0)
    const angle=Math.max(...views.map(v=>v.synthetic?0:Math.abs(v.L.yaw)))
    const w=(angle<22?.39:.14)
    records.push({values:ed,e:-q,weight:w,cap:7.2})
 }
 const summary=[]
 for(let v of views){
   const curve=contour(mesh,P,v.L),L=v.L
   const side=Math.abs(L.yaw)
   const tops=v.obs.filter(u=>u.kind==='skin'&&Math.abs(theta(u.k))<=25)
   const apex=tops.length>=8&&tops.some(u=>Math.abs(theta(u.k))<=9)
   const rear=v.obs.filter(u=>u.kind==='skin'&&u.zone==='back').length>=7
   let total=0,dist=0
   for(const q of v.obs){
     const k=q.k
     // A sparse, close-cropped fringe bounds the scalp. It supplies
     // an interval with a small clearance, never a fixed skin landmark.
     const interval=v.spatial&&v.prior?.state==='sparse'&&q.kind==='hair'&&q.hair&&q.zone!=='ear'&&
       Math.abs(theta(k))>23&&Math.abs(theta(k))<74&&v.prior.reliability>.18
     if(!interval&&(!q.target||!q.weight))continue
     const hit=interval?q.hair:q.target
     const X=hit[0]-L.ox,Y=hit[1]-L.oy
     const goal=X*L.dx[k]+Y*L.dy[k]
     const diff=(goal-curve.radius[k])/L.mag
     const e=interval?diff-clamp(diff,2.2,6.1):diff
     const manual=q.kind==='edit'
     const weight=interval?(Math.abs(diff)>17?0:.084)*v.prior.reliability:(manual&&!v.synthetic?1:v.weight)*q.weight*(manual?1:.21)
     const values=keys.map(key=>{
       const code=key.replace(/Bias$/,'')
       const ear=earKeys.includes(code)
       // Outer ears constrain ears. Their width alone cannot explain
       // the width of a hair-covered cranial vault.
       const coupled=v.spatial&&q.zone==='ear'&&['templeSpan','skullWidth'].includes(code)
       if(!coupled&&(q.zone==='ear')!==ear)return 0
       if(!v.spatial&&code==='templeSpan')return 0
       if(!manual&&code==='crown'&&!apex)return 0
       if(code.startsWith('occiput')&&(side<26||!manual&&!rear))return 0
       if(code==='foreheadDepth'&&side<20)return 0
       if(code==='earForward'&&side<20)return 0
       const g=curve.gradient(k,mesh.columns[code])/L.mag
       const sign=code===key?1:Math.sign(mesh.base[curve.pair[k*2]*3])
       return isFinite(g)?sign*clamp(g,-27,27)*(coupled?.68:1):0
     })
     if(!manual&&!interval){dist+=Math.abs(e)*L.mag;total++}
     records.push({e,values,weight,cap:manual?9:2.15})
   }
   // Interior forehead points are much less certain than an exposed
   // skin edge. They can only inform the frontal surface, never the crown
   // or head width without corroborating evidence on the real image.
   for(const marker of L.forehead||[]){
     if(!marker||marker.far&&!marker.edited)continue
     for(const axis of [0,1]){
       const slope=k=>marker.derivatives[k]?.[axis]||0
       const values=keys.map(k=>{
         if(k==='foreheadHeight')return slope(k)
         if(k==='foreheadDepth'&&side>24)return slope(k)
         if((k==='skullWidth'||v.spatial&&k==='templeSpan')&&(marker.edited||!v.synthetic&&v.prior&&!v.prior.visible))return slope(k)
         return 0
       })
       if(Math.max(...values.map(Math.abs))<.4)continue
       const e=(marker.sample[axis]-marker.pred[axis])/L.mag-values.reduce((d,x,i)=>d+x*delta[i],0)
       records.push({e,values,weight:v.weight*(marker.edited?6.45:.023),cap:marker.edited?9:2.15})
     }
   }
   summary.push({count:total,pixels:total?dist/total:null})
 }
 return {records,summary}
}
function minimize(mesh,P0,base,views,asymmetry){
 const keys=headKeys.slice()
 if(asymmetry){
   for(const key of ['skullWidth','ears','earUp','earScale','earWidth','earLobe'])
    if(isPaired(key))keys.push(key+'Bias')
 }
 const n=keys.length
 const current=Float64Array.from(keys,k=>base[k]||0)
 const sd=keys.map(k=>views[0]?.spatial?({earWidth:.158,ears:.204,earScale:.295,templeSpan:.41}[k]??sigma[k]??.16):(sigma[k]??.16))
 const limits=keys.map((k,i)=>{
   const [a,b]=k.endsWith('Bias')?[-.35,.35]:commonBand(k)
   return [Math.min(a,current[i]),Math.max(b,current[i])]
 })
 const apply=state=>{
   const v={...base}
   for(let i=0;i<n;i++){
     const name=keys[i],k=name.replace(/Bias$/,'')
     const room=k===name?1:Math.max(0,1-Math.abs(v[k]||0))
     v[name]=clamp(state[i],-room,room)
   }
   return v
 }
 function evaluate(x){
   const P=changedSurface(mesh,P0,base,apply(x))
   const q=rows(mesh,P,views,keys,x.map((v,i)=>v-current[i]))
   let loss=0
   for(const {e,cap,weight}of q.records){
     const d=Math.abs(e)
     loss+=weight*(d>cap?cap*(2*d-cap):d*d)
   }
   for(let i=0;i<n;i++)loss+=((x[i]-current[i])/sd[i])**2
   return {...q,loss}
 }
 let state=current.slice(),curr=evaluate(state),initial=curr
 const history=[curr.loss]
 for(let it=0;it<6&&curr.loss>.00001;it++){
   const H=new Float64Array(n*n),rhs=new Float64Array(n)
   for(const {values:j,e,cap,weight} of curr.records){
     const w=weight*Math.min(1,cap/Math.max(.0001,Math.abs(e)))
     for(let a=0;a<n;a++)if(j[a]){
       rhs[a]+=j[a]*e*w
       for(let b=0;b<n;b++)H[n*a+b]+=j[a]*w*j[b]
     }
   }
   for(let i=0;i<n;i++){
     const pen=1/(sd[i]**2)
     rhs[i]-=pen*(state[i]-current[i])
     H[i*n+i]=(H[i*n+i]+pen)*1.006
   }
   const step=solveSPD(H,rhs,n)
   let improved=false
   for(let f=1;f>=.125;f*=.5){
     const x=state.map((v,i)=>clamp(v+step[i]*f,...limits[i]))
     const candidate=evaluate(x)
     if(candidate.loss<curr.loss-1.e-5){
       improved=(curr.loss-candidate.loss)>.001*Math.max(curr.loss,1)
       state=x;curr=candidate;history.push(curr.loss);break
     }
   }
   if(!improved)break
 }
 const final=apply(state),values={}
 for(const k of keys)values[k]=Math.abs(final[k]-(base[k]||0))<.001?base[k]||0:+final[k].toFixed(3)
 return {values,history,before:initial.summary,after:curr.summary,keys}
}
export function solveHead(model,mesh,face,photos,old,{enabled=true,asymmetry=false,brushes=[],rest=null,prior=true,hairPrior=true}={}){
 const base={...face.solution}
 for(const k of headKeys){
   base[k]=old[k]||0
   if(isPaired(k))base[k+'Bias']=old[k+'Bias']||0
 }
 const prev=face.head?.snapshot===face.post?face.head:null
 const bare=prev?.bare||mesh.at(base,brushes)
 const P=prev?.P||(face.learned?.warp?projectedVolume(bare.slice(),mesh.base,face.learned.warp):bare)
 let views=evidence(mesh,P,model,face,old,photos,base)
 if(views.length)views[0].prior=estimateVault(photos[0],views[0],base,{prior,hairPrior})
 // A premarked profile's camera and the shape of the rear cranium are
 // coupled. First use the other cameras to estimate shape. Align the side
 // against this shape, keeping any real, independently observed rims.
 if(photos.some(p=>p.profile&&p.suggested&&!p.synthetic&&!Object.keys(p.headEdits||{}).length&&!Object.keys(p.edits||{}).length)){
   const core=views.filter((v,j)=>!photos[j].profile)
   const seed=minimize(mesh,P,base,core,asymmetry)
   const previous=changedSurface(mesh,P,base,{...base,...seed.values})
   const rear=core.filter(v=>!v.synthetic&&Math.abs(v.L.yaw)>26&&v.obs.filter(t=>t.kind==='skin'&&t.zone==='back').length>=7)
   views=evidence(mesh,previous,model,face,old,photos,base,views,rear.length)
 }
 const opt=minimize(mesh,P,base,views,asymmetry)
 if(enabled&&face.learned&&!face.learned.raw)helixSupport(views,photos,opt.values,base)
 for(const k of opt.keys)face.solution[k]=enabled?opt.values[k]:old[k]||0
 face.changed=[...new Set([...face.changed.filter(k=>!headKeys.includes(k.replace(/Bias$/,''))),
    ...opt.keys.filter(k=>Math.abs((old[k]||0)-face.solution[k])>.0005)])]
 const final=changedSurface(mesh,P,base,face.solution)
 const visual=face.learned?.warp?changedSurface(mesh,bare,base,face.solution):final
 face.head={snapshot:face.post,views,mesh,base,P,final,visual,bare,rest:rest||mesh.at(old,brushes),enabled,...opt}
 return face.head
}
export function headPlot(head,j,blend=1,warp=null){
 const {mesh,views,visual:final,rest}=head,v=views[j]
 if(!v)return
 let P=final
 if(blend<=0)P=rest
 else if(blend<1)P=final.map((x,i)=>x*blend+rest[i]*(1-blend))
 if(warp)P=projectedVolume(P.slice(),mesh.base,warp)
 const line=contour(mesh,P,v.L)
 const {points,L}=line
 const forehead=(L.forehead||[]).map(m=>{
   if(!m)return m
   const pred=m.pred.map((a,i)=>a+Object.keys(m.derivatives).reduce((x,k)=>x+m.derivatives[k][i]*((head.values[k]||0)-(head.base[k]||0)),0)*L.mag*blend*(head.enabled?1:0))
   return {...m,pred}
 })
 let score=head.after[j]
 if(warp){
   const m=v.obs.filter(q=>q.kind==='skin'&&q.target&&q.weight)
   if(m.length)score={count:m.length,pixels:m.reduce((e,q)=>e+Math.abs((q.target[0]-L.ox)*L.dx[q.k]+(q.target[1]-L.oy)*L.dy[q.k]-line.radius[q.k]),0)/m.length}
 }
 const result={...v,points,forehead,handles:[],rays,enabled:head.enabled,score,original:head.before[j]}
 for(let i=0;i<rays;i++){
   const m=v.obs[i],a=Math.abs(theta(i))
   if(!m.fit)continue
   if(i%6===0||m.kind==='edit'||m.zone==='ear'&&i%3===0&&a>82)result.handles.push(i)
 }
 return result
}
