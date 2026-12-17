import {smooth}from '../rig.js'
import {liftKnots}from './groom-levels.js'
const {abs}=Math
// Only the current bracket and the neutral solve are retained. Interpolate
// material samples BEFORE computing lighting, tangents and per-frame motion.
// This avoids switching contact axes on an isolated hair as pressure varies.
const stops=[-1,-.96,-.88,-.80,-.72,...liftKnots,.84,.92,1]
function bracket(value){
 let j=0
 while(j<stops.length&&value>stops[j]+1e-7)j++
 if(j===stops.length||(!j&&value<stops[0]-1e-7))return [value,value,0]
 if(abs(stops[j]-value)<=1e-7)return [stops[j],stops[j],0]
 const a=stops[j-1],b=stops[j]
 return [a,b,(value-a)/(b-a)]
}
// Pushing the outer canopy in should not push the inner fringe through the
// open eyelid. Attenuate compression in the neutral face-facing layer.
// Locating the mask in the *same* rest pose prevents a lock switching sides.
function protectFringe(data,neutral,solved){
 const P=data.points
 for(let i=3*data.head.cap;i<solved.length;i+=3){
   const y=.01*P[i+1]+neutral[i+1]
   if(y<=-47||y>=47)continue
   const x=abs(.01*P[i]+neutral[i]),z=.01*P[i+2]+neutral[i+2]
   if(x>=78||z<=-61)continue
   const w=smooth(78,53,x)*smooth(-61,-19,z)*smooth(47,15,y)*smooth(-47,-14,y)
   for(let a=i;a<=i+2;a++)solved[a]+=w*(neutral[a]-solved[a])
 }
}
// A compressed spiral resting against a shoulder may switch branches of
// the contact solve. When adjacent material samples respond very differently,
// carry the neutral curl with the lock above it. Drape still runs afterwards.
function carryEnds(data,neutral,solved,pressure){
 const {style,zones,points}=data
 if(data.head.kind<=2)return
 let start=3*data.head.cap
 const low=Math.max(8,16*pressure),high=Math.max(12,25*pressure)
 for(let k=0;k<style.length;k+=7){
   const a=start,end=start+=3*style[k]
   if(zones[k/7]!==2)continue
   let at=0,peak=low*low
   for(let j=Math.max(a+12,end-24);j<end;j+=3){
     if(.01*points[j+1]+neutral[j+1]>-91)continue
     let diff=0
     for(let t=j;t<j+3;t++){
       const e=(solved[t]-neutral[t])-(solved[t-3]-neutral[t-3])
       diff+=e*e
     }
     if(diff>peak){peak=diff;at=j}
   }
   if(!at)continue
   const anchor=Math.max(a,at-12)
   const gain=smooth(low,high,Math.sqrt(peak))
   for(let j=anchor+3;j<end;j+=3){
     const w=gain*smooth(anchor,at-3,j)
     for(let r=0;r<3;r++){
       const u=anchor+r,t=j+r
       solved[t]+=w*(neutral[t]+(solved[u]-neutral[u])-solved[t])
     }
   }
 }
}
export function volumePath(data,output){
 const cache=[{},{},{}]
 let last='',middle,bracketKey
 const drapes=data.head.kind>2&&data.zones.includes(2)
 return (value,strokes,reuse,solve,relax)=>{
   if(!reuse||strokes!==last){
     for(const slot of cache)slot.at=null
     bracketKey=null
   }
   last=strokes
   function take(v,keep){
     const exact=cache.find(slot=>slot.at===v)
     if(exact)return exact.field
     const p=cache[v===0?0:cache[1].at===keep?2:1]
     solve(v)
     p.field??=new Float32Array(output.length)
     if(v<0){
        protectFringe(data,cache[0].field,output)
        carryEnds(data,cache[0].field,output,-v)
        // Extreme compression exceeds the calibrated salon range. A
        // protected cheek can bend a free end again, so check its tangent.
        if(v<liftKnots[0]&&relax)relax()
     }
     p.field.set(output)
     p.at=v
     return p.field
   }
   const [low,high,t]=bracket(value)
   if(low<0)take(0,low)
   const a=take(low,high)
   if(!t){output.set(a);return}
   const b=take(high,low)
   // Check the midpoint of each compressed bracket as well. A tight
   // curl can reverse against the projected shoulder even when both ends
   // are valid. Blend its correction continuously, with zero at both ends.
   if(relax&&(low<0&&drapes||low<liftKnots[0]||low>=liftKnots[liftKnots.length-1])){
     if(bracketKey!==low){
        for(let i=0;i<output.length;i++)output[i]=(a[i]+b[i])*.5
        relax()
        middle??=new Float32Array(output.length)
        middle.set(output)
        bracketKey=low
     }
     const l=t<=.5?a:middle,r=t<=.5?middle:b,u=t<=.5?t*2:t*2-1
     for(let i=0;i<output.length;i++)output[i]=l[i]+(r[i]-l[i])*u
   }else for(let i=0;i<output.length;i++)output[i]=a[i]+(b[i]-a[i])*t
   // A turned-under tip can cross a steep patch of cloth in less than
   // half an interval. Check the actual displayed setting on those ends.
   if(drapes&&relax)relax('shoulder')
 }
}
