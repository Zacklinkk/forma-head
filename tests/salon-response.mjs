import assert from 'node:assert/strict'
import profiles from '../src/lib/groom-detail.json' with {type:'json'}
import current from '../src/lib/salon-response.json' with {type:'json'}
import previous from '../src/lib/groom-sensitivity.json' with {type:'json'}
import {scalpConfidence,responseFor,remainingVolume,shapeEvidence} from '../src/photo/hair-response.js'
import {estimateVault} from '../src/photo/vault.js'
const ids=[7,8,9,10,11,15,16,17,18]
assert.deepEqual(Object.keys(current).map(Number),ids)
assert.equal(scalpConfidence(null),0)
assert.equal(scalpConfidence({rawScore:.64,score:.91}),0)
assert.equal(scalpConfidence({rawScore:.97,score:1}),1)
for(const id of ids){
 const row=current[id]
 assert.equal(row.shape.length,6)
 assert.equal(row.extent.length,2)
 assert.equal(row.inner.length,6)
 for(const entry of [...row.shape,...row.extent,...row.inner]){
   if(!entry)continue
   assert.equal(entry.length,10)
   assert(entry.every(Number.isFinite)&&entry[0]>40&&entry[4]>=0)
 }
 const sectors=row.shape.map(r=>r?.[0]??null)
 assert.equal(responseFor(id,sectors),row)
 const old=previous[id]
 if(sectors.every((s,k)=>s==null||!old.shape[k]||Math.abs(s-old.shape[k][0])>3.5))
   assert.equal(responseFor(id,old.shape.map(r=>r?.[0]??null)),old)
}
assert.equal(responseFor(1,[120,125,131]),previous[1])
// Build independent rays with the same apparent rim in two cases. The
// visible inner hairline moves with the skull but stays fixed when only
// the style changes. Count each shared volume as one nuisance variable.
function response(dh,dw,lift,wide,covered=true,base={}){
 const shape=[],inner=[]
 for(let i=0;i<6;i++){
    const h=15-3*i,w=2*i
    shape.push([126-5*i,h,w,.1,.22,h,w])
    inner.push([78-4*i,.75*h,.65*w,.18,.23,0,0])
 }
 const measure=([r,h,w,,__,ch,cw])=>r+h*dh+w*dw+ch*lift+cw*wide
 const samples=[],counts={}
 const n=shapeEvidence({shape,inner},shape.map(measure),covered?inner.map(measure):[],base,1,
    (t,weight,{crown:a,skullWidth:b})=>samples.push([t,weight,a,b]),counts)
 assert.equal(counts.inner,covered?6:0)
 assert.equal(n,6)
 const s=f=>samples.reduce((z,[t,q,a,b])=>z+q*f(t,a,b),0)
 const xx=s((t,a)=>a*a),xy=s((t,a,b)=>a*b),yy=s((t,a,b)=>b*b)
 const x=s((t,a)=>a*t),y=s((t,a,b)=>b*t)
 const det=xx*yy-xy*xy
 assert(det>0)
 return [(x*yy-y*xy)/det,(y*xx-x*xy)/det]
}
const design=[.28,-.21]
const magnitude=a=>Math.hypot(...a)
const check=response(...design,0,0)
assert(magnitude(check.map((v,i)=>v-design[i]))<1e-7)
const under=magnitude(response(0,0,...design))
assert(under<.4*magnitude(response(0,0,...design,false)))
assert(magnitude(response(...design,0,0,true,{crown:design[0],skullWidth:design[1]}))<1e-7)
const sector=current[8].shape.map(x=>x?.[0]??null)
assert.equal(shapeEvidence(current[8],sector.slice(0,2),[],{},1,()=>assert.fail()),0)
const id=8
const match={crownVolume:.23,sideVolume:-.22}
const hair={match,metrics:{}}
const style={crownVolume:.03,sideVolume:-.04}
const fresh=()=>({...match,crown:.47,skullWidth:-.48})
const head={enabled:true,views:[{prior:{hairWeight:1,current:true,style:id}}]}
const good=fresh()
remainingVolume(good,hair,id,head,style)
assert(good.crownVolume<match.crownVolume&&good.crownVolume>=style.crownVolume)
assert(good.sideVolume>match.sideVolume&&good.sideVolume<=style.sideVolume)
const opposite={...fresh(),crown:-.42,skullWidth:.33}
const copy={...opposite}
remainingVolume(opposite,hair,id,head,style)
assert.deepEqual(opposite,copy)
for(const [state,sample,k]of [
  [null,hair,id],[{...head,enabled:false},hair,id],
  [head,{match,metrics:{cropped:true,sideClipped:true}},id],[head,hair,9],
  [{enabled:true,views:[{prior:{style:id,current:false,hairWeight:1}}]},hair,id]
]){
  const values=fresh()
  remainingVolume(values,sample,k,state,style)
  assert.deepEqual(values,fresh())
}
const turned={enabled:true,views:[{L:{yaw:12,pitch:19}}]}
const clipping={...hair,metrics:{sideClipped:true,cropped:true}}
const offAxis={...hair,metrics:{bilateralWidth:profiles[id].width}}
const one=fresh()
remainingVolume(one,offAxis,id,turned,style)
assert.equal(one.sideVolume,style.sideVolume)
assert.equal(one.crownVolume,style.crownVolume)
const two=fresh()
remainingVolume(two,clipping,id,turned,style)
assert.deepEqual(two,fresh())
const three=fresh()
remainingVolume(three,offAxis,id,{views:[{L:{yaw:0,pitch:0}}]},style)
assert.deepEqual(three,fresh())
// Synthetic rays of a fully covered, centred head. The independent
// measurements (detector, camera and manual masks) take precedence.
const row=current[id]
const bands=[[0,14],[16,28],[30,42],[44,54],[56,66],[68,78]]
const rays=[]
bands.forEach(([a,b],j)=>{
 for(let n=a;n<=b;n+=2)for(const sign of [-1,1]){
   rays.push({dir:n*sign,end:row.shape[j][0],covered:37})
 }
})
const points=Array.from({length:478},()=>[0,0])
for(const [j,i]of [54,103,234,172,168,98,61].entries()){
 const k=[284,332,454,397,152,327,291][j]
 const d=(row.spans[j]??[119,99][j])/2
 points[i][j===4?1:0]=-d;points[k][j===4?1:0]=d
}
points[33]=[-46,0];points[133]=[-20,0]
points[263]=[46,0];points[362]=[20,0]
const model={plane:{p:points,s:1,pixel:(x,y)=>[x,y],region:()=>3},
 appearance:{scalp:{state:'covered',rays},ranked:[{id,rawScore:.96,score:.96}]}}
const view={L:{yaw:0,pitch:0,mag:1.001},obs:[]}
const active=estimateVault(model,view,{})
assert.equal(active.inner,0)
assert(active.current&&active.hairWeight>.9&&active.sections===6)
assert.equal(estimateVault(model,view,{},{hairPrior:false}).hairWeight,0)
const unknown={...model,appearance:{...model.appearance,ranked:[{id,rawScore:.32,score:1}]}}
assert.equal(estimateVault(unknown,view,{}).hairWeight,0)
assert.equal(estimateVault(model,view,{},{prior:false}),null)
assert.equal(estimateVault({...model,profile:true},view,{}),null)
assert.equal(estimateVault({...model,synthetic:true},view,{}),null)
assert.equal(estimateVault(model,{...view,L:{...view.L,yaw:38}},{}),null)
assert.equal(estimateVault(model,{...view,L:{...view.L,yaw:13}},{}).hairWeight,0)
model.appearance.scalp.state='bare'
assert.equal(estimateVault(model,view,{}).hairWeight,0)
console.log('Directional scalp response, volume sharing, old grooms and covered-view limits passed')
