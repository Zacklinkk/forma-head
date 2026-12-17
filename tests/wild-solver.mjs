// Instrument a temporary copy. These modes are never exposed as production controls.
import {read,baseline,getPhoto,model,models,solver}from '../engine/photo-lab.mjs'
import fs from'node:fs'
import path from'node:path'
import {pathToFileURL}from'node:url'
import assert from'node:assert/strict'
const file=path.resolve(process.env.LABBASE||'.','src/photo/solver.js')
let text=fs.readFileSync(file,'utf8').replace(/from\s*'(\.\.?\/[^']+)'/g,(s,f)=>"from '"+new URL(f,pathToFileURL(file)).href+"'")
const inject=(a,b)=>{assert.ok(text.includes(a));text=text.replace(a,b)}
inject('const K={...controls},asym=opts.asymmetry',`const K={...controls},asym=opts.asymmetry
 if(opts.lab==='family'){
   for(let key of Object.keys(K)){
    if(!['spacing','eyeLevel','eyeSize','browHeight','alar','nasal','noseLength','mouthWidth','mouthLevel','upperLip','lowerLip','chin','mandible','lowerFace','width','malar','zygoma','jawDrop','smile','squint','jaw','part','knit','raise'].includes(key))delete K[key]
   }
 }
 if(opts.lab==='extended')Object.assign(K,sideKeys,{lipDepth:.27,upperDepth:.28,lowerDepth:.28,underEye:.34,templeY:.27,orbit:.28,browBone:.24,eversion:.33,lowerEversion:.32,oralSupport:.31,lips:.24,lipSupport:.27})`)
inject('const vars=variables(model,views,start,opts)',`for(const v of views)for(const i of v.ids){
    const w=opts.keep&&!opts.keep.has(i)?0:opts.lab==='dense'&&!opts.visible.has(i)?5:1
    v.importance[i*2]*=w;v.importance[i*2+1]*=w
 }
 const vars=variables(model,views,start,opts)`)
inject('add(k,Math.min(lo,prev),Math.max(hi,prev),g===4?mean:prev,std,mean,{group:g})',`const stretch=opts.lab==='limits'&&!fixed&&g!==4?1.32:1.
 add(k,Math.min(lo*stretch,prev),Math.max(hi*stretch,prev),g===4?mean:prev,std,mean,{group:g})`)
const {fit}=await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'))
const keys=Object.keys(read('build/v75/subject/results.json')).sort()
const items=read('qa/v75/subject-300W.json').items
const shortlist=keys.filter(k=>items[k].state==='aligned'&&Math.abs(items[k].angle)<=15)
const out='build/v75/'+(process.env.SET||'ablate')
fs.mkdirSync(out,{recursive:true})
const requested=process.env.MODES?.split(',')||['family','sparse','contours','default','dense','extended','limits','asym']
const round=n=>+n.toFixed(3)
const job=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const visible=new Set([...models.primary,...models.traces.flat()])
const which={sparse:new Set(models.primary),contours:visible}
const dest=out+'/results-'+job+'.jsonl'
if(!process.env.RESUME)fs.writeFileSync(dest,'')
const done=new Set(fs.readFileSync(dest,'utf8').split('\n').filter(Boolean).map(r=>JSON.parse(r).id))
const limit=process.env.LIMIT?+process.env.LIMIT:shortlist.length
for(let i=job;i<Math.min(shortlist.length,limit);i+=jobs){
 const id=shortlist[i]
 if(done.has(id))continue
 const p=getPhoto(id,false)
 const result={id}
 for(const lab of requested){
   const options={start:'current',asymmetry:['asym','combined','lite','paired136'].includes(lab),lab,visible,
    response:lab==='lite'?.54:lab==='paired136'?1:undefined,keep:lab==='paired136'?visible:which[lab]}
   try{
    const q=fit(model,[p],baseline,options)
    const xy=q.after[0].xy.filter(Boolean).map(([x,y])=>[round(x),round(y)])
    result[lab]={n:q.vars.length,active:q.changed.length,xy,obs:q.views[0].ids.filter(j=>q.views[0].importance[j*2]>0).length}
   }catch(e){result[lab]={error:e.message}}
 }
 fs.appendFileSync(dest,JSON.stringify(result)+'\n')
 const r=result.default
 if(i===job||i%(jobs*10)===job)console.log(job,i,shortlist.length,JSON.stringify(Object.fromEntries(requested.map(k=>[k,result[k]?.n||result[k]?.error]))))
}
