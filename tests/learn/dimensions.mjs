import {baseline,labDir,model,getPhoto,read,shell,head,rig,getVertices,projection,models}from '../../engine/photo-lab.mjs'
import {Motion}from '../../src/motion.js'
import {headCamera}from '../../src/photo/head-view.js'
import {at}from '../../src/photo/head-scan.js'
import {projectedVolume}from '../../src/lib/registration.js'
import fs from 'node:fs'
const root='build/v76/'+process.argv[2]+'/'
const {abs,max,min,hypot,round}=Math
function inspect(k){
 const r=read(root+k+'.json'),im=getPhoto(r.images[0]),q=r.v
 const v=models.prepare(model,im)
 const a=projection.lens(v,r.pose[0])
 const b=headCamera(model,v,r.pose[0],baseline,q,im,r.W)
 const P=getVertices({...q,character:r.W})
 rig.pose(new Motion().evaluate(0,q,null,0,false))
 const y0=(im.points[468][1]+im.points[473][1])/2,gap=im.points[152][1]-y0
 const levels=[-.92,-.78,-.63,-.44,-.22,-.11,-.05,0,.16,.30,.41,.53,.62,.7,.8,.9,.95]
 const source=new Int16Array(im.w*im.h)
 const outline=(y,hair)=>{
    const permit=hair?[1,2,3,5]:[2,3]
    let l=im.w,r=0
    for(let x=0;x<im.w;x++){
        if(!permit.includes(at(im,x,y)))continue
        l=min(x,l);r=max(x,r)
    }
    return l<r?r-l:0
 }
 const mask=levels.map(t=>{
    let y=y0+gap*t
    return [outline(y,true),outline(y,false)]
 })
 const shape=L=>{
    const out=levels.map(()=>[Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity])
    const P=rig.pos,R=rig.rest
    for(let i=0;i<P.length;i+=3){
      const x=abs(R[i]),y=R[i+1],z=R[i+2]
      if(y< -125)continue
      const h=L.point(P[i],P[i+1],P[i+2])
      for(let j=0;j<levels.length;j++){
         if(abs(h[1]-y0-gap*levels[j])>1.3*L.mag)continue
         const m=out[j]
         const ear=x>70&&y<11&&y>-56&&z<-57&&z>-97
         const face=z> -51,ok=!(y< -72&&z< -56)&&!ear
         for(const [a,b]of [[true,0],[ok,2],[face,4]])if(a){m[b]=min(m[b],h[0]);m[b+1]=max(m[b+1],h[0])}
      }
    }
    return out.map(d=>[d[1]-d[0],d[3]-d[2],d[5]-d[4]].map(round))
 }
 const A=shape(a),B=shape(b)
 function side(row){
    const line=models.oval.slice(0,12).map(j=>im.points[row?models.oval[models.oval.length-1-models.oval.indexOf(j)]:j])
    return y=>{
     for(let j=1;j<line.length;j++){
       let v=line[j-1],u=line[j]
       if(v[1]<=y&&y<u[1])return v[0]+(y-v[1])/(u[1]-v[1])*(u[0]-v[0])
     }
     return NaN
    }
 }
 const M=levels.map(t=>round(side(1)(y0+gap*t)-side(0)(y0+gap*t)))
 const shapeData=rows=>rows.map(t=>t.map(v=>round(v/gap*1000)/10))
 console.log(k,im.appearance?.scalp?.state,'face/head camera',a.mag.toFixed(3),b.mag.toFixed(3),'eye-chin',round(gap), 'mm',round(gap/a.mag))
 console.log('y% | source +hair skin detector | faceCamera upper noEar front | headCamera incl ear noEar front')
 const packet=shapeData(levels.map((t,i)=>[t*gap,...mask[i],M[i],...A[i],...B[i]]))
 for(const row of packet)console.log(row.map(t=>Math.round(t)||'-').join(' '))
 return {A,B,M,levels,mask,gap,face:[a.mag,a.yaw,a.pitch],head:[b.mag,b.yaw,b.pitch]}
}
const profiles={}
for(const k of process.argv.slice(3))profiles[k]=inspect(k)
fs.writeFileSync(root+'dimensions.json',JSON.stringify(profiles))
