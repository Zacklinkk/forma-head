// End-to-end automatic estimates. Never use manual side landmarks, the
// lab examples' registered fields, or their display-specific material edits.
import fs from 'node:fs'
import {createRequire}from'node:module'
import {getPhoto,labDir,read,baseline,model,solver,getVertices,recover,areas,score,dimensions}from'../engine/photo-lab.mjs'
import {alignVolume}from '../src/photo/field.js'
import {suggestProfile}from '../src/photo/profile.js'
const {PNG}=createRequire(import.meta.url)('../node_modules/playwright-core/lib/utilsBundle.js')
const tag=process.env.GROUP||'autoFit',src='qa/v75/'+tag
fs.mkdirSync(src,{recursive:true})
const meta=read(labDir+'/results.json')
const base=getVertices(),W=areas(base)
const round=t=>+t.toFixed(4)
const output={}
const enabled=Array(6).fill(true)
for(const key of ['R1','R2','R3','R3clear']){
 const primary=key.slice(0,2),front=getPhoto(primary)
 const others=[1,2].map(i=>getPhoto(key+'-img'+i,true,true)).filter(Boolean)
 const id=key+'-img3',info=meta[id],{w,h}=info,parts={...info.part,classes:fs.readFileSync(labDir+'/'+id+'.bin')}
 const rgba=PNG.sync.read(fs.readFileSync(labDir+'/'+id+'.png')).data
 const side={profile:true,id,w,h,parts,rgba,synthetic:true,suggested:true,edits:{}}
 const result=suggestProfile(side)
 if(!result||result.ambiguous)throw Error('No side candidate '+id)
 side.points=result.points
 const files=output[key]={}
 const P={}
 for(const [mode,images]of Object.entries({single:[front],oblique:[front,...others],grid:[front,...others,side]})){
  const t=performance.now()
  const {q,h:head,settings,views}=recover(images,baseline,{enabled,asymmetry:true})
  const warp=alignVolume(model,q,enabled,true)
  const projected=solver.inspect(model,q,settings,1,warp)
  const end=performance.now()
  const p=getVertices({...settings,character:warp})
  const data=files[mode]={w:front.w,h:front.h,camera:q.post[0],views:[],settings,warp,dimensions:dimensions(p),ms:round(end-t),state:front.appearance?.scalp?.state}
  if(process.env.CHECK&&mode!=='oblique'){
   const file=read('build/v75/variantsK/'+primary+'-'+(mode==='grid'?'fused':'single')+'.json')
   if(key!=='R3clear'){
     const expected=file.settings
     if(JSON.stringify(expected.character)!==JSON.stringify(warp))throw Error(key+'-'+mode+' does not match the saved warp')
     const diff=q.vars.filter(k=>(settings[k]||0)!==(expected.values[k]||0))
     if(diff.length)throw Error(key+'-'+mode+' changed '+diff)
     console.log('same as saved model',key,mode,q.vars.length)
   }
  }
  P[mode]=p
  for(const [j,v]of views.entries()){
    const mag=projected[j].mag,marks=projected[j].count
    data.views.push({id:v.id,generated:!!j,yaw:v.yaw,n:marks,px:[q.before[j],q.after[j],projected[j]].map(z=>round(z.averages[4]*z.mag*Math.exp(z.cam[2])))})
  }
  data.versusSingle=score(p,P.single,base,W)
  console.log(key,mode,JSON.stringify(data.dimensions),data.views[0].px,data.versusSingle.upper.mean)
 }
 const planes=[0,1,2,3,4,5,6,7,8,9]
 output[key].profile=planes.map(i=>result.points[i])
}
fs.writeFileSync(src+'/results.json',JSON.stringify(output,null,1))

