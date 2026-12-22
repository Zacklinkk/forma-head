// Exact numeric signatures for the current and previous editions.
// The purpose is invariance and coverage, separate from photo validation.
import assert from 'node:assert/strict'
import {W,H,cell,top} from '../src/photo/silhouette.js'
import {compareDirection} from '../src/photo/hair-direction.js'
import {rankHair,hairGuidance} from '../src/photo/match-hair.js'
import previous from '../src/lib/groom-previous.json' with {type:'json'}
import shapes from '../src/lib/groom-shapes.json' with {type:'json'}
import details from '../src/lib/groom-detail.json' with {type:'json'}

function expandMask(mask){
 const sample=[]
 for(let i=0;i<mask.length;i+=2)sample.push(...Array(mask[i]).fill(mask[i+1]))
 assert.equal(sample.length,W*H)
 return Int8Array.from(sample)
}
function score(id,{mask,field,width,end,length},flip,trim){
 const sample=expandMask(mask)
 assert.equal(field.length,14*16*3)
 const query=new Int8Array(W*H),flow=new Int8Array(field.length)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const h=top-y*cell,off=(x+.5-W/2)*cell
   const cropped=trim&&(h>111||h< -117||Math.abs(off)>111)
   query[y*W+x]=cropped?-1:sample[y*W+(flip?W-1-x:x)]
 }
 for(let y=0;y<16;y++)for(let x=0;x<14;x++){
   if(trim&&y<2)continue
   const j=3*(14*y+x),k=3*(14*y+(flip?13-x:x))
   flow[j]=field[k];flow[j+1]=flip?-field[k+1]:field[k+1];flow[j+2]=field[k+2]
 }
 assert(Math.abs(compareDirection(flow,field,flip)-compareDirection(field,flow,flip))<1e-8)
 const metrics={width,end,length,cropped:trim,croppedLow:trim,sideClipped:trim,endClipped:trim,bang:id===17?30:60}
 const opts={isFemale:true,metrics}
 const result=rankHair(query,flow,0,opts)
 assert.equal(result.length,shapes.length)
 assert.equal(new Set(result.map(t=>t.id)).size,result.length)
 assert(result.every(t=>Number.isFinite(t.rank)))
 if(!trim)assert.equal(result[0].id,id)
 else assert(result.slice(0,4).some(t=>t.id===id))
 return result
}
for(const key of Object.keys(previous)){
 const id=Number(key)
 for(const data of [previous[id],{...details[id],mask:shapes[id]}])for(const crop of [false,true]){
    const direct=score(id,data,false,crop),mirror=score(id,data,true,crop)
    assert.deepEqual(direct.map(s=>[s.id,s.rank]),mirror.map(s=>[s.id,s.rank]))
 }
}
// A hem that falls off the image must contribute neither estimated
// length nor the remaining, heavily truncated amount of hair.
const reference=18
const q=expandMask(shapes[reference])
const choice=metrics=>rankHair(q,details[reference].field,0,{isFemale:true,metrics})
for(const clipped of ['endClipped','croppedLow']){
 const a={...details[reference],[clipped]:true}
 assert.deepEqual(choice(a),choice({...a,end:-360,length:5}))
}
const cut={...details[reference],sideClipped:true}
assert.deepEqual(choice(cut),choice({...cut,width:76,length:4}))
assert.equal(compareDirection(null,null),0)
assert.equal(hairGuidance(null),'')
const t={hair:8,ranked:[{id:8,rank:.82},{id:18,rank:.81}],metrics:{endClipped:true}}
assert.match(hairGuidance(t),/发尾/)
assert.match(hairGuidance({...t,metrics:{cropped:true}}),/头顶.*发尾/)
assert.match(hairGuidance({...t,metrics:{cropped:true,endClipped:true}}),/头顶.*发尾/)
assert.match(hairGuidance({...t,hair:9}),/发圈/)
assert.match(hairGuidance({...t,metrics:{}}),/轮廓相近/)
assert.equal(hairGuidance({...t,sideHairPromoted:17}),'')
console.log('Hair silhouettes and directions, 2 editions × 9 cuts × 2 views × 2 masks, hints OK')
