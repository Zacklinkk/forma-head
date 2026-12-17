import fs from'node:fs'
import {gunzipSync}from'node:zlib'
import {hydrate,headPose}from'../src/photo/model.js'
import {fit}from'../src/photo/solver.js'
import {alt,second,revision} from '../src/lib/artist.js'
const json=p=>JSON.parse(fs.readFileSync(p))
let db={...json('build/detector/detected.json'),...Object.fromEntries(Object.entries(json('build/detector/'+(process.env.PHOTO_CALIBRATION||'calibration')+'.json')).map(([k,v])=>[k.replace('calibration4','calibration'),v]))}
let data=hydrate(JSON.parse(gunzipSync(fs.readFileSync('build/photo.bin'))))
let list=(k)=>db['qa/calibration/'+k+'.png']
let cases=[
 ['baseline',[list('v0')]],['withoutSpecs',[list('clear0')]],
 ...['round','slim','express'].flatMap(k=>[[k,[list(k+'0')]],[k+'multi',[list(k+'0'),list(k+'36'),list(k+'-48')]]]),
 ['source',[db['source/head/reference.jpg']]],
 ['artist',[db['source/artist/user.png']]],
 ['actual',[db['qa/turn/000.png'],db['qa/turn/045.png']]],
 ['fromUser2',[db['source/head/reference.jpg']],{...second.values,...revision,oralSupport:.91}],
 ['baseMulti',[list('v0'),list('v45'),list('v-45')]]
]
const results={}
for(let [k,ims,base] of cases){
 let start=performance.now()
 let q=fit(data,ims,base??{},{asymmetry:false,start:'current'})
 let vals=Object.fromEntries(Object.entries(q.solution).filter(([k,v])=>Math.abs(v)>.13).map(([k,v])=>[k,+v.toFixed(2)]))
 const score=a=>a.map(t=>+t.averages.at(-1).toFixed(3))
 const info={before:score(q.before),after:score(q.after),time:+(performance.now()-start).toFixed(1)}
 results[k]={...info,vals:q.solution,cams:q.post,fit:q.fitPath,original:q.orig}
 console.log(k,info.before.join(' '),'=>',info.after.join(' '),info.time,JSON.stringify(vals))
}
fs.writeFileSync('qa/inversion.json',JSON.stringify(results,null,2))
