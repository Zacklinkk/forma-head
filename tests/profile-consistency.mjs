// Held-out geometry with independently detected true profiles. Nose-to-crown
// chords are observations, never taken from the target in this fitting pass.
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {getPhoto,read,model,baseline,recover}from'../engine/photo-lab.mjs'
import {suggestProfile}from'../src/photo/profile.js'
import {alignVolume}from'../src/photo/field.js'
import {projectedVolume}from'../src/lib/registration.js'
const {PNG}=createRequire(import.meta.url)('../node_modules/playwright-core/lib/utilsBundle.js')
const {variants}=read('qa/v75/oracle/plan.json')
const records=read('build/v75/oracleProfile/results.json')
process.env.LABBASE='build/portable74'
const {getVertices,rig,areas,dimensions,score}=await import('../engine/photo-lab.mjs?profile')
const P=getVertices(),W=areas(P)
const input=read('qa/v75/reverse75Final/results.json')
const results={};let n=0
for(let [k,c]of Object.entries(variants)){
 const id=k+'-profile',entry=records[id]
 const {width:w,height:h,data:rgba}=PNG.sync.read(fs.readFileSync(entry.path))
 const parts={...entry.part,classes:fs.readFileSync('build/v75/oracleProfile/'+id+'.bin')}
 const p={w,h,rgba,id,parts,profile:true,suggested:true,edits:{}}
 const picked=suggestProfile(p)
 if(!picked||picked.ambiguous)continue
 p.points=picked.points;n++
 const refs=[k+'-front',k+'-left',k+'-right',k+'-bareLeft',k+'-bareRight'].map(a=>getPhoto(a))
 const row=results[k]={}
 for(let [m,photos]of Object.entries({pair:[refs[0],p],hair:[...refs.slice(0,3),p],exposed:[refs[0],...refs.slice(3),p]})){
    const {q,h:head,settings,views}=recover(photos,baseline,{enabled:Array(6).fill(true),asymmetry:true})
    const warp=alignVolume(model,q,Array(6).fill(true),true)
    const pred=getVertices(settings)
    if(warp)projectedVolume(pred,rig.rest,warp)
    const goal=getVertices({...baseline,...c})
    const dim=dimensions(pred),ideal=dimensions(goal)
    const metric=score(pred,goal,P,W)
    row[m]={upper:metric.upper.mean,ear:metric.ear.mean,face:metric.face.mean,
       height:Math.abs(dim.top-ideal.top),width:Math.abs(dim.breadth-ideal.breadth),depth:Math.abs(dim.back-ideal.back),
       mag:views.at(-1).mag,top:views.at(-1).top,side:views.at(-1).tags.skin}
 }
 console.log(k,row.pair.upper,row.hair.upper,row.exposed.upper,row.pair.mag,row.exposed.mag)
}
const avg=(name,key)=>Math.round(Object.values(results).reduce((a,b)=>a+b[name][key],0)*10000/n)/10000
const out={profiles:n,summary:{}}
for(const [name,f]of Object.entries({single:'single',render:'render',renderScalp:'renderScalp',pair:null,hair:null,exposed:null})){
 const direct=input.agg.find(q=>q.mode===f)
 const row=out.summary[name]={}
 for(const key of ['upper','ear','face','height','width','depth'])row[key]=f?direct[key]:avg(name,key)
}
console.table(out.summary)
fs.writeFileSync('qa/v75/'+(process.env.NAME||'profile-consistency')+'.json',JSON.stringify(out,null,2))

