// Confirm the measured overlay is a common 2D similarity of the actual
// re-detection. Exercise occluded, excluded and manually restored landmarks.
import assert from'node:assert/strict'
import fs from'node:fs'
import {distances,registered}from'../src/photo/refine.js'
import {traces,primary,assigned}from'../src/photo/model.js'
const det=JSON.parse(fs.readFileSync('build/detector/detected.json'))['source/head/reference.jpg']
const frames=structuredClone(det)
const ids=[...new Set([...traces.flat(),...primary])]
const n=ids.length
assert.equal(n,139)
const rotate=(x,y)=>[170+1.26*x-.22*y,48+1.26*y+.22*x]
frames.points=det.points.map(([x,y])=>rotate(x,y))
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' and '+y)
near(distances(det,frames)[4],0)
frames.points[234][0]+=13;frames.points[61][1]+=10
function check(skipped){
 const score=distances(det,frames)
 const xy=registered(det,frames)
 let sums=Array(5).fill(0),count=Array(5).fill(0)
 for(const i of ids){
  if(skipped.includes(i))continue
  const d=Math.hypot(xy[i][0]-det.points[i][0],xy[i][1]-det.points[i][1])
  for(const k of [assigned[i],4]){sums[k]+=d;count[k]++}
 }
 assert.equal(count[4],n-skipped.length)
 sums.forEach((s,k)=>near(s/count[k],score[k]))
 return score[4]
}
assert.ok(check([])>.12)
const index=i=>Math.floor(det.points[i][0])+Math.floor(det.points[i][1])*det.w
det.parts={w:det.w,h:det.h,classes:new Uint8Array(det.w*det.h).fill(3)}
det.excluded={pixels:new Uint8Array(det.w*det.h)}
det.parts.classes[index(234)]=1
det.excluded.pixels[index(61)]=1
near(check([234,61]),0)
det.edits={61:true}
assert.ok(check([234])>.05)
det.edits[234]=true
assert.ok(check([])>.12)
console.log(n,'anchors. Reprojection, occlusion, exclusion and manual override are consistent.')
