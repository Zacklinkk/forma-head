// Deterministic sampling is shared by the root, part and curl passes.
// No random process state is carried over between edits.
import {mix,smooth as S} from '../rig.js'
const {max,min,sin,cos,hypot}=Math
export const unit=(a,b,c)=>{const m=1/max(.001,hypot(a,b,c));return [a*m,b*m,c*m]}
export const noise=t=>.61*sin(t*2.765)+.39*cos(t*4.421)
export const fract=t=>t-Math.floor(t)
export const hash=t=>fract(sin(t*.173+1.14)*48411.725)

// Cubic Hermite interpolation with chord-length timing. Sampling at nearly
// equal distances puts vertices in a short curl instead of bunching them at
// a guide knot. The root and (when present) both sides of the tie are exact.
export function brush(data,d){
 const P=data.points
 const dist=new Float64Array(32),tangent=new Float64Array(96)
 return (path,start,count,weight)=>{
   const last=path.length-1
   for(let i=1;i<=last;i++){
     const x=path[i-1],y=path[i]
     dist[i]=dist[i-1]+max(.4,hypot(y[0]-x[0],y[1]-x[1],y[2]-x[2]))
   }
   for(let i=0;i<=last;i++){
     const a=max(0,i-1),b=min(last,i+1)
     for(let k=0;k<3;k++)tangent[3*i+k]=(path[b][k]-path[a][k])/(dist[b]-dist[a])
   }
   let i=0
   for(let h=1;h<count;h++){
     const s=dist[last]*h/(count-1)
     while(i<last-1&&s>dist[i+1])i++
     const delta=dist[i+1]-dist[i],u=(s-dist[i])/delta,r=1-u
     const a=r*r*(1+2*u),b=u*u*(3-2*u),c=delta*u*r*r,e=-delta*u*u*r
     const blend=weight(h/(count-1),3*(start+h))
     for(let k=0,j=3*(start+h);k<3;k++,j++){
       const goal=a*path[i][k]+b*path[i+1][k]+c*tangent[3*i+k]+e*tangent[3*i+3+k]-P[j]*.01
       d[j]+=blend*(goal-d[j])
     }
   }
 }
}

// Neighbouring locks interpolate two nearby guide directions on each
// layer. Never average across the part, the two shoulders or the elastic.
export function lane(theta,spacing,layer,separate,seed){
 const a=theta*spacing+layer*.46+.23*sin(3.41*theta)
 const lo=Math.floor(a),f=a-lo,w=S(.07,.93,f)
 const first=lo*4.93+layer*7.41+seed
 const phase=mix(noise(first),noise(first+4.93),w)
 const angle=theta+(w-f)*(.58+.84*separate)/spacing
 return [angle,phase,mix(noise(first+11.76),noise(first+16.69),w)]
}
