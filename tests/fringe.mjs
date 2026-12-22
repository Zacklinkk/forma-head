import assert from 'node:assert/strict'
import {fitForelock,browClearance} from '../src/photo/fringe.js'
import {hairStyles} from '../src/lib/groom-styles.js'
import {applyLocks} from '../src/photo/fitted-locks.js'
import table from '../src/lib/salon-fall.json' with {type:'json'}

const plane={map:true,w:380,h:430,s:2,pixel:(u,v)=>[180+2*u,252-2*v],
  region:(x,y)=>y<=110?1:y<=208&&y>=204?1:3}
assert.deepEqual(browClearance(plane),[71,71,71,71])
for(const patch of [{map:null},{s:.62},{region:()=>3},{region:()=>6},
  {region:(x,y)=>x>210&&x<220?6:y<=110?1:3},{w:182},{region:()=>0}]){
  assert.equal(browClearance({...plane,...patch}),null)
}
const pose={yaw:1,pitch:0}
assert.deepEqual(Object.keys(table).map(Number),[7,8,10,16,18])
for(const [index,bands] of Object.entries(table)){
 const id=+index,pr=hairStyles[id][1]
 assert(bands.length===4&&bands.every(b=>b.length===13&&b.every(Number.isFinite)))
 const e=bands.map(b=>b[0])
 const ref=(v,p=pose,c=1)=>fitForelock(v,p,id,pr,pr,c)
 assert.deepEqual(ref(e),{frontEdge:0,fringeDrop:0,cornerEdge:0})
 for(const v of [null,[],[null,60,52,34],[21,28,37,26],[82,76,null,null],[NaN,70,48,24]])assert.equal(ref(v),null)
 for(const p of [{yaw:13,pitch:0},{yaw:3,pitch:18},{yaw:NaN,pitch:0},{}])assert.equal(ref(e,p),null)
 assert.equal(ref(e,pose,.39),null)
 assert.deepEqual(ref(e.map(y=>y+1.74)),ref(e))
 const low=ref(e.map((y,j)=>Math.max(15,y-[13,11,7,3][j])))
 const high=ref(e.map((y,j)=>Math.min(96,y+[6,9,6,4][j])))
 assert(low&&(low.frontEdge<-.07||low.fringeDrop>.07))
 assert(high&&(high.frontEdge>.05||high.fringeDrop<-.05))
 for(const c of [low,high]){
   assert(Math.abs(c.frontEdge)<=.96&&Math.abs(c.fringeDrop)<=.72&&Math.abs(c.cornerEdge)<=.71)
 }
}
for(const id of [0,1,3,9,11,15,17]){
 assert.equal(fitForelock([61,54,41,24],pose,id,hairStyles[id][1],{},1),null)
}
const cut=8
const pr=hairStyles[cut][1]
const sample={pose,appearance:{
 metrics:{clearance:[61,51,39,24]},ranked:[{id:cut,rawScore:.9}],match:{earReveal:.22,sideTuck:0}
}}
const on={ears:true,forehead:true}
for(const ignore of [{synthetic:true},{excluded:{pixels:87}}]){
 const values={},out={}
 applyLocks(values,{...sample,...ignore},cut,pr,on,out)
 assert.deepEqual(values,{})
 assert.deepEqual(out,{})
}
const raw={...pr,...sample.appearance.match}
const current={...raw},report={}
applyLocks(current,sample,cut,pr,on,report)
assert.equal(report.keys.length,5)
assert.equal(current.earReveal,.22)
assert(current.fringeDrop>0||current.frontEdge<0)
const saved={...raw}
applyLocks(saved,sample,cut,pr,{ears:false,forehead:false},{})
assert.deepEqual(saved,pr)
const crop=structuredClone(sample),cur={...raw},visible={}
crop.appearance.metrics.cropped=true
applyLocks(cur,crop,cut,pr,on,visible)
assert.deepEqual(visible.keys,['earReveal','sideTuck'])
assert.deepEqual(cur,raw)
console.log('Parted hair, eyebrow rejection, exclusions, pose, range and neutral settings checked')
