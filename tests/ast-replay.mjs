// Applying the fitted coefficients through the actual nonlinear rig is
// essential. Scores from the linearized transfer matrix would be optimistic.
import fs from 'node:fs'
import {baseline,getVertices,read}from '../engine/photo-lab.mjs'
const home='build/v75/ast-',dir=home+'direct/'
const ids=fs.readdirSync(dir).filter(k=>/^scan-\d{3}\.json$/.test(k)).sort()
const task=+(process.env.JOB||0),jobs=+(process.env.JOBS||1)
const faces=new Int32Array(Uint8Array.from(fs.readFileSync(home+'shape/triangles')).buffer)
for(let i=task;i<ids.length;i+=jobs){
 const id=ids[i].slice(0,-5),out=dir+id+'.samples'
 if(fs.existsSync(out)&&!process.env.REPLACE)continue
 const data=read(dir+ids[i])
 const result=[]
 for(const mode of ['small','front','depth','volume']){
   const P=getVertices({...baseline,...data[mode]})
   const Q=new Float32Array(faces.length)
   for(let j=0;j<faces.length;j+=3)for(let k=0;k<3;k++)
    Q[j+k]=(P[3*faces[j]+k]+P[3*faces[j+1]+k]+P[3*faces[j+2]+k])/3
   if(!Q.every(Number.isFinite))throw Error(id+' invalid shape')
   result.push(Buffer.from(Q.buffer))
 }
 fs.writeFileSync(out,Buffer.concat(result))
 console.log(task,id)
}

