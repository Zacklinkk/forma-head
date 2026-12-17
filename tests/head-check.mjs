import {gunzipSync}from 'node:zlib'
import {decodeData,Rig,Volume}from '../src/rig.js'
import {alt,second,revision} from '../src/lib/artist.js'
import {surface,contour,changedSurface}from '../src/photo/head-surface.js'
import {solveHead,headPlot} from '../src/photo/head-fit.js'
import {fit}from '../src/photo/solver.js'
import {hydrate}from '../src/photo/model.js'
import assert from'node:assert/strict'
import fs from'node:fs'
import {createRequire}from 'node:module'
const require=createRequire(import.meta.url)
const {PNG,jpegjs}=require('../node_modules/playwright-core/lib/utilsBundle.js')
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const json=k=>JSON.parse(fs.readFileSync(k))
const model=hydrate(JSON.parse(gunzipSync(fs.readFileSync('build/photo.bin'))))
const mesh=surface(new Rig(open('face')),new Volume(open('fields')))
const photos={}
const inputs=process.env.SEGLIST?.split(',')||['segmentTruth']
for(let dir of inputs)for(let [path,{obs,w,h}]of Object.entries(json('build/'+dir+'/data.json'))){
 const key=path.split('/').at(-1)
 const mask='build/'+dir+'/'+key+'.mask'
 const im=photos[key.split('.')[0]]={...obs,parts:{w,h,classes:fs.readFileSync(mask)}}
 const raw='build/'+dir+'/'+key+'.raw'
 if(fs.existsSync(raw))im.rgba=fs.readFileSync(raw)
 else if(fs.existsSync(path)&&!process.env.MASKONLY){
   if(path.endsWith('.png'))im.rgba=PNG.sync.read(fs.readFileSync(path)).data
   if(path.endsWith('.jpg'))im.rgba=jpegjs.decode(fs.readFileSync(path)).data
 }
}
const base={...second.values,...revision,oralSupport:.91}
const result={}
const keys=['crown','skullWidth','foreheadHeight','occiput','occiputHigh','occiputLow','ears','earScale','earUp']
const fixed=n=>Math.round(n*1000)/1000
const rest=mesh.at(base),fem=mesh.at(alt.values)
const disk=process.env.CACHE?'build/repeat-head-'+process.env.CACHE+'/' : null
if(disk)fs.mkdirSync(disk,{recursive:true})
const list=process.argv.slice(2)
const all=list.length?list:[...Object.keys(photos),'m0+m46+m-53','wide0+wide46+wide-53','narrow0+narrow46+narrow-53']
for(const item of all){
 const names=item.split('+')
 const ims=names.map(n=>photos[n])
 const female=['baldF','female','coverF','ponytail'].includes(names[0])
 const b=['turned','widerTemple'].includes(item)?{}:female?alt.values:base
 const fn=disk+item+'.json'
 let answer
 if(disk&&fs.existsSync(fn))answer=json(fn)
 else {
   answer=fit(model,ims,b,{start:'current'})
   if(disk)fs.writeFileSync(fn,JSON.stringify({post:answer.post,solution:answer.solution,changed:answer.changed,
    views:answer.views.map(({origin,mag,distance,profile})=>({origin,mag,distance,profile}))}))
 }
 const get=mesh.at
 if(disk&&fs.existsSync(fn+'.f32')){
   const data=fs.readFileSync(fn+'.f32')
   mesh.at=()=>new Float32Array(data.buffer,data.byteOffset,data.byteLength/4)
 }
 const t=performance.now()
 const h=solveHead(model,mesh,answer,ims,b,{rest:female?fem:rest})
 if(disk&&get===mesh.at)fs.writeFileSync(fn+'.f32',h.P)
 mesh.at=get
 const elapsed=Math.round(performance.now()-t)
 const stats=h.views.map((q,j)=>{
   const p=headPlot(h,j),obs=q.obs
   for(const u of obs){
    if(!['edit','skin'].includes(u.kind))assert.ok(u.weight===0&&!u.target)
   }
   return {yaw:fixed(q.L.yaw),pitch:fixed(q.L.pitch),mag:fixed(q.L.mag),tags:q.tags,
    top:obs.filter(v=>v.zone==='top'&&v.kind==='skin').length,
    vault:obs.filter(v=>v.zone!=='ear'&&v.kind==='skin').length,tip:p.points[0].map(fixed),
    before:h.before[j].pixels==null?null:fixed(h.before[j].pixels),after:h.after[j].pixels==null?null:fixed(h.after[j].pixels)}
 })
 const v=Object.fromEntries(keys.map(k=>[k,fixed((h.values[k]||0)-(b[k]||0))]))
 const r=result[item]={ms:elapsed,change:v,views:stats,loss:h.history.map(fixed)}
 for(const [j,value]of r.loss.entries())if(j)assert.ok(value<=r.loss[j-1]+1.e-6)
 assert.ok(Object.values(v).every(Number.isFinite))
 console.log(item,elapsed,stats[0].tags.skin,stats[0].vault,stats[0].tags.hair,stats[0].before,stats[0].after,'=>',Object.values(v).join(' '))
}
fs.writeFileSync('qa/'+(process.env.OUT||'head-check')+'.json',JSON.stringify(result,null,2)+'\n')
