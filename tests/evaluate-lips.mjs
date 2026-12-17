import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync}from'node:zlib'
import {models,rig,vol,baseline,model}from'../engine/photo-lab.mjs'
import {safeShape}from'../src/limits.js'
import {Motion}from'../src/motion.js'
const prev=models.hydrate(JSON.parse(gunzipSync(fs.readFileSync('build/v75/preLip/photo.bin'))))
const m=new Motion()
const pairs=Array.from({length:9},(_,i)=>[models.gap[1+i],models.gap[19-i]])
function assess(mesh){
 const stats=pairs.map(([u,l])=>({ids:[u,l],part:[mesh.columns.part[3*u+1],mesh.columns.part[3*l+1]],jaw:[mesh.columns.jaw[3*u+1],mesh.columns.jaw[3*l+1]]}))
 const values=[]
 for(const c of [{jaw:0,part:0},{jaw:.17,part:.31},{jaw:.51,part:.64},{jaw:.84,part:.79},{jaw:.39,part:.6,smile:.79},{jaw:.32,part:.33,upperLip:.8,lowerLip:.8}]){
  const t=safeShape({...baseline,...c})
  vol.solve(t);rig.bind(vol,t)
  const a=m.evaluate(0,t,null,0,false)
  rig.pose(a,null,null,true)
  const measure=i=>mesh.idx[i].reduce((s,k,l)=>s+mesh.weights[i][l]*rig.pos[k*3+1],0)
  const row=pairs.map(([upper,lower])=>+(measure(upper)-measure(lower)).toFixed(4))
  values.push({pose:c,mm:row})
 }
 return {anchors:stats,poses:values}
}
const old=assess(prev),now=assess(model)
for(let r of now.anchors){
 assert.ok(r.part[0]>.15&&r.part[1]<-.15)
 assert.ok(r.jaw[1]<r.jaw[0]-1.5)
}
for(const g of now.poses.slice(1))assert.ok(g.mm.every(y=>y>0))
for(let k=1;k<=3;k++)assert.ok(now.poses[k].mm[4]>now.poses[k-1].mm[4])
console.log('consistent upper/lower movement',now.anchors.length,'/9',old.poses.map(g=>g.mm[4]),now.poses.map(g=>g.mm[4]))
fs.writeFileSync('qa/v75/aperture-kinematics.json',JSON.stringify({old,now},null,2))
