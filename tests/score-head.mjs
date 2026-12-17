// Deterministic project regression, not a clinical validation study.
// Cameras and target parameter offsets come from this renderer's rig.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const read=k=>JSON.parse(fs.readFileSync('qa/'+k+'.json'))
const truth=Object.fromEntries(read('headTruth/cases'))
const table=read(process.argv[2]||'headFinal')
const bare=Object.keys(truth).filter(k=>!truth[k].flags.hair&&!k.startsWith('crop'))
const mean=(items,fn)=>+(items.reduce((s,k)=>s+Math.abs(fn(k)),0)/items.length).toFixed(4)
const max=(items,fn)=>Math.max(...items.map(k=>Math.abs(fn(k))))
const one=k=>table[k].views[0]
const grooms=Array.from({length:12},(_,i)=>'g'+i)
const crop=Object.keys(truth).filter(k=>k.startsWith('crop'))
const combinations=Object.keys(table).filter(k=>k.includes('+'))
assert.equal(bare.length,24)
assert.equal(combinations.length,3)
for(const k of Object.keys(truth))assert.ok(table[k],'Missing '+k)
for(const key of grooms){
  assert.ok(one(key).tags.hair>=35&&one(key).top===0)
  for(let k of ['crown','skullWidth','occiput'])assert.equal(table[key].change[k],0,key+' '+k)
}
for(const k of crop){
 assert.ok(one(k).tags.crop>6)
 assert.equal(table[k].change.crown,0)
}
for(const k of ['wide0','narrow0']){
 const sign=k==='wide0'?1:-1
 for(const param of ['skullWidth','crown']){
   assert.ok(sign*table[k].change[param]>.20,k+' '+param)
 }
 assert.ok(one(k).before>one(k).after)
 assert.equal(table[k].change.occiput,0)
 const multi=combinations.find(a=>a.startsWith(k+'+'))
 assert.ok(sign*table[multi].change.occiput>.16)
}
const readout={
 singleFrames:Object.keys(table).length-combinations.length,poseSets:combinations.length,
 reference:{...one('reference'),change:table.reference.change},
 controls:{sameHeadHairStyles:grooms.length,maxAbsCrownChange:max(grooms,k=>table[k].change.crown),maxAbsWidthChange:max(grooms,k=>table[k].change.skullWidth),
   croppedViews:crop.length,maxAbsCroppedCrownChange:max(crop,k=>table[k].change.crown)},
 bare:{n:bare.length,meanAbsolute:{crown:mean(bare,k=>table[k].change.crown-(truth[k].v.crown||0)),width:mean(bare,k=>table[k].change.skullWidth-(truth[k].v.skullWidth||0)),
   pitchDeg:mean(bare,k=>one(k).pitch-(truth[k].pitch||0)),yawDeg:mean(bare,k=>one(k).yaw-(truth[k].angle||0)),
   radialBeforePx:mean(bare,k=>one(k).before),radialAfterPx:mean(bare,k=>one(k).after)}},
 examples:['narrow0','wide0','m0',...combinations].map(key=>({key,target:truth[key.split('+')[0]].v,change:table[key].change}))}
assert.ok(readout.bare.meanAbsolute.radialAfterPx<readout.bare.meanAbsolute.radialBeforePx)
console.log(JSON.stringify(readout.controls),JSON.stringify(readout.bare))
fs.writeFileSync('qa/score-head.json',JSON.stringify(readout,null,2)+'\n')
