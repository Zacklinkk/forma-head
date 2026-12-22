// Evaluate the shipped strengths on held-out rows BEFORE the geometry
// and projection solve. Run after measure-gnm.mjs. No photos required.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {adjustEstimate} from '../../src/photo/estimate.js'

const root='qa/train'
const {keys}=JSON.parse(fs.readFileSync(root+'/schema.json'))
const operator=JSON.parse(gunzipSync(fs.readFileSync(process.argv[2]||root+'/input/transfer.bin')))
const windows={
 controls:keys,
 jaw:'chin chinWidth jawDrop mandible lowerFace width jawArc chinRound jawRound cheekFill chinOut mentalPad jawTaper jawSlope'.split(' '),
 core:'eyeSize spacing slant browHeight mouthWidth nasal bridge alar jawDrop mandible chin chinWidth width lowerFace malar'.split(' ')
}
const rows=[]
for(let i=1792;i<2048;i++){
 const raw=fs.readFileSync(root+'/features/'+i+'.dat')
 const a=new Float32Array(Uint8Array.from(raw).buffer)
 assert.equal(a.length,3038)
 assert(a.every(Number.isFinite))
 const before=Array.from(a.subarray(124,238))
 const features={head:a.subarray(238,314),aligned:a.subarray(314,1640),detail:a.subarray(1640,2966),pose:a.subarray(2966,2972)}
 const after=adjustEstimate(keys,before.slice(),{confidence:a[0],features,operator})
 rows.push({before,after,target:a.subarray(3,117)})
}
const avg=f=>rows.reduce((s,x)=>s+f(x),0)/rows.length
const result={n:rows.length}
for(const key of ['before','after']){
 const out=result[key]={}
 for(const [name,list] of Object.entries(windows)){
   const indices=list.map(k=>keys.indexOf(k))
   assert(indices.every(k=>k!==-1))
   out[name]=Math.sqrt(avg(row=>indices.reduce((total,j)=>total+(row.target[j]-row[key][j])**2,0))/indices.length)
 }
 out.preset=avg(row=>(row[key][113]>.5)===(row.target[113]>.5))
}
const json=JSON.stringify(result,null,2)+'\n'
fs.writeFileSync(root+'/installed-summary.json',json)
console.log(json)
