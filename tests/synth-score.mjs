// Evaluate observation and registration on Microsoft's rendered Face Synthetics
// example images. The reference parser labels are never an input to fitting.
import fs from 'node:fs'
import {projectedVolume}from '../src/lib/registration.js'
import {alignVolume}from '../src/photo/field.js'
import {createRequire}from'node:module'
import {getPhoto,read,baseline,model,models,shell,projection,recover,labDir}from '../engine/photo-lab.mjs'
const {PNG}=createRequire(import.meta.url)('../node_modules/playwright-core/lib/utilsBundle.js')
const frames=read(labDir+'/results.json')
const set=process.env.SET||'synthetic',out='build/v75/'+set+'/'
const job=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
fs.mkdirSync(out,{recursive:true})
const measure=(d,gt,labels,eye)=>{
 const m=d.part&&fs.readFileSync(labDir+'/'+d.id+'.bin')
 const {w,h}=d
 if(!m||m.length!==w*h||w!==512||h!==512)throw Error('Expected original resolution')
 let hair=0,overlap=0,total=0,wrong=0,coveredEar=0,ear=0,shadow=0,hat=0,brow=0
 for(let i=0;i<w*h;i++){
  const g=labels[i*4],a=m[i]
  if(g===255)continue
  if(g===13){hair++;if(a===1)overlap++;if(a===3)wrong++}
  if(g===13||a===1)total++
  if(g===17)hat++
  if(g===5||g===6)brow++
  if(g===7||g===8){ear++;if(a===3||a===2)coveredEar++;if(a===1)shadow++}
 }
 return {hair,overlap,total,wrong,ear,coveredEar,shadow,hat,brow}
}
const binned=(labels,d,fit)=>{
 const v=fit.h.views[0],L=v.L,m=fit.h.mesh
 const posed=fit.h.final.slice()
 const field=alignVolume(model,fit.q,Array(6).fill(true),true)
 if(field)projectedVolume(posed,m.base,field)
 const after=projection.contour(m,posed,L)
 const rest=projection.contour(m,fit.h.rest,L)
 const w=d.w,h=d.h
 const details=[]
 for(let q of v.obs){
   const k=q.k,a=Math.abs(projection.theta(k))
   if(!q.fit||a>110)continue
   const labelAt=r=>{
     const x=Math.round(L.ox+L.dx[k]*r),y=Math.round(L.oy+L.dy[k]*r)
     return x<0||y<0||x>=w||y>=h?-1:labels[(y*w+x)*4]
   }
   // Follow the ray through the person to the first stable background.
   // Only evaluate a projected skull against an exposed skin/background edge.
   const start=Math.floor(.42*rest.radius[k])
   let edge=-1,inside=0,mark=-1
   for(let r=start;r<=Math.hypot(w,h);r++){
     const t=labelAt(r)
     if(t<0)break
     if(t>0&&t<19){inside++;mark=t;continue}
     if(inside>5&&t===0&&labelAt(r+1)===0&&labelAt(r+2)===0){edge=r-.5;break}
   }
   const type=edge<0?'crop':mark===1?'skin':mark===7||mark===8?'ear':mark===13?'hair':mark===17?'hat':'other'
   const accepted=q.kind==='skin'&&!!q.weight&&!!q.target
   const observed=accepted?Math.hypot(q.target[0]-L.ox,q.target[1]-L.oy):null
   const error=accepted&&edge>0?Math.abs(edge-observed):null
   details.push([k,type,q.zone,accepted?1:0,q.kind,error==null?null:+error.toFixed(3),edge<0?null:+Math.abs(rest.radius[k]-edge).toFixed(3),edge<0?null:+Math.abs(after.radius[k]-edge).toFixed(3)])
 }
 return details
}
const ids=Object.keys(frames).sort()
for(let i=job;i<ids.length;i+=jobs){
 const id=ids[i],d=frames[id];d.id=id
 if(fs.existsSync(out+id+'.json')&&!process.env.REPLACE)continue
 const path=d.path.slice(0,-4)
 const gt=fs.readFileSync(path+'_ldmks.txt','utf8').trim().split(/\r?\n/).map(t=>t.trim().split(/\s+/).map(Number))
 const labels=PNG.sync.read(fs.readFileSync(path+'_seg.png')).data
 const a=gt[36],b=gt[45],x=b[0]-a[0],y=b[1]-a[1]
 const eye=Math.hypot(x,y)
 const ratio=((gt[30][0]-a[0])*x+(gt[30][1]-a[1])*y)/eye**2
 const front=ratio>.28&&ratio<.72&&eye>38
 const thin=measure(d,gt,labels,eye)
 const data={id,detected:!!d.obs,eye,ratio,front,...thin}
 if(d.obs){
   data.yaw=Math.atan2(d.obs.mat[8],d.obs.mat[10])*180/Math.PI
   const z=d.obs.points
   const gap=(n,t)=>Math.hypot(gt[n][0]-z[t][0],gt[n][1]-z[t][1])
   const pupil=Math.min(gap(68,468)+gap(69,473),gap(68,473)+gap(69,468))
   data.pupil=50*pupil/eye
   data.canthi=25*(gap(36,33)+gap(39,133)+gap(42,362)+gap(45,263))/eye
   data.nose=100*gap(30,4)/eye
   if(front&&Math.abs(data.yaw)<=20){
     const p=getPhoto(id)
     if(p.appearance){
      const fit=recover([p],baseline,{enabled:Array(6).fill(true),asymmetry:true})
      data.bins=binned(labels,d,fit)
      data.state=p.appearance.scalp?.state;data.style=p.appearance.hair
     }
   }
 }
 fs.writeFileSync(out+id+'.json',JSON.stringify(data))
 if(i%40<jobs)console.log(job,i,ids.length)
}
