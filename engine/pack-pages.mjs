// Rebuild from the production JS entry. A fresh distribution directory
// prevents accidentally embedding a QA asset or historical local file.
import {spawnSync}from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {createHash}from 'node:crypto'
const temp=process.env.OUT_DIR||'site/dist'
const dest=process.env.DELIVER||'deliver'
const run=(file,...argv)=>{
 const p=spawnSync(process.execPath,[file,...argv],{stdio:'inherit',env:{...process.env,OUT_DIR:temp}})
 if(p.error)throw p.error
 if(p.status!==0)throw Error(file+' '+p.status)
}
fs.mkdirSync(dest,{recursive:true})
run('build.mjs','--artist')
const versions=[['发型','--salon'],['单图','--quick'],['发束测量','--probe'],['','']]
for(const [entry,option]of versions){
 const title=entry?'-'+entry:''
 const f=path.join(dest,'Forma-research'+title+'.html')
 const alias=path.join(dest,'Forma'+title+'.html')
 run('engine/offline.mjs',f+'.new',option)
 fs.renameSync(f+'.new',f)
 fs.copyFileSync(f,alias+'.new')
 fs.renameSync(alias+'.new',alias)
 const b=fs.readFileSync(f)
 if(b.length<55e6||b.includes('window.lab=')||b.includes('LIBINFER_SK')||b.includes('/tmp/forma-'))throw Error('Review this build: '+f)
 console.log(createHash('sha256').update(b).digest('hex').slice(0,16),option||'main')
}
