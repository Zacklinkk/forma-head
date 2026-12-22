import {quantile}from'./scalp.js'
const pairs=[[54,284],[103,332],[234,454],[172,397],[168,152],[98,327],[61,291]]
// Quantities indexed by the scale at the eyes. Use only left/right pairs,
// with first-order yaw effects cancelled by averaging the opposing rays.
export function facialSpans(p,yaw,pitch){
 const {plane}=p
 if(!plane?.p)return
 const c=Math.cos(Math.PI/180*yaw),t=Math.cos(Math.PI/180*pitch)
 return pairs.map(([i,j],k)=>{
   const d=k===4?1:0
   if(k<2){
    const seen=q=>{let [x,y]=plane.pixel(...plane.p[q]);return plane.region(x,y)===3||p.foreheadEdits?.[q]}
    if(!seen(i)||!seen(j))return null
   }
   if(p.excluded?.pixels){
     for(let q of [i,j])if(plane.region(...plane.pixel(...plane.p[q]))===6)return null
   }
   return Math.abs(plane.p[i][d]-plane.p[j][d])*(d?c/t:1.)
 })
}
// Sample the visible hairline separately from the outer edge of a groom.
// A covered sector without a reliable inner boundary has no skin sample.
export function innerSectors(s){
 return hairSectors(s,'inner')
}
export function hairSectors(s,field='end'){
 if(!s?.rays)return []
 const samples=Object.fromEntries(s.rays.map(q=>[q.dir,q]))
 return [[0,14],[16,28],[30,42],[44,54],[56,66],[68,78]].map(([a,b])=>{
   const v=[]
   for(let i=a;i<=b;i+=2){
     let r=samples[i],l=samples[-i]
     if(!r||!l||r.covered<2||l.covered<2)continue
     const x=l[field],y=r[field]
     if(!Number.isFinite(x)||!Number.isFinite(y)||x<41||y<41)continue
     if(Math.abs(x-y)>(field==='end'?32:24))continue
     v.push((x+y)*.5)
   }
   if(v.length<3)return null
   const m=quantile(v),f=v.filter(z=>Math.abs(z-m)<10)
   return f.reduce((a,b)=>a+b,0)/f.length
 })
}
