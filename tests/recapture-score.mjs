// Measure ordinary 2D appearance mismatch after rendering. These are not
// independent 3-D correspondences and must not be used to rate identity.
import fs from'node:fs'
import assert from'node:assert/strict'
import {getPhoto,read,models}from'../engine/photo-lab.mjs'
import {distances,registered}from'../src/photo/refine.js'
const dir='qa/v75/',work='build/v75/'
const images=read(work+'recapture/results.json'),cameras=read(dir+'recapture/orientations.json')
const r=x=>+x.toFixed(4), keys=['R1','R2','R3']
const out={angles:cameras,method:'139 possible anchors filtered by source mask. Same detector on input and 730x820 posed render, one global 2D similarity. No manual labels. Per-visible-point mean errors in working px and % of detected outer eye spacing. Texture, pose and detection errors are confounded.',regions:models.regions.slice(0,4).concat(['总计']),cases:{},n:0}
const overlays={}
assert.equal(Object.keys(images).length,24)
for(const k of keys){
 const a=getPhoto(k),markers=a.points
 assert.equal(a.w,cameras[k].originalW)
 const [l,t]=markers[33],[s,b]=markers[263],span=Math.hypot(l-s,t-b)
 const line=overlays[k]={},v=out.cases[k]={outer:r(span),layers:{}}
 for(const mat of ['skin','clay']){
  const part=v.layers[mat]={}
  for(const version of ['base','single','fused','edits']){
   const name=version+'-'+mat,im=images[k+'-'+name].obs
   assert.equal(im.w,730);assert.equal(im.h,820)
   const T={},px=distances(a,im,null,T),pct=px.map(x=>r(100*x/span))
   const xy=registered(a,im),M=new Set(T.anchors)
   const path=q=>models.traces.map(ids=>ids.map(i=>M.has(i)?q[i].slice(0,2).map(r):null))
   if(!line.ref){
    line.ref=path(markers)
    let U=T.anchors.map(i=>markers[i][0]),V=T.anchors.map(i=>markers[i][1])
    const lo=Math.min(...U),hi=Math.max(...U),top=Math.min(...V),bot=Math.max(...V)
    const side=Math.ceil(Math.max((hi-lo)*1.25,(bot-top)*1.44))
    line.box=[Math.floor((lo+hi-side)/2),Math.floor(top-.33*(side+top-bot)),side,side]
    line.dims=[a.w,a.h]
    v.n=T.anchors.length
    v.counts=[0,1,2,3].map(g=>T.anchors.filter(i=>models.assigned[i]===g).length)
   }
   line[name]=path(xy)
   assert.equal(T.anchors.length,v.n)
   assert.ok(pct.every(x=>x>=0&&x<100))
   part[version]={pct,px:px.map(r)}
   out.n++
  }
  console.log(k,mat,'n',v.n,'outer',v.outer,'pct',Object.values(part).map(d=>d.pct.map(z=>z.toFixed(2)).join('/')).join(' '))
 }
}
fs.writeFileSync(dir+'recapture-summary.json',JSON.stringify(out,null,2))
fs.writeFileSync(work+'check-lines.json',JSON.stringify(overlays))
