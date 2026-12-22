import {smooth,clamp} from '../rig.js'
import volume from '../lib/salon-response.json' with {type:'json'}
import calibration from '../lib/salon-fall.json' with {type:'json'}

// Measure the visible inner edge of the hair in eye-normalized space.
// Each column starts at brow height. A short run of dark eyebrows or
// one flyaway must not become the measured edge of the entire bank.
export function browClearance(plane){
 if(!plane?.map||!Number.isFinite(plane.s)||plane.s<.90)return null
 const {w,h,pixel,region}=plane
 const columns=[]
 for(let x=-55;x<=55;x+=2){
   let count=0,skin=0,at=null
   for(let y=15;y<=103;y+=1){
     const [a,b]=pixel(x,y)
     if(a<0||a>=w||b<0||b>=h)break
     const q=region(a,b)
     if(q===6)return null
     if(q===1){
       if(++count===6){at=y-5;break}
     }else{count=0;if(q===3)skin++}
   }
   if(at!=null&&(at<21||skin>=(at-15)*.63))columns.push([x,at])
 }
 if(columns.length<26)return null
 const bands=[]
 for(const [lo,hi]of [[0,13],[14,29],[30,43],[44,55]]){
   const pair=[]
   for(const sign of [-1,1]){
     const v=columns.filter(([x])=>x*sign>=lo&&x*sign<=hi).map(([,y])=>y)
     if(v.length<4)break
     v.sort((a,b)=>a-b)
     const a=v.slice(1,-1)
     pair.push(a.reduce((s,x)=>x+s,0)/a.length)
   }
   bands.push(pair.length===2?.5*(pair[0]+pair[1]):null)
 }
 return bands[0]!=null&&bands[1]!=null?bands:null
}

// Predict the projected inner edge from a *joint* change of the roots,
// fall and the temples. The neutral band and the coefficients come from
// the same preset, in the same eye frame as the photograph.
const ranges=[.96,.72,.71]
const weights=[1,1,.77,.37]
const keys=['crownVolume','sideVolume','earReveal']
export function fitForelock(edge,pose,id,prior,current,quality){
 const bands=calibration[id]
 if(!bands||!Array.isArray(edge)||edge.length!==4)return null
 if(!Number.isFinite(pose?.yaw)||!Number.isFinite(pose?.pitch)||!Number.isFinite(quality))return null
 const frontal=smooth(12,3,Math.abs(pose.yaw))*smooth(15,6,Math.abs(pose.pitch))
 const trust=frontal*smooth(.55,.79,quality)
 if(trust<.04||!Number.isFinite(edge[0])||!Number.isFinite(edge[1]))return null
 if(edge[0]<37||edge[0]>100||edge[1]<31||edge[1]>101)return null
 const delta=keys.map(k=>(current?.[k]??prior[k]??0)-(prior[k]??0))
 const rows=[]
 for(const [j,r] of bands.entries()){
   const y=edge[j]
   if(!Number.isFinite(y)||y<15||y>101)continue
   const shift=(volume[id]?.edgeLift?.[j]||0)*((current?.bulk||0)-(prior.bulk||0))
   const bias=.83*(r[10]*delta[0]+r[11]*delta[1]+r[12]*delta[2]+shift)
   rows.push({r,y:y-r[0]-clamp(bias,-9,9),w:weights[j],censored:y<16})
 }
 if(rows.length<3)return null
 // A small shift in scale/pose can move all four boundaries even on a
 // neutral cut. Suppress sub-band noise, then blend in over ~3% of IPD.
 const observed=Math.sqrt(rows.reduce((s,{y})=>s+y*y,0)/rows.length)
 const movement=smooth(2.2,4.1,observed)
 if(!movement)return {frontEdge:0,fringeDrop:0,cornerEdge:0}
 // Each candidate is a single setting for both sides. Penalise extreme
 // control values, especially if different combinations look alike.
 let best=Infinity,out=[0,0,0],residual=Infinity
 function candidate(a,b,c){
   let error=0
   for(const {r,y,w,censored} of rows){
     const v=a*(r[1]+r[4]*a+r[7]*b+r[8]*c)+b*(r[2]+r[5]*b+r[9]*c)+c*(r[3]+r[6]*c)
     const d=censored?Math.max(0,v-y):v-y
     error+=w*d*d
   }
   const loss=error+12*a*a+22*b*b+17*c*c
   if(loss<best){
     best=loss;out=[a,b,c];residual=error
   }
 }
 const [x,y,z]=ranges
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++)
    candidate(x*.5*i,y*.5*j,z*.5*k)
 for(let step=.25;step>.014;step*=.5){
   const [a,b,c]=out
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)
     candidate(clamp(a+x*step*i,-x,x),clamp(b+y*step*j,-y,y),clamp(c+z*step*k,-z,z))
 }
 const confidence=trust*smooth(20,8,Math.sqrt(residual/rows.length))
 if(confidence<.04)return null
 const [frontEdge,fringeDrop,cornerEdge]=out.map(v=>+(confidence*movement*v).toFixed(3))
 return {frontEdge,fringeDrop,cornerEdge}
}
