// Estimate front/behind-ear routing separately from ear anatomy. All
// distances below are measured in the eye-normalized portrait plane.
import {smooth,clamp} from '../rig.js'
import calibration from '../lib/salon-ears.json' with {type:'json'}

export function earWindows(plane){
 if(!plane?.map||plane.s<1.05)return null
 const {p,w,h,pixel,region}=plane
 const pair=[]
 for(const [i,side] of [[234,-1],[454,1]]){
   const edge=p[i]?.[0]
   if(!Number.isFinite(edge)||side*edge<48||side*edge>95)return null
   // Use a broad strip and a more central strip. Without a skin label,
   // background, hats and glasses must not count as hidden by hair.
   let skin=0,hair=0,sum=0,masked=0
   for(let y=-42;y< -3;y++){
     for(let d=3;d<16;d++){
       const [u,v]=pixel(edge+side*d,y)
       if(u<0||u>=w||v<0||v>=h)return null
       const part=region(u,v)
       const k=d>=6&&d<11&&y>=-34&&y< -6?2.9:1
       if(part===2||part===3)skin+=k
       else if(part===1)hair+=k
       else if(part===6)masked+=k
       sum+=k
     }
   }
   if(masked>0||skin+hair<.69*sum)return null
   pair.push(skin/(skin+hair))
 }
 return pair
}

// Nearby controls can produce the same partial occlusion. Retain the
// preset in ambiguous cases rather than switching to an extreme pose.
export function fitEarLocks(observed,pose,cut,prior,quality=1){
 const ref=calibration[cut]
 if(!ref||!Number.isFinite(pose?.yaw)||!Number.isFinite(pose?.pitch))return null
 const front=smooth(11,3,Math.abs(pose.yaw))*smooth(15,5,Math.abs(pose.pitch))
 if(front<=.01||!Number.isFinite(quality)||quality<.55)return null
 if(!observed||observed.length!==2||observed.some(x=>!Number.isFinite(x)))return null
 let total=0,weight=0,bias=0,best=Infinity,left=0,right=0
 for(const [a,b,l,r] of ref){
   const d=(l-observed[0])**2+(r-observed[1])**2
   const t=1/(.005+d)**1.65
   total+=t;weight+=t*a;bias+=t*b;best=Math.min(best,d)
   left+=t*l;right+=t*r
 }
 const trust=front*smooth(.55,.77,quality)*smooth(.59,.19,Math.sqrt(best))
 if(trust<.015)return null
 // Approximate the local correction with measured changes from covered
 // to exposed and from a left to a right tuck. A diagonal penalty keeps
 // the solve bounded if one ear never clears this particular fringe.
 const [,closed,open,toLeft,toRight]=ref
 const slope=(lo,hi,i,j)=>(hi[i]-lo[i])/(hi[j]-lo[j])
 const a=slope(closed,open,2,0),b=slope(toLeft,toRight,2,1)
 const c=slope(closed,open,3,0),d=slope(toLeft,toRight,3,1)
 const xx=a*a+c*c+.17,xy=a*b+c*d,yy=b*b+d*d+.055
 const det=xx*yy-xy*xy
 const l=observed[0]-left/total,r=observed[1]-right/total
 const u=l*a+r*c,v=l*b+r*d
 const lift=weight/total+clamp((yy*u-xy*v)/det,-.23,.23)
 const side=bias/total+clamp((xx*v-xy*u)/det,-.41,.41)
 const covered=smooth(.13,.015,Math.max(...observed))
 const blend=(key,x,lo)=>+clamp(prior[key]+trust*(x-prior[key]),lo,1).toFixed(3)
 return {earReveal:blend('earReveal',lift*(1-.7*covered),0),
   sideTuck:blend('sideTuck',side*(1-covered),-1)}
}
