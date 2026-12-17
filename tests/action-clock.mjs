import assert from 'node:assert/strict'
import {ManualActions}from '../src/lib/manual-actions.js'
import {Motion}from '../src/motion.js'
for(const step of [1/60,1/24,.12,.81,11]){
 const m=new Motion(21),timing=new ManualActions()
 m.evaluate(0,{},null,0,false)
 let t=143
 for(const key of ['pulse','manualBlink','swallowAt'])timing.play(key,t)
 const data=[]
 while(timing.active){
   t+=step;timing.sync(t,m)
   data.push(m.evaluate(t,{},null,0,false))
   assert.ok(data.length<300)
 }
 const yaw=data.map(x=>x.yaw)
 const last=data.at(-1)
 assert.ok(Math.max(...yaw)>24&&Math.min(...yaw)<-21)
 assert.ok(Math.max(...data.map(a=>a.blinkL))>.95)
 assert.ok(Math.max(...data.map(a=>a.swallow))>.92)
 assert.equal(last.yaw,0);assert.equal(last.swallow,0);assert.equal(last.blinkL,0)
 timing.play('pulse',t);timing.sync(t+1,m);timing.cancel('pulse',m)
 assert.equal(m.evaluate(t+2,{},null,0,false).yaw,0)
 console.log('PASS',step,data.length,Math.min(...yaw),Math.max(...yaw))
}
