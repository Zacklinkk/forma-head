import {read,getPhoto,baseline,models,model,recover}from '../engine/photo-lab.mjs'
import {imagePlane,readAppearance}from'../src/photo/read.js'
import fs from'node:fs'
import {scalpReading}from '../src/photo/scalp.js'
export function plane(p){
 if(!p||!p.parts||!p.rgba)return
 p.image={getContext:()=>({getImageData:()=>({data:p.rgba})})}
 p.plane=imagePlane(p,p.parts);p.scalp=scalpReading(p.plane);p.appearance=readAppearance(p.plane)
 return p.plane
}
export function test(p){
 let v=plane(p)
 if(!v)return
 const met=p.appearance.metrics||{},r=p.appearance.ranked[0]
 function summarize(what){
  const F=(a,q=.5)=>a.length?a.slice().sort((a,b)=>a-b)[(a.length-1)*q|0]:0
  let rows=new Array(7).fill(0),bulk=[],br=[],gr=[],co=[]
  for(let a=-55;a<=55;a+=2)for(let t=5;t<159;t+=2){
   const [u,y]=v.pixel(a,t),kind=v.region(u,y)
   if(u<2||y<2||u>=p.w-2||y>=p.h-2)continue
   const rgb=v.color(u,y),s0=rgb.reduce((a,b)=>a+b)/3
   if((what===1&&t<43)||(what===2&&(Math.abs(a)<33||t<16||t>86)))continue
   if(what===0&&(Math.abs(a)>22||t<28||t>44||kind!==3))continue
   rows[kind]++
   if(what&&kind!==1)continue
   bulk.push(t);br.push(s0);gr.push(Math.abs(v.color(u+1,y)[1]-v.color(u-1,y)[1]));co.push((rgb[0]-rgb[2])/Math.max(40,s0))
  }
  return [bulk.length,F(bulk,.04),F(bulk,.96),F(br,.2),F(br),F(br,.8),F(gr,.75),F(co)*100].map(Math.round)
 }
 let m=[summarize(0),summarize(1),summarize(2)]
 const k=p.appearance
 const q=(x)=>+(x||0).toFixed(2)
 if(process.env.BARE)console.log(p.id,p.scalp?.state,['rim','visible','edge','apex','continuity','ratio','occluded'].map(k=>q(p.scalp?.[k])).join(' '))
 else console.log(p.id,q(v.s),k.skin.map(Math.round).join('/'),k.hasHair,k.hair,r?.id,q(r?.score),[met.high,met.width,met.visibility].map(q).join('/'),m.map(a=>a.join(',')).join(' | '),p.scalp?.state||'-')
 return m
}
if(import.meta.url.endsWith(process.argv[1])){
 for(const id of process.argv.slice(2))test(getPhoto(id))
}
