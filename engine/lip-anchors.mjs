// A ray through a closed mouth can land on the wrong lip, even at high
// tessellation. Use the *motion of the actual topology* to distinguish sheets.
// Keep every anchor on a real triangle, with three barycentric weights.
import {Vector3,Triangle}from 'three'
import {gap}from '../src/photo/model.js'
export function rebindAperture(anchors,rig,vol){
 const {idx,weights}=anchors
 const before=anchors.beforeAperture??Object.fromEntries(gap.slice(0,-1).map(j=>[j,{idx:idx[j],weights:weights[j]}]))
 const position=j=>[0,1,2].map(l=>before[j].idx.reduce((a,b,h)=>a+rig.rest[3*b+l]*before[j].weights[h],0))
 vol.solve({});rig.bind(vol,{})
 rig.pose({part:1},null,null,true)
 const P=rig.rest,F=rig.conn
 const sign=Float32Array.from(rig.jaw,(w,j)=>rig.pos[j*3+1]-rig.shape[j*3+1])
 const point=j=>new Vector3().fromArray(P,j*3)
 const list=[]
 for(let i=0;i<F.length;i+=3){
  const ids=Array.from(F.subarray(i,i+3)),n=ids[0]*3
  if(P[n+1]<-76||P[n+1]>-64||Math.abs(P[n])>26||P[n+2]<12)continue
  const s=ids.map(j=>sign[j])
  if(Math.min(...s)<.64&&Math.max(...s)>-.64)continue
  const dir=Math.sign(s[0])
  const tri=new Triangle(...ids.map(point))
  if(tri.getArea()<1e-8)continue
  list.push({dir,ids,tri})
 }
 for(let h=1;h<10;h++){
  const up=gap[h],lo=gap[20-h]
  const high=position(up),low=position(lo)
  for(const [dir,key,t]of [[1,up,high],[-1,lo,low]]){
   const target=new Vector3(t[0],(high[1]+low[1])/2+.19*dir,t[2]-.14)
   let best=Infinity,selected
   const p=new Vector3(),q=new Vector3()
   for(const {dir:d,ids,tri}of list){
     if(d!==dir)continue
     tri.closestPointToPoint(target,p)
     const e=p.distanceToSquared(target)
     if(e<best){
       tri.getBarycoord(p,q)
       if(q.toArray().some(v=>v<-1e-5||!isFinite(v)))continue
       best=e;selected={ids,w:q.toArray().map(x=>+x.toFixed(8))}
     }
   }
   if(!selected||best>3.25**2)throw Error('Unstable aperture '+key)
   idx[key]=selected.ids;weights[key]=selected.w
  }
 }
 anchors.beforeAperture=before
 anchors.apertureVersion=1
}
