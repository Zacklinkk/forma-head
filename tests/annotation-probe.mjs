// Diagnostic intervention. The original annotated eye, nose and lip positions
// enter *only* the named assisted conditions. No training or tuning model here.
import fs from 'node:fs'
import {read,getPhoto,baseline,solver,model,labDir}from '../engine/photo-lab.mjs'
const root='build/v75/'
const labels=read(root+'wild-labels.json'),subject=read(labDir+'/results.json')
const items=read('qa/v75/subject-300W.json').items
const shortlist=Object.keys(subject).sort().filter(k=>items[k].state==='aligned'&&Math.abs(items[k].angle)<=15)
const boxes=Object.fromEntries(read(root+'subject-jobs.json').map(r=>[r.id,r.box]))
const anchors=new Map([[33,36],[133,39],[362,42],[263,45],[61,48],[291,54],[0,51],[17,57],[13,62],[14,66],[4,30],[98,31],[2,33],[327,35]])
const conditions=['production','correct14','pins14','pins6','symmetric14','labelOnly']
const job=+(process.env.JOB||0),jobs=+(process.env.JOBS||1),maxCount=Math.min(shortlist.length,+(process.env.LIMIT||100000))
const out=root+(process.env.SET||'annotated')
fs.mkdirSync(out,{recursive:true})
const dest=out+'/results-'+job+'.jsonl'
if(!process.env.RESUME||!fs.existsSync(dest))fs.writeFileSync(dest,'')
const done=new Set(fs.readFileSync(dest,'utf8').split('\n').filter(Boolean).map(r=>JSON.parse(r).id))
for(let i=job;i<maxCount;i+=jobs){
 const id=shortlist[i]
 if(done.has(id))continue
 const metadata=subject[id],l=labels[id],box=boxes[id]
 const observe=k=>l.marks[k].map((x,j)=>((x+.5)*(j?metadata.ih:metadata.iw)/l.dims[j]-box[j])*(j?metadata.h:metadata.w)/box[2+j]-.5)
 const p=getPhoto(id,false),out={id}
 for(const mode of conditions){
  const img={...p,points:p.points.slice(),edits:{}}
  if(mode!=='production'){
    let keys=[...anchors]
    if(mode==='pins6')keys=keys.slice(0,6)
    for(const [a,b]of keys){
      const point=observe(b)
      img.points[a]=[...point,p.points[a][2]]
      if(mode!=='correct14')img.edits[a]=true
    }
  }
  try{
    if(mode==='labelOnly'){
      // Diagnostic ceiling for this rig at its current regularisation.
      // Mask unrelated detector points by emulating a manual exclusion.
      // The test harness below removes their residuals before solving.
      if(!globalThis.isolatedFit){
       const path=await import('node:path'),url=await import('node:url')
       const file=path.resolve('src/photo/solver.js')
       let src=fs.readFileSync(file,'utf8').replace(/from\s*'(\.\.?\/[^']+)'/g,(_,f)=>"from '"+new URL(f,url.pathToFileURL(file)).href+"'")
       if(!src.includes('const vars=variables(model,views,start,opts)'))throw Error('Harness needs update')
       src=src.replace('const vars=variables(model,views,start,opts)',`for(let v of views)for(let a of v.ids)if(!v.image.edits[a])v.importance[2*a]=v.importance[2*a+1]=0;
       const vars=variables(model,views,start,opts)`)
       globalThis.isolatedFit=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).fit
      }
    }
    const fn=mode==='labelOnly'?globalThis.isolatedFit:solver.fit
    const v=fn(model,[img],baseline,{start:'current',asymmetry:mode!=='symmetric14'})
    const xy=v.after[0].xy.filter(Boolean).map(a=>a.map(x=>+x.toFixed(3)))
    out[mode]={xy,n:v.vars.length,active:v.changed.length,obs:v.views[0].ids.filter(j=>v.views[0].importance[2*j]>0).length}
  }catch(e){console.error(mode,e.message);throw e}
 }
 fs.appendFileSync(dest,JSON.stringify(out)+'\n')
 if(i%(jobs*6)<jobs)console.log(job,i,shortlist.length)
}
