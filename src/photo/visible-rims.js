// A fit to the detector's landmarks includes camera- and detector-specific
// offsets. Check the actual material lines after binding the displacement field.
import {safeShape} from '../limits.js'
import {clamp,smooth} from '../rig.js'
import {Motion} from '../motion.js'
import {inspect} from './solver.js'
const {abs,hypot}=Math
const mean=a=>a.reduce((p,x)=>p+x,0)/a.length
const round=x=>Math.round(1000*x)/1000
function measure(stage,c,warp){
 const rig=stage.meshes.skin.userData.rig
 const cfg=safeShape(warp?{...c,character:warp}:c)
 stage.supportKey=null
 stage.field.solve(cfg)
 rig.bind(stage.field,cfg,stage.brushes)
 const a=new Motion().evaluate(0,{...c,nod:0,roll:0,yaw:0,gazeX:0,gazeY:0},null,0,false)
 rig.pose(a,null,null,true)
 const P=rig.pos,L=stage.chart.lashes,n=stage.chart.head.count
 const at=(t,k,axis)=>{
   const i=6*(t*n+Math.round(k*(n-1)))
   return P[3*L[i]+axis]*L[i+3]+P[3*L[i+1]+axis]*L[i+4]+P[3*L[i+2]+axis]*L[i+5]
 }
 return [0,2].map(t=>{
   const upper=k=>at(t,k,1),lower=k=>at(t+1,k,1)
   const center=k=>.5*(upper(k)+lower(k))
   const width=abs(at(t,1,0)-at(t,0,0))
   return {width,axis:center(1)-center(0),gap:mean([.40,.48,.56,.64].map(k=>upper(k)-lower(k))),bow:.5*(lower(.19)+lower(.81))-lower(.5)}
 })
}
export function visibleRims(stage,model,q,old,enabled){
 const v=q.views[0],im=v?.image
 if(!stage.chart?.lashes||!enabled[0]||!q.learned||q.learned.raw||!im||im.synthetic||v.profile||v.manualTurn||v.rimOnly||Math.abs(v.yaw)>28||im.excluded?.strokes?.length)return
 if(q.views.slice(1).some(t=>t.manualTurn||t.image?.excluded?.strokes?.length||Object.keys(t.image?.edits||{}).length||Object.keys(t.image?.turnEdits||{}).length))return
 if(Object.keys(im.edits||{}).length||Object.keys(im.turnEdits||{}).length)return
 const p=im.points,c=q.solution
 const span=hypot(p[473][0]-p[468][0],p[473][1]-p[468][1])
 if(!(span>41))return
 const C=(p[473][0]-p[468][0])/span,S=(p[473][1]-p[468][1])/span
 const across=(a,b)=>(p[b][0]-p[a][0])*C+(p[b][1]-p[a][1])*S
 const rise=(a,b)=>(p[b][0]-p[a][0])*S-(p[b][1]-p[a][1])*C
 const obs=[[133,33,159,145,153,144],[362,263,386,374,380,373]].map(([i,o,u,l,a,b])=>{
   const w=abs(across(i,o)),low=abs(across(a,b))
   // Where the canthus has a long tear duct or a shadow from a lens,
   // the lower margin carries more signal than the two extreme points.
   return {axis:.36*rise(i,o)/w+.64*rise(a,b)/low,gap:rise(l,u)/w,w}
 })
 if(obs.some(o=>!(o.gap>.126&&o.gap<.54&&abs(o.axis)<.36&&o.w>15)))return
 const gain=(q.views.length>1?.72:1)*smooth(41,106,span)*(1-smooth(10,28,abs(v.yaw)))
 const mesh=measure(stage,c,q.volume)
 const updates={}
 for(let j=0;j<2;j++){
   const row=obs[j],m=mesh[j]
   const target=m.width*clamp(row.axis-.021*smooth(.17,.28,row.gap),-.22,.25)
   const tilt=clamp(m.axis-target,-2.55,2.55)*gain
   // A lash root is outside the visible wet line. Fit a trimmed central
   // band, never scaling the iris or using the entire orbit as an eyelid.
   const gap=clamp(m.gap-m.width*row.gap*.874,-1.22,1.38)*gain
   const bow=clamp(m.width*row.gap*.063-m.bow,-.22,.56)*gain
   const d={innerEyeY:.176*tilt,slant:-.185*tilt,upperLid:-.277*gap-.069*gain,
            lowerLid:.21*gap+.139*bow-.021*gain,lowerArc:-.30*bow-.113*gain,eyeSize:-.063*gap}
   for(let [k,x] of Object.entries(d))(updates[k]??=[]).push(x)
 }
 for(let [key,u] of Object.entries(updates)){
   const edit=mean(u)
   if(!Number.isFinite(edit))continue
   const limit=.97-abs(c[key+'Bias']||0)
   c[key]=round(clamp((c[key]||0)+edit,-limit,limit))
   if(!q.vars.includes(key))q.vars.push(key)
   if(!q.changed.includes(key)&&Math.abs(c[key]-(old[key]||0))>.0004)q.changed.push(key)
 }
 q.after=inspect(model,q,c,1,q.volume)
 if(__FORMA_TEST__)q.eyeStats={obs,mesh,updates,final:measure(stage,c,q.volume)}
}
// An ear has much less exposed area than a cheek. Measure the free upper
// helix against the nearby temple, separately from the head's overall width.
export function helixSupport(views,photos,sol,prior){
 const v=views[0],im=photos[0],p=im?.points
 if(!v?.spatial||views.length!==1||!p||im.synthetic||im.profile||Math.abs(v.L.yaw)>20||Object.keys(im.headEdits||{}).length||im.excluded?.strokes?.length)return
 const dist=hypot(p[473][0]-p[468][0],p[473][1]-p[468][1])
 if(dist<65)return
 const evidence=[-1,1].map((s,j)=>{
   const eye=p[j?473:468],temple=p[j?356:127]
   const samples=v.obs.filter(x=>x.zone==='ear'&&x.kind==='skin'&&x.target&&x.weight>.24&&s*(x.target[0]-eye[0])>0&&x.target[1]>eye[1]-.17*dist&&x.target[1]<eye[1]+.29*dist)
   if(samples.length<4)return null
   const gaps=samples.map(x=>s*(x.target[0]-temple[0])/dist).sort((a,b)=>a-b)
   return gaps[Math.floor(gaps.length*.56)]
 })
 if(evidence.includes(null))return
 const strength=smooth(.147,.273,mean(evidence))*(1-smooth(7,20,abs(v.L.yaw)))*(1-smooth(.072,.176,abs(evidence[0]-evidence[1])))
 if(!strength)return
 // Separate lateral flare from scale and from the depth of the root.
 // Frontal evidence cannot uniquely measure fore/aft travel, so leave
 // that depth at the value supplied by the artist.
 for(const [k,q] of Object.entries({helixTurn:.33,ears:.19,earWidth:.094})){
   if(!Number.isFinite(sol[k]))continue
   const budget=Math.max(0,.79-abs(sol[k+'Bias']||0))
   const target=Math.min(budget,Math.max(sol[k],(prior[k]||0)*.53+q))
   sol[k]=round(sol[k]+(target-sol[k])*strength)
 }
}
