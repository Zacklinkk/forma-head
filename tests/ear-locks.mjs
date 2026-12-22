import assert from 'node:assert/strict'
import table from '../src/lib/salon-ears.json' with {type:'json'}
import {earWindows,fitEarLocks} from '../src/photo/ear-locks.js'
import {hairStyles} from '../src/lib/groom-styles.js'

const p=[];p[234]=[-70,0];p[454]=[70,0]
const plane={p,w:440,h:520,s:2,map:true,pixel:(x,y)=>[220+2*x,175-2*y],region:x=>x>220?3:1}
const pair=earWindows(plane)
assert.deepEqual(pair,[0,1])
assert.deepEqual(earWindows({...plane,region:x=>x>220?1:2}),[1,0])
for(const patch of [{s:.7},{w:374},{map:null},{p:[]},{region:()=>6},{region:()=>5},{region:()=>0}]){
 assert.equal(earWindows({...plane,...patch}),null)
}
assert.deepEqual(Object.keys(table).map(Number),[7,8,10,15,16,18])
const pose={pitch:0,yaw:0}
for(const [i,entries]of Object.entries(table)){
 const prior=hairStyles[i][1]
 assert.deepEqual(entries[0].slice(0,2),[prior.earReveal,prior.sideTuck])
 assert.equal(entries.length,11)
 for(const r of entries){
    assert.equal(r.length,4)
    assert(r.every(Number.isFinite))
    assert(r[0]>=0&&r[0]<=1&&Math.abs(r[1])<=1&&r.slice(2).every(v=>v>=0&&v<=1))
 }
 const closed=fitEarLocks([0,0],pose,i,prior)
 const open=fitEarLocks(entries[2].slice(2),pose,i,prior)
 assert(open.earReveal>closed.earReveal,i)
 assert(Math.abs(closed.sideTuck)<.01)
 for(const k of [null,[0],[0,NaN]])assert.equal(fitEarLocks(k,pose,i,prior),null)
 for(const angle of [{pitch:0,yaw:17},{pitch:-21,yaw:0},{}])
    assert.equal(fitEarLocks(pair,angle,i,prior),null)
 assert.equal(fitEarLocks(pair,pose,i,prior,.23),null)
}
for(const k of [9,11,17])assert.equal(fitEarLocks(pair,pose,k,hairStyles[k][1]),null)
for(const k of [7,8,18]){
 const prior=hairStyles[k][1]
 assert(fitEarLocks([.55,0],pose,k,prior).sideTuck<-.16)
 assert(fitEarLocks([0,.55],pose,k,prior).sideTuck>.16)
}
console.log('Occlusion, asymmetric tucks, crop, exclusions, pose and control bounds checked')
