import {hairDynamics}from'../src/lib/hair-motion.js'
import {loadGuides}from'../src/lib/scalp-follow.js'
import {Motion}from'../src/motion.js'
import {decodeData}from'../src/rig.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync}from'node:zlib'
const report={}
for(let k=0;k<6;k++){
 const d=decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+(k?'style'+k:'groom')+'.bin'))).buffer)
 const guides=loadGuides(d),b=hairDynamics(d,[],guides),m=new Motion()
 m.turn()
 let trace=[],frames=0,settled=0,maxRoot=0
 const names=['top','front','rear','sides','tail','tiedSection']
 for(let j=0;j<360;j++){
  const t=j/60,pose=m.evaluate(t,{},null,0,false)
  b.solve(pose,1/60)
  const values=names.map(()=>0),n=names.map(()=>0)
  for(let i=0;i<b.groupN;i++){
   if(!b.limit[i])continue
   const tied=b.zone[i]===4
   let s=i*6*4,p=4*i*6+(tied?12:20),h=3*(i*6+4)
   if(tied)assert.equal(Math.hypot(...b.pixels.subarray(s+20,s+23)),0)
   const x=b.pos[h],y=b.pos[h+1],z=b.pos[h+2]
   const dist=Math.hypot(b.pixels[p],b.pixels[p+1],b.pixels[p+2])
   maxRoot=Math.max(maxRoot,Math.hypot(...b.pixels.subarray(s,s+3)))
   assert.ok(Number.isFinite(dist)&&dist<=b.limit[i]+.005,k+' '+dist)
   let zone=tied?5:b.zone[i]===3?4:y>82?0:z< -127?2:Math.abs(x)>57?3:1
   n[zone]++;values[zone]+=dist*dist
  }
  trace.push(values.map((v,i)=>Math.sqrt(v/(n[i]||1))))
  if(j>341)settled=Math.max(settled,...trace.at(-1))
  frames++
 }
 const peak=Object.fromEntries(names.map((name,i)=>[name,+Math.max(...trace.map(f=>f[i])).toFixed(3)]))
 report[k]={peak,frames,maxRoot,settled}
 console.log(k,JSON.stringify(report[k]))
 assert.equal(maxRoot,0)
 assert.ok(settled<.09)
 if(k===0)for(let n of names.slice(0,4))assert.ok(peak[n]>.35)
 if(k>=4){assert.ok(peak.tail>5);assert.ok(peak.tiedSection>.05&&peak.tiedSection<peak.tail)}
}
fs.writeFileSync('qa/motion.json',JSON.stringify(report,null,2))
