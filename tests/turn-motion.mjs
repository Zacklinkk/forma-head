// Check each 24 fps simulation step. Translation of the base head does
// not count as a secondary hair displacement in these measurements.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {frameFile,version,fingerprint} from '../engine/open/turns/clip-cache.mjs'
const [label='moving',list='7,15,18,8,10,16,9,11,17']=process.argv.slice(2)
assert(/^[\w-]+$/.test(label))
const totals=[]
for(const id of list.split(',').map(Number)){
  const folder='qa/turns/'+label+'/'+id
  const clip=JSON.parse(fs.readFileSync(folder+'/clip.json'))
  assert.equal(clip.id,id);assert.equal(clip.W,584);assert.equal(clip.H,748)
  assert.equal(clip.version,version)
  assert.equal(clip.hashes.length,200)
  const {frames}=clip
  assert.equal(frames.length,200)
  const hashes=new Set()
  for(const [n,r] of frames.entries()){
    assert.equal(r.length,13);assert.equal(r[0],n)
    assert(r.every(Number.isFinite))
    assert.equal(r[11],0,'Free displacement of a follicle')
    assert.equal(r[12],0,'Free displacement of the elastic')
    assert(r[5]<=90&&r[5]>=Math.max(...r.slice(6,11))-.0001)
    if(n){
      const prev=frames[n-1]
      assert(r[4]>=prev[4]&&r[4]-prev[4]<3.5)
      assert(Math.abs(r[1]-prev[1])<9)
    }
    const bytes=fs.readFileSync(frameFile(folder,n))
    assert(bytes.length>7200&&bytes.readUInt16BE(0)===0xffd8&&bytes.readUInt16BE(bytes.length-2)===0xffd9)
    const digest=fingerprint(bytes)
    assert.equal(digest,clip.hashes[n]);hashes.add(digest)
  }
  assert(hashes.size>=190)
  const peak=col=>Math.max(...frames.map(r=>Math.abs(r[col])))
  assert(peak(1)>15&&peak(3)>.75&&peak(4)===180)
  const zones=[6,7,8,9,10].map(peak)
  if([9,11,17].includes(id))assert(zones[3]>.5&&zones[4]>.02)
  else assert(zones[1]>.2&&zones[2]>.2)
  assert(zones[0]>.03)
  const stats={id,frames:frames.length,unique:hashes.size,maximum:peak(5),zones,roots:peak(11),ties:peak(12)}
  console.log(JSON.stringify(stats))
  totals.push(stats)
}
console.log(totals.length,'cuts',totals.reduce((v,m)=>v+m.frames,0),'views, simulated attachments pinned')
