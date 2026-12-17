// End-to-end geometric replay. No labels or depth can be loaded in this process.
// Uses the editor's actual nonlinear mesh. Mask, head & ears are run for intact
// head photos; cropped AST surfaces have no scalp/ears to match.
import fs from 'node:fs'
import {strategyFor,finishField}from '../../src/photo/strategy.js'
import path from 'node:path'
import {model,rig,baseline,solver,getVertices,shell,head,getPhoto,read,labDir} from '../../engine/photo-lab.mjs'
const load=k=>import(path.resolve(process.env.LABBASE||'.','src/photo/'+k+'.js'))
const field=await load('field')
const root='build/v76/'
const dir=root+process.argv[2]+'/'
const jobs=read(root+process.argv[3]+'.json')
const proposals=process.env.PREDICT?read(root+process.env.PREDICT+'/input.json'):null
const src=process.env.CAPTURE
const split=Number(process.env.JOB||0),N=Number(process.env.JOBS||1)
const reuse=process.env.REPLACE!=='1'
const enabled=[true,true,true,true,true,src!=='ast-pixels'&&!src.endsWith('/aug')]
const save=process.env.SAVE
fs.mkdirSync(dir,{recursive:true})
for(let i=split;i<jobs.length;i+=N){
 const {key,name,extra=[],options={},delta,pre,manual,variant,mode}=jobs[i]
 const base=dir+key
 if(reuse&&fs.existsSync(base+'.json'))continue
 const images=[getPhoto(name),...extra.map(k=>getPhoto(k))].filter(Boolean)
 if(images.length!==1+extra.length||images[0].id!==name){
  fs.writeFileSync(base+'.json',JSON.stringify({failed:true}));continue
 }
 if(manual)images[0].turnEdits=manual
 const pose={...baseline,...pre}
 const t=performance.now()
 let proposal=null
 if(proposals){
   const hit=proposals.find(q=>q.key===name+'_'+(variant||'diffuse'))
   if(hit)proposal={values:hit.pose,warp:hit.pose.character,overflow:hit.overflow||0}
 }
 const shared=mode===undefined?{}:strategyFor(mode,images.length,true)
 const q=solver.fit(model,images,pose,{start:'current',asymmetry:true,regions:enabled,proposal,...shared,...options})
 const f=performance.now()
 const h=enabled[5]?head.solveHead(model,shell,q,images,pose,{enabled:true,asymmetry:true,rest:shell.at(pose),prior:true,hairPrior:true}):null
 const end=mode===undefined?[options.precise!==false,delta]:finishField(q)
 const W=field.mergedVolume?field.mergedVolume(model,q,enabled,true,...end):field.alignVolume(model,q,enabled,true)
 const v=solver.mixFit(pose,q,1,enabled)
 const result=solver.inspect(model,q,v,1,W)
 const P=getVertices({...v,character:W})
 if(!P.every(Number.isFinite))throw Error(key+' failed')
 fs.writeFileSync(base+'.f32',Buffer.from(P.buffer,P.byteOffset,P.byteLength))
 const report={v,W,mode,lower:q.lower,images:images.map(p=>p.id),changed:q.changed,learned:q.learned?{overflow:q.learned.overflow,amplitude:q.learned.attenuation}:null,
    delta:result.map(t=>t.averages),pose:q.post,ear:rig.earTravel,turn:result[0].turn,
    outline:h?{before:h.before,after:h.after,tags:h.views.map(t=>t.tags)}:null,
    ms:[f-t,performance.now()-t]}
 fs.writeFileSync(base+'.json',JSON.stringify(report))
 if(save){
   const o=read('build/v75/variantsK/'+name+'-single.json')
   Object.assign(o.settings.values,v)
   o.settings.character=W
   fs.writeFileSync(base+'.forma',JSON.stringify(o))
 }
 console.log(key,Math.round(report.ms[1]),result[0].averages[4].toFixed(3),v.mandible,v.lowerFace,v.skullWidth,rig.earTravel)
}
