// Fit only the rendered input images. No target dimensions, meshes, or variant
// labels enter the solver. Output a mesh for a separate scoring process.
import {getPhoto,baseline,recover,getVertices} from '../engine/photo-lab.mjs'
import fs from 'node:fs'
import {suggestProfile}from '../src/photo/profile.js'
import {alignVolume}from '../src/photo/field.js'
import {labDir,model,read}from '../engine/photo-lab.mjs'
import {createRequire}from'node:module'
const {PNG}=createRequire(import.meta.url)('../node_modules/playwright-core/lib/utilsBundle.js')
function profile(k){
 const id='iso-'+k+'-90',entry=read(labDir+'/results.json')[id]
 const {data:rgba}=PNG.sync.read(fs.readFileSync(entry.path))
 const parts={...entry.part,classes:fs.readFileSync(labDir+'/'+id+'.bin')}
 const im={id,w:entry.w,h:entry.h,parts,rgba,profile:true,suggested:true,edits:{}}
 const q=suggestProfile(im)
 if(!q||q.ambiguous)throw Error('No side estimate '+id)
 return {...im,points:q.points}
}
const out='build/v75/'+(process.env.OUT||'isoFit')
fs.mkdirSync(out,{recursive:true})
const prev=process.env.REUSE&&'build/v75/'+process.env.REUSE
const meta=prev?read(prev+'/predict.json'):{}
function store(id,c,info){
 const p=getVertices(c)
 fs.writeFileSync(out+'/'+id+'.f32',Buffer.from(p.buffer,p.byteOffset,p.byteLength))
 meta[id]={...info,settings:c}
}
store('prior',baseline,{})
for(const k of ['medium','large','small','Short_Wide','Long_narrow']){
 for(const label of ['iso','groom']){
  const pics=[0,-42,42].map(a=>getPhoto([label,k,a].join('-')))
  if(process.env.PROFILE)pics.push(profile(k))
  if(process.env.METERS)for(const p of pics)if(p)p.distance=1000*Number(process.env.METERS)
  if(pics.some(p=>!p))throw Error(k+' missing '+label)
  for(const n of process.env.PROFILE?[1,3,4]:[1,3]){
    if(prev&&n!==4){
      const id=label+'_'+k+'_'+n
      fs.copyFileSync(prev+'/'+id+'.f32',out+'/'+id+'.f32');continue
    }
    const images=pics.slice(0,n)
    const {settings,views,h,q}=recover(images,baseline,{asymmetry:true,enabled:[true,true,true,true,true,true]})
    const state=pics[0].appearance?.scalp?.state
    const id=label+'_'+k+'_'+n
    if(process.env.WITH_FIELD)settings.character=alignVolume(model,q,Array(6).fill(true),true)
    store(id,settings,{views,state,prior:h?.views[0]?.prior})
    console.log(id,state,views.map(x=>x.yaw),settings.skullWidth,settings.skullHeight)
  }
 }
}
fs.writeFileSync(out+'/predict.json',JSON.stringify(meta))

