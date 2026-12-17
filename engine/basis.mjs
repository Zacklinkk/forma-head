// Evaluate shape responses on the same anchors as the visible skin.
import fs from 'node:fs'
import {transverse}from './transverse.mjs'
import {gzipSync,gunzipSync}from'node:zlib'
import {decodeData,Volume,Rig,shapeKeys}from'../src/rig.js'
import {pairs}from'../src/cranial.js'
import {safeShape}from'../src/limits.js'
import {rebindAperture}from './lip-anchors.mjs'
const anchors=JSON.parse(fs.readFileSync('build/photo-anchors.json'))
const open=n=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+n+'.bin'))).buffer)
const rig=new Rig(open('face')),vol=new Volume(open('fields'))
rebindAperture(anchors,rig,vol)
const {idx,weights,views,D}=anchors
let stripModel=null
const keys=shapeKeys.filter(k=>k==='earHollow'||!/^ear|^neck|^occiput|^lash|^browK|^throat|^lobe/.test(k)).concat(['smile','joyPull','cheekRaise','eyeOpen','squint','part','jaw','lowerCover','wide','round','raise','knit','lipRaise'])
const sample=c=>{
 const t=safeShape({...c,oralSupport:c.oralSupport||0})
 vol.solve(t);rig.bind(vol,t);rig.pose(c,null,null,true)
 const p=rig.pos
 const a=idx.map((ids,i)=>[0,1,2].map(k=>ids.reduce((v,j,l)=>v+weights[i][l]*p[3*j+k],0)))
 for(let j=468;j<478;j++){
   const e=rig.scleras[j>=473?1:0],seq=(j-468)%5
   const u=[[0,0],[5.8,0],[0,5.8],[-5.8,0],[0,-5.8]][seq]
   a[j]=[e[0]+u[0],e[1]+u[1],e[2]]
 }
 const base=a.flat()
 stripModel??=transverse(rig,base)
 return base.concat(stripModel.at(p))
}
const pack=a=>a.map(v=>Math.round(1000*v))
const m=sample({}),columns={}
for(let k of keys){
 if(k==='irisSize')continue
 const amount=k==='jaw'?.23:1
 const row=sample({[k]:amount})
 const d=pack(row.map((x,i)=>(x-m[i])/amount))
 let idx=[]
 for(let j=0;j<d.length;j+=3)if(Math.max(...d.slice(j,j+3).map(Math.abs))>13)idx.push(j/3,...d.slice(j,j+3))
 if(idx.length)columns[k]=idx
}
const regression=fs.existsSync('build/regression.json')?JSON.parse(fs.readFileSync('build/regression.json')):undefined
const file=JSON.stringify({regression,P:pack(m),columns,D,views,idx,weights,strips:stripModel.strips})
fs.writeFileSync('build/photo-anchors.json',JSON.stringify(anchors))
fs.writeFileSync('build/photo.bin',gzipSync(file,{level:8}))
console.log('Material anchors',m.length/3,'responses',Object.keys(columns).length,'zipped',fs.statSync('build/photo.bin').size)
