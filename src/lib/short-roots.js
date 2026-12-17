import * as T from 'three'
import {edgeEffect,edgeKeys} from './hairline.js'
import {clamp}from '../rig.js'

// The fade starts at the lower envelope of the actual root distribution.
// Store it in material coordinates, before the head pose and scalp morph.
// Filtering on a circle keeps the nape continuous across ±180 degrees.
export function croppedEdge(data){
 if(data.head.kind!==1)return null
 const width=360,Q=new Uint8Array(width),values=Array.from({length:width},()=>[])
 const {points,style}=data
 for(let i=0,t=data.head.cap*3;i<style.length;t+=3*style[i],i+=7){
   const x=points[t]/7300,z=(points[t+2]+7400)/10200,y=points[t+1]*.01
   const theta=Math.floor(Math.atan2(x,z)*180/Math.PI)+180
   for(let k=-2;k<=2;k++)values[(theta+k+width)%width].push(y)
 }
 let base=values.map(ys=>ys.sort((a,b)=>a-b)[Math.floor(ys.length*.023)]??0)
 for(let t=0;t<3;t++)base=base.map((x,i)=>.45*x+.275*(base[(i+width-1)%width]+base[(i+1)%width]))
 // Smooth the undergrowth over several adjacent meridians. Preserve
 // the individual roots above it and the point just in front of the ear.
 base=base.map((h,i)=>{
   let lo=0,sum=0
   const angle=Math.abs(i+.5-180)
   for(let d=-13;d<=13;d++){
     const w=Math.exp(-.5*d*d/27.)
     lo+=base[(i+d+width)%width]*w;sum+=w
   }
   const f=Math.min(1,Math.max(0,(angle-29)/39))
   return h+(.15+.66*f)*(lo/sum-h)
 })
 const image=new T.DataTexture(Q,width,1,T.RedFormat,T.UnsignedByteType)
 image.wrapS=T.RepeatWrapping
 image.magFilter=image.minFilter=T.LinearFilter
 let cache=''
 return {image,dispose:()=>image.dispose(),update(c){
   const edits=edgeKeys.map(k=>c[k]||0).join(',')
   if(edits===cache)return
   cache=edits
   for(let i=0;i<width;i++){
     const a=Math.abs(i+.5-180),h=base[i]
     const delta=clamp(edgeEffect(c,a),-17.1,17.1)
     // The material radius decreases with latitude, especially over
     // the frontotemporal corners. Match the scalp pull along the arc.
     const d=delta*Math.sqrt(Math.max(.25,1.-((h-12.)/97.)**2))
     Q[i]=Math.round(clamp((h+d+112)*1.18,0,255))
   }
   image.needsUpdate=true
 }}
}
