import {read,getPhoto}from '../../engine/photo-lab.mjs'
import {measurements,regress}from '../../src/photo/estimate.js'
import fs from 'node:fs'
const kind=process.argv[2]||'pilot'
const m=read('build/v76/'+kind+'.json'),v=read('build/v76/'+kind+'-verify.json')
const errors=[],timing=[]
for(const [k,p] of Object.entries(v)){
 const im=getPhoto(k)
 if(!im)continue
 const start=performance.now()
 const x=measurements(m,im),Y=regress(m,x)
 timing.push(performance.now()-start)
 errors.push(...Y.map((a,i)=>Math.abs(a-p[i])))
}
const sum=a=>a.reduce((x,y)=>x+y,0)/a.length
console.log(kind,process.env.CAPTURE,timing.length,sum(timing),sum(errors),Math.max(...errors))
if(!errors.length||Math.max(...errors)>.015)throw Error('image path diverged')
