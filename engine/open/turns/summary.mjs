// Summarize only preset-level numbers. Keep images, camera matrices,
// per-pixel descriptors and browser traces out of the distributed report.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const [now='head-79',prior='head-78',normal='fits',mirror='mirror',crop='crop']=process.argv.slice(2)
for(const k of [now,prior,normal,mirror,crop])assert(/^[A-Za-z0-9_-]+$/.test(k))
const root='qa/turns/analysis/'
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const ids=[7,15,18,8,10,16,9,11,17]
const names=ids.map(k=>hairStyles[k][0])
const round=n=>+n.toFixed(4)
const results=[prior,now].map(k=>read(root+k+'-scores.json'))
const nameIndex=t=>ids.find(i=>t.endsWith(hairStyles[i][0]))
const counts=samples=>({
  count:samples.length,
  first:samples.filter(q=>q.predicted===q.id).length,
  top3:samples.filter(q=>q.first3.includes(q.id)).length
})
const rows=ids.map((id,i)=>{
  const name=names[i]
  const masks=results.map(file=>{
    const q=file[id].map(t=>t.iou)
    assert.equal(q.length,3)
    assert(q.every(t=>t>=0&&t<=1))
    return q
  })
  const poses=read('qa/salon/'+id+'-check.json')
  assert.equal(poses.length,2)
  const replay=poses.map(x=>({id,predicted:x.hair,first3:x.ranked.slice(0,3).map(t=>t.id)}))
  const photos=Object.fromEntries([['normal',normal],['mirror',mirror],['crop',crop]].map(([mode,dir])=>{
    const info=read(root+dir+'/'+id+'.json')
    assert.equal(info.id,id)
    assert.equal(info.expected,name)
    assert.equal(info.mode,mode)
    const predicted=nameIndex(info.detected)
    assert.equal(predicted===id,info.matched)
    return [mode,{id,predicted:predicted??info.detected,first3:info.candidates.slice(0,3).map(t=>nameIndex(t)??t),
      femaleBase:info.base.includes('女性基底'),hasTip:!!info.advice}]
  }))
  return {id,name,v78:masks[0],v79:masks[1],replay,photos}
})
const mean=k=>[0,1,2].map(a=>round(rows.reduce((s,row)=>s+row[k][a],0)/rows.length))
const better=rows.reduce((s,r)=>s+r.v79.filter((v,i)=>v>r.v78[i]).length,0)
const photoTest=Object.fromEntries(['normal','mirror','crop'].map(mode=>{
 const input=rows.map(r=>r.photos[mode])
 return [mode,{...counts(input),femaleBase:input.filter(r=>r.femaleBase).length,hints:input.filter(r=>r.hasTip).length}]
}))
const report={
  inputs:'Nine generated hairstyle sheets used in design and tuning. No human test set.',
  angles:['front','side','back'],
  definitions:{
    iou:'Overlap of registered dark regions within the common valid area.',
    replay:'Two synthetic variants of the public head per cut. Appearance analysis with the styling basis specified.',
    photos:'Front panel only. Browser file input, automatic basis and preset. Other panels withheld.',
    mirror:'Same inputs after horizontal reversal.',
    crop:'Same front panels at 77% width and 60% height, removing top and ends.',
    first3:'First three preset suggestions in the ranker or browser. ID numbers refer to groom-styles.js.'
  },
  iou:{v78:mean('v78'),v79:mean('v79'),better,total:rows.length*3},
  replay:counts(rows.flatMap(r=>r.replay)),photos:photoTest,
  rows
}
fs.writeFileSync(root+'summary.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify({iou:report.iou,replay:report.replay,photos:report.photos}))
