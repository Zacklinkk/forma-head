import {Vector3, Matrix4, Raycaster} from 'three'
import {liveOffset} from '../lib/hair-motion.js'
import {onShoulder} from '../lib/drape.js'

// Keep the original guide index when the visible density or camera changes.
// Positions are the midpoints between the two ribbon edges, just as in
// inspectGuides. Follow the same spring and contact transforms as fiberVS.
const catalog=new WeakMap()
export function guideBook(h){
 const packed=h.data
 if(catalog.has(packed))return catalog.get(packed)
 const records=[]
 const {guides,cap,samples}=packed.head
 const owner=new Uint16Array(cap+samples*2)
 let a=cap
 for(let id=0;id<guides;id++){
   const n=packed.style[7*id]
   const tie=packed.zones?.[id]===3?Math.round(packed.joins[id]*(n-1)/65535):-1
   records.push({id,n,a,tie})
   owner.fill(id,a,a+n*2)
   a+=n*2
 }
 if(a!==owner.length||guides>65535)throw Error('Unexpected guide index dimensions')
 const table={owner,records}
 catalog.set(packed,table)
 return table
}
export function sampling(s){
 const h=s.hair,g=h.body.geometry,P=g.attributes.position.array,Z=g.attributes.zone.array
 const spring=s.options.spring??1
 const PV=new Matrix4().multiplyMatrices(s.camera.projectionMatrix,s.camera.matrixWorldInverse)
 const project=(q,out)=>{
   out.copy(q).applyMatrix4(PV)
   out.x=(1+out.x)*.5*s.width
   out.y=(1-out.y)*.5*s.height
   return out
 }
 function world(i,out){
   const j=i*3
   const y0=(P[j+1]+P[j+4])*.5
   const x=(P[j]+P[j+3])*.5+liveOffset(g,i,0,spring)
   const y=y0+liveOffset(g,i,1,spring)
   const z=(P[j+2]+P[j+5])*.5+liveOffset(g,i,2,spring)
   out.set(x,y,z).applyMatrix4(s.m)
   if(h.kind>2&&Z[i]>.5)onShoulder(out,x,y,z,y0,Z[i],s.clothVolume)
   return out
 }
 return {world,project}
}
export function measure(s,id){
 const rec=guideBook(s.hair).records[id]
 if(!rec)return
 const {world,project}=sampling(s),{tie,a,n}=rec
 const pts=[],screen=[],arc=[]
 for(let k=0;k<n;k++){
   const q=world(a+2*k,new Vector3())
   screen.push(project(q,new Vector3()))
   pts.push(q.applyMatrix4(s.inv))
   arc.push(k===0?0:arc[k-1]+q.distanceTo(pts[k-1]))
 }
 const length=arc[n-1],delta=pts[n-1].clone().sub(pts[0])
 return {id,pts,screen,arc,tie,length,delta,chord:delta.length(),tail:tie<0?null:length-arc[tie]}
}
// On the guide side only consider the exact samples in the current draw
// range (including a ponytail cut at its tie). On the beauty side test
// every centre line, without changing the hair LOD or relying on alpha.
export function closest(s,x,y,slack=9){
 if(!s.hair.mesh.visible||s.waitHair||s.mode!==0)return null
 const {world,project}=sampling(s),h=s.hair,book=guideBook(h)
 const ray=new Raycaster()
 ray.setFromCamera({x:2*x/s.width-1,y:1-2*y/s.height},s.camera)
 const dir=ray.ray.direction,origin=ray.ray.origin
 const cover=ray.intersectObjects([s.meshes.skin,s.shirt],false)
 const limit=(cover[0]?.distance??Infinity)+1.6
 const a=new Vector3(),b=new Vector3(),q=new Vector3()
 let best=Infinity,hit=null,prev=-1,da=0
 const at=i=>{
   world(i,q);project(q,b)
   return q.sub(origin).dot(dir)
 }
 function segment(i,j){
   if(i!==prev){da=at(i);a.copy(b)}
   const db=at(j)
   if((da<=limit||db<=limit)&&x+slack>=Math.min(a.x,b.x)&&x-slack<=Math.max(a.x,b.x)&&
      y+slack>=Math.min(a.y,b.y)&&y-slack<=Math.max(a.y,b.y)){
     const dx=b.x-a.x,dy=b.y-a.y
     const t=Math.min(1,Math.max(0,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy+.000001)))
     const r2=(x-a.x-dx*t)**2+(y-a.y-dy*t)**2
     const d=da+(db-da)*t
     const score=r2+.28*d
     if(d>0&&d<=limit&&r2<slack**2&&score<best){
       best=score;hit=book.owner[i]
     }
   }
   a.copy(b);da=db;prev=j
 }
 if(s.options.flowView&&x>=s.width*(s.options.flowCut||0)){
   const node=h.overlay?.item
   if(!node||!node.visible)return null
   const {index,drawRange:r}=node.geometry
   const I=index.array,toBody=node.userData.guideSources
   for(let k=r.start;k<r.start+r.count;k+=6)segment(toBody[I[k]>>1],toBody[I[k+2]>>1])
 }else{
   for(let {n,a} of book.records)for(let j=a;j<a+2*(n-1);j+=2)segment(j,j+2)
 }
 return hit
}
export function csv(m,kind){
 const data=[['发束组','引导线编号','采样序号','位置','弧长_mm','X向人物左_mm','Y向上_mm','Z向前_mm']]
 m.pts.forEach((p,i)=>{
   const label=i===0?'发根':i===m.tie?'发圈':i===m.pts.length-1?'发梢':'中段'
   data.push([kind,m.id+1,i,label,...[m.arc[i],p.x,p.y,p.z].map(q=>q.toFixed(5))])
 })
 return '\uFEFF'+data.map(a=>a.join(',')).join('\r\n')+'\r\n'
}
