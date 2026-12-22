import assert from 'node:assert/strict'
import {fitLoft} from '../src/photo/loft.js'
import {applyLocks} from '../src/photo/fitted-locks.js'
import profiles from '../src/lib/salon-response.json' with {type:'json'}
import {hairStyles} from '../src/lib/groom-styles.js'
import {liftKnots} from '../src/lib/groom-levels.js'

const pose={yaw:-1,pitch:3}
const id=8
const ref=profiles[id],prior=hairStyles[id][1]
for(const p of Object.values(profiles)){
 assert.equal(p.loft.length,8)
 assert.equal(p.edgeLift.length,4)
 assert([...p.loft,...p.edgeLift].every(x=>x===null||Number.isFinite(x)))
}
const ranges=[[0,14],[16,28],[30,42],[44,54],[56,66],[68,78]]
function capture(amount,face={},extra=[]){
 const rim=[...ref.shape,...ref.extent].map((r,i)=>{
   if(!r)return null
   const [mu,h,w,z,,vy,vx,f,a,t]=r
   return mu+h*(face.crown||0)+w*(face.skullWidth||0)+z*(face.occiput||0)
      +vy*(face.crownVolume||0)+vx*(face.sideVolume||0)
      +f*(face.width||0)+a*(face.foreheadHeight||0)+t*(face.templeSpan||0)
      +(ref.loft[i]||0)*amount+(extra[i]||0)
 })
 const rays=[]
 for(let dir=-78;dir<=78;dir+=2){
   const j=ranges.findIndex(([a,b])=>a<=Math.abs(dir)&&Math.abs(dir)<=b)
   rays.push({dir,covered:20,end:rim[j]})
 }
 const metrics={high:rim[6],bilateralWidth:rim[7]}
 return {scalp:{rays},metrics,ranked:[{id,rawScore:.97}]}
}
const estimate=(info,face={},p=pose,q=1)=>fitLoft(info,p,id,prior,face,q)
const head={crown:.32,skullWidth:.31,occiput:-.26,width:.14,templeSpan:.23,
            foreheadHeight:.17,crownVolume:.47,sideVolume:.24}
for(const shape of [{},head]){
 assert.equal(estimate(capture(0,shape),shape),0)
 assert.equal(estimate(capture(.18,shape),shape),0)
 // A single outlying direction or changing only the high/width estimates
 // cannot justify an overall inflation.
 assert.equal(estimate(capture(0,shape,[12,0,0,0,0,0,11,19]),shape),0)
 for(const b of [-.56,-.4,.38,.665]){
   const y=estimate(capture(b,shape),shape)
   assert(liftKnots.includes(y)&&Math.abs(b-y)<.11,[b,y])
 }
}
{
 const info=capture(.57)
 for(const mode of ['cropped','sideClipped']){
   assert.equal(estimate({...info,metrics:{...info.metrics,[mode]:true}}),null)
 }
 for(const patch of [{scalp:null},{metrics:{}},{scalp:{rays:info.scalp.rays.filter(r=>r.dir>=0)}}]){
   assert.equal(estimate({...info,...patch}),null)
 }
 assert.equal(estimate(info,{},pose,.31),null)
 assert.equal(estimate(info,{},{...pose,yaw:22}),null)
 assert.equal(estimate(info,{},{...pose,pitch:17}),null)
 assert.equal(estimate(info,{},{pitch:0}),null)
 assert.equal(fitLoft(info,pose,0,{},{},1),null)
 for(const volume of [true,false]){
   const out={},current={bulk:0}
   applyLocks(current,{appearance:info,pose},id,prior,{volume},out)
   assert.deepEqual(out.keys,['bulk'])
   assert.equal(current.bulk,volume?estimate(info):0)
 }
}
console.log('Verified common hair volume, independent skull changes and clipped/oblique fallback')
