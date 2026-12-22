// Separate the contribution of a fitted skull from the contribution of
// a groom. An observed outline alone cannot identify both. In particular,
// a high ponytail must never be treated as the upper edge of visible skin.
import {clamp,smooth} from '../rig.js'
import previous from '../lib/groom-sensitivity.json' with {type:'json'}
import profiles from '../lib/groom-detail.json' with {type:'json'}
import current from '../lib/salon-response.json' with {type:'json'}

function mismatch(row,sector){
 const dif=[]
 for(let i=0;i<sector.length;i++){
   const x=sector[i],ref=row?.shape?.[i]
   if(Number.isFinite(x)&&ref)dif.push(Math.abs(x-ref[0]))
 }
 if(dif.length<3)return Infinity
 dif.sort((a,b)=>a-b)
 return .5*(dif[(dif.length-1)>>1]+dif[dif.length>>1])
}

export function responseFor(id,sector){
 const old=previous[id],now=current[id]
 if(!now)return old
 // Former editions of a cut remain selectable. Prefer the current family
 // unless the measured bilateral outline clearly favours the older volume.
 return mismatch(old,sector)+3.5<mismatch(now,sector)?old:now
}

export function scalpConfidence(pick){
 if(!pick)return 0
 // The classification score can include a styling preference. Only the
 // measured silhouette contributes evidence for an occluded cranium.
 return smooth(.72,.93,pick.rawScore??pick.score??0)
}

export function remainingVolume(values,appearance,id,head,neutral){
 const view=head?.views?.[0]
 const prior=head?.enabled&&view?.prior
 // Keep the near and far contours together when the face turns. A
 // unilateral extension relative to the eye origin is not extra hair.
 // When only one temple is visible, fall back towards the chosen cut.
 const m=appearance.metrics,ref=profiles[id]
 if(view?.L&&m&&ref&&current[id]){
   const yaw=Math.abs(view.L.yaw||0),pitch=Math.abs(view.L.pitch||0)
   const away=smooth(2,10,yaw)
   if(away>0&&!m.sideClipped&&Number.isFinite(appearance.match?.sideVolume)){
     const d=Number.isFinite(m.bilateralWidth)?(m.bilateralWidth-ref.width)/24:0
     const target=(neutral.sideVolume||0)+.62*smooth(19,10,yaw)*d
     values.sideVolume=+clamp(values.sideVolume*(1-away)+target*away,-.75,.73).toFixed(3)
   }
   if(pitch>4&&!m.cropped&&Number.isFinite(appearance.match?.crownVolume)){
     const center=neutral.crownVolume||0
     values.crownVolume=+(center+(values.crownVolume-center)*smooth(17,4,pitch)).toFixed(3)
   }
 }
 if(!prior?.hairWeight||id!==prior.style||!prior.current)return
 const row=current[id]
 if(!row)return
 const trust=smooth(.02,.75,prior.hairWeight)
 for(let i=0;i<2;i++){
   if(i?appearance.metrics?.sideClipped:appearance.metrics?.cropped)continue
   const key=i?'sideVolume':'crownVolume'
   if(!Number.isFinite(appearance.match?.[key]))continue
   const u=values[key]-(neutral[key]||0)
   const [,h,w,z,,,,face,forehead,temple]=row.extent[i]
   const body=h*(values.crown||0)+w*(values.skullWidth||0)+z*(values.occiput||0)
     +clamp(face,-7,7)*(values.width||0)+clamp(forehead,-7,7)*(values.foreheadHeight||0)
     +clamp(temple,-9,9)*(values.templeSpan||0)
   const used=body/(i?24:27)
   // Remove the shared part only. A noisy width estimate cannot reverse
   // the sign of the style change or override an explicit hairstyle.
   if(u*used>0){
     const amount=Math.sign(u)*Math.min(Math.abs(u),Math.abs(used))*trust
     values[key]=+clamp(values[key]-amount,-1,1).toFixed(3)
   }
 }
}

// Let both skull controls and styling contribute to the measured edge.
// A global scale error or extra volume affects several sectors together.
// Treat these as *shared* nuisance directions instead of counting their
// evidence once per ray. QR of the small augmented system eliminates all
// four nuisance values, keeping the controls the head solve can vary.
export function shapeEvidence(preset,sector,skin,base,conf,push,stats={}){
 stats.inner=0
 const rows=[]
 function take(ref,x,i,line){
   if(!ref||!Number.isFinite(x))return
   const [mu,h,w,z,scatter,vy,vx,face=0,forehead=0,temple=0]=ref
   const delta=x-mu-clamp(face,-7,7)*(base.width||0)
   const f=clamp(forehead,-7,7),t=clamp(temple,-9,9)
   if(Math.abs(delta)>(line?8:16)||scatter>(line?2:3.2))return
   const std=Math.hypot(scatter,line?0.56:i===5?1.15:0.78)
   const c=clamp(h,-20,20),s=clamp(w,-16,16)
   rows.push([vy*0.3/std,vx*0.3/std,mu*0.006/std,z*.27/std,
     c/std,s/std,f/std,t/std,
     (delta-c*(base.crown||0)-s*(base.skullWidth||0)-f*(base.foreheadHeight||0)-t*(base.templeSpan||0))/std])
 }
 for(let i=0;i<sector.length;i++)take(preset.shape[i],sector[i],i,false)
 if(rows.length<3)return 0
 const sections=rows.length
 for(let i=0;i<skin.length;i++)take(preset.inner[i],skin[i],i,true)
 stats.inner=rows.length-sections
 // Unit normal priors on volume, scale and posterior shape. A change in
 // the back of the head is never inferred from frontal hair alone.
 for(let k=0;k<4;k++)rows.push(Array.from({length:9},(_,j)=>+(j===k)))
 for(let k=0;k<4;k++){
   const norm=1/Math.sqrt(rows.reduce((sum,r)=>sum+r[k]*r[k],0))
   for(const r of rows)r[k]*=norm
   for(let j=k+1;j<9;j++){
     const dot=rows.reduce((sum,r)=>sum+r[k]*r[j],0)
     for(const r of rows)r[j]-=dot*r[k]
   }
 }
 const trust=conf*(0.43+1.390*conf)
 for(const r of rows){
   if(Math.hypot(r[4],r[5],r[6],r[7])<.015)continue
   push(r[8],trust,{crown:r[4],skullWidth:r[5],foreheadHeight:r[6],templeSpan:r[7]},2.65)
 }
 // Both temple expansion and vault width move the side of a style.
 // A fully covered temple alone gives very little evidence about
 // *local* widening. Prefer a broad change without strong local clues.
 if(rows.some(r=>Math.abs(r[7])>.015))push(0,conf,{templeSpan:4},2.65)
 return sections
}
