// The bilateral convergence area moves with both margins. Compute a smooth,
// local influence in the undeformed skin for replay at any speech rate.
import {smooth}from '../rig.js'
export function lipCorners(rig,P,A){
 if(!A.lateralSpeech&&!A.verticalSpeech&&!A.depthSpeech)return
 const soft=rig.kind==='skin',R=rig.rest
 if(!soft&&rig.kind!=='atlas')return
 if(!rig.labial){
   const ids=[],w=[],f=[]
   for(let j=0,k=0;j<R.length;j+=3,k++){
     if(!soft&&!(rig.data.ID[k]>=74))continue
     const x=Math.abs(R[j]),y=R[j+1],z=R[j+2]
     if(x<5||x>60||y< -96||y> -37||z< -14)continue
     const main=Math.exp(-.5*(((x-27.5)/9.15)**2+((y+68.0)/9.5)**2+((z-13.4)/12)**2))
     const cheek=Math.exp(-.5*(((x-37.5)/11)**2+((y+59)/10.9)**2+((z-9)/11.6)**2))
     const fade=smooth(5,20,x)*smooth(-14,6,z)*smooth(-96,-83,y)*smooth(-37,-48,y)*smooth(60,48,x)
     if((main+cheek)*fade<.001)continue
     ids.push(j);w.push((main+.28*cheek)*fade);f.push((main+.48*cheek)*fade)
   }
   rig.labial={ids:Uint32Array.from(ids),w:Float32Array.from(w),f:Float32Array.from(f)}
 }
 const {ids,w,f}=rig.labial
 const g=soft?1:.79
 for(let i=0;i<ids.length;i++){
   const j=ids[i],sign=Math.sign(R[j]),q=g*(1+sign*A.speechBias)
   P[j]+=sign*q*w[i]*A.lateralSpeech
   P[j+1]+=q*f[i]*A.verticalSpeech
   P[j+2]+=q*w[i]*A.depthSpeech
 }
}
