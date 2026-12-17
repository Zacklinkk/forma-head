// Independently replay the final CPU/vertex-shader clothing projection.
// Check direction changes in displayed coordinates as well as free centrelines.
import {shirtGeometry}from '../../src/wardrobe.js'
import {clothVolume}from '../../src/lib/cloth-volume.js'
import {onShoulder}from '../../src/lib/drape.js'
const shirt=shirtGeometry()
const cloth=clothVolume(shirt.index.array)
const q={x:0,y:0,z:0}
export function drapedTurns(P,M,kind,vol,output=null){
 const body=shirt.attributes.position.array.slice()
 if(vol.posterior||vol.body)for(let i=0;i<body.length;i+=3)vol.add(body[i],body[i+1],body[i+2],body,i)
 cloth.refit(body)
 let bends=0,over105=0,min=1,worst=null
 const points=output||P.slice()
 if(output)output.set(P)
 for(let i=0;i<M.length;i+=6){
   const start=M[i],n=M[i+1],zone=M[i+2]
   for(let j=0;j<n;j++){
     const slot=3*(start+j)
     if(kind>2&&zone&&P[slot+1]<-85){
       q.x=P[slot];q.y=P[slot+1];q.z=P[slot+2]
       points[slot+2]=onShoulder(q,q.x,q.y,q.z,q.y,zone,cloth).z
     }
     if(j<2)continue
     let a=0,b=0,d=0
     for(let k=slot;k<slot+3;k++){
        const dx=points[k-3]-points[k-6],dy=points[k]-points[k-3]
        a+=dx*dx;b+=dy*dy;d+=dx*dy
     }
     if(a<=.16||b<=.16)continue
     bends++
     const val=d/Math.sqrt(a*b)
     if(val<-.25881904510252074)over105++
     if(min>val){min=val;worst=[i/6,j-1,zone]}
   }
 }
 const peak=Math.acos(Math.max(-1,min))*180/Math.PI
 return {bends,over105,peak,worst}
}
