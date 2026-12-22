// Fit the residual volume of a cut after fitting the skull and the two
// local grooming controls. Never write this information back into the face.
import {smooth,clamp} from '../rig.js'
import {liftKnots} from '../lib/groom-levels.js'
import profiles from '../lib/salon-response.json' with {type:'json'}
import {hairSectors} from './head-evidence.js'

const ok=Number.isFinite

// Estimate *one* shared outward lift, not eight independent moves.
// Sector pairs have equal weight in the loss, apart from visibility,
// calibration scatter and the endpoint samples (which overlap the rays).
export function fitLoft(info,pose,id,prior,current,quality){
 const p=profiles[id],m=info?.metrics
 if(!p?.loft||!m||m.cropped||m.sideClipped||info.scalp?.state==='sparse')return null
 if(!ok(pose?.yaw)||!ok(pose?.pitch)||!ok(quality))return null
 const front=smooth(12,3,Math.abs(pose.yaw))*smooth(14,5,Math.abs(pose.pitch))
 const trust=front*smooth(.64,.86,quality)
 if(trust<.06||!ok(m.high)||!ok(m.bilateralWidth))return null
 const rim=hairSectors(info.scalp)
 if(rim.length!==6)return null
 const values=[...rim,m.high,m.bilateralWidth],rows=[]
 const dy=(current.crownVolume||0)-(prior.crownVolume||0)
 const dx=(current.sideVolume||0)-(prior.sideVolume||0)
 for(const [i,r] of [...p.shape,...p.extent].entries()){
   const gain=p.loft[i]
   if(!r||!ok(gain)||gain<3||gain>35||!ok(values[i]))continue
   const [mu,h,w,z,noise,vy,vx,face,forehead,temple]=r
   if(noise>3)continue
   const body=clamp(h,-20,20)*(current.crown||0)+clamp(w,-16,16)*(current.skullWidth||0)
      +z*(current.occiput||0)+clamp(face,-7,7)*(current.width||0)
      +clamp(forehead,-7,7)*(current.foreheadHeight||0)+clamp(temple,-9,9)*(current.templeSpan||0)
   const d=values[i]-mu-clamp(body,-12,12)-dy*vy-dx*vx
   if(Math.abs(d)>33)continue
   rows.push({gain,d,i,w:(i<6?1:.67)/(1+noise*noise)})
 }
 // Require support on the crown and both sides of the hairstyle.
 if(rows.filter(r=>r.i<6).length<4||!rows.some(r=>r.i<2)||!rows.some(r=>r.i===4||r.i===5))return null
 let b=0,scale=0
 for(let j=0;j<4;j++){
   let sum=0,den=0,count=0
   for(const {gain,d,w}of rows){
     const weight=j?w/Math.max(1,Math.abs(d-gain*b)/3.2):w
     sum+=weight*gain*d
     den+=weight*gain*gain
     count+=weight
   }
   b=sum/(den+12)
   scale=Math.sqrt(den/count)
 }
 const agreeing=rows.filter(r=>r.i<6&&r.d*b>0).length
 const noiseFloor=1.95
 const support=smooth(2,5,agreeing)*smooth(noiseFloor,4.2,Math.abs(b)*scale)
 const amount=trust*support*b
 // Fit to a contact-solved level. The slider remains continuous afterwards.
 const level=liftKnots.reduce((x,k)=>Math.abs(k-amount)<Math.abs(x-amount)?k:x,0)
 // Do not apply a rounded adjustment smaller than the same observation
 // floor. This matters on a weak view or a head already close to neutral.
 return Math.abs(level)*scale<noiseFloor?0:level
}
