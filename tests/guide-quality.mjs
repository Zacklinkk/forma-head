// Compare material root positions with the final styled curves and inspect
// changes in direction in the same space as the GLB file. No GPU required.
import fs from 'node:fs'
import {gunzipSync}from 'node:zlib'
import {decodeData,Volume,Rig}from '../src/rig.js'
import {safeShape}from '../src/limits.js'
import {hairGeometry}from '../src/hair.js'
import {followScalp}from '../src/lib/scalp-follow.js'
import {shapeStrands,strandsToGuides}from '../src/lib/strand-bake.js'
import {alt,second,revision}from '../src/lib/artist.js'
import {hairStyles}from '../src/lib/groom-styles.js'
const root='build/gcheck'
const dir=process.env.CHECK||'audit7'
fs.mkdirSync(root,{recursive:true})
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync((process.env.BIN_DIR||'build')+'/'+k+'.bin'))).buffer)
const s=new Rig(open('face')),vol=new Volume(open('fields'))
fs.writeFileSync(root+'/faces',s.conn)
let record={}
for(let kind=0;kind<=5;kind++){
  const data=open(kind?'style'+kind:'groom')
  const g=hairGeometry(2254,true,data),gs=g.userData.guides
  const update=followScalp(data,s,[g])
  let targets=[]
  hairStyles.forEach(([name,b],j)=>{
   if((b.cutStyle||0)!==kind)return
   if(process.env.PICK&&!process.env.PICK.split(',').includes(String(j)))return
   targets.push([j,name,b,kind>1])
  })
  for(let [id,name,entry,female]of targets){
   let settings={...entry}
   const c=safeShape({...female?alt.values:{...second.values,...revision},...settings})
   vol.solve(c);s.bind(vol,c)
   update(s,{...settings,feminine:female?1:0})
   const lines=strandsToGuides(g,shapeStrands(g,settings))
   const meta=new Uint32Array(gs.length*3)
   for(let j=0;j<gs.length;j++){
    const a=gs[j]
    const zone=data.zones?.[j]||0
    const band=zone===3?Math.round(data.joins[j]/65535*(a.pts.length-1)):0
    meta.set([a.base,a.pts.length,band],3*j)
   }
   for(let [key,t]of Object.entries({skin:s.shape,lines,meta}))fs.writeFileSync(root+'/'+id+'.'+key,t)
   record[id]={name,kind,groups:data.head.clusters||192,count:data.head.guides,points:data.head.samples}
   console.log(id,name,lines.length)
  }
  g.dispose()
}
fs.writeFileSync(root+'/'+dir+'.json',JSON.stringify(record))
