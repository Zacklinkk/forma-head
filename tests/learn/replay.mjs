// One stateless invocation per predicted parameter set. Never import a target.
import {baseline,getVertices,read,rig}from '../../engine/photo-lab.mjs'
import fs from 'node:fs'
const path='build/v76/'+process.argv[2]+'/'
const jobs=read(path+'input.json'),n=+(process.env.JOBS||1),i=+(process.env.JOB||0)
const map=new Int32Array(Uint8Array.from(fs.readFileSync('build/v75/ast-shape/triangles')).buffer)
if(!i){
 const conn=new Int32Array(Uint8Array.from(fs.readFileSync('build/v75/ast-outputs/conn.i32')).buffer)
 if(!rig.conn.every((v,i)=>v===conn[i]))throw Error('changed topology')
}
function execute(o){
  const f=path+o.key+'.f32'
  if(fs.existsSync(f)&&!process.env.REPLACE)return
  const P=getVertices({...baseline,...o.pose},o.brushes||[])
  if(!P.every(Number.isFinite))throw Error(o.key+' invalid rig')
  if(o.samplesOnly){
    const Q=new Float32Array(map.length)
    for(let j=0;j<map.length;j+=3)for(let k=0;k<3;k++)Q[j+k]=(P[3*map[j]+k]+P[3*map[j+1]+k]+P[3*map[j+2]+k])/3
    fs.writeFileSync(f,Buffer.from(Q.buffer))
  }else fs.writeFileSync(f,Buffer.from(P.buffer,P.byteOffset,P.byteLength))
}
let count=0
for(let j=i;j<jobs.length;j+=n){execute(jobs[j]);count++}
console.log('replayed',i,count)
