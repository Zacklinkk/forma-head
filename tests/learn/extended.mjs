import fs from 'node:fs'
import {baseline,read,rig,getVertices,model}from '../../engine/photo-lab.mjs'
import {commonBand}from '../../src/tuning.js'
import {fieldBasis}from '../../src/photo/field.js'
const mode=process.env.BASIS||'fold'
const root='build/v76/'+mode+'/'
fs.mkdirSync(root,{recursive:true})
const save=(k,x)=>fs.writeFileSync(root+k,Buffer.from(x.buffer,x.byteOffset,x.byteLength))
const keys=read('build/v75/ast-shape/controls.json').map(t=>t.k).concat(['browPad','underEye','browTurn','malarTurn','cheekTurn','jawTurn','earHollow','ramusWidth','ramusDepth','oralSupport','lips'])
if(mode==='fold')keys.push('jawTaper','jawSlope','malarSweep','orbitTurn')
const rules=keys.map(k=>{
    const [lo,hi]=k.endsWith('Bias')?[-.34,.34]:commonBand(k)
    return {k,val:k==='oralSupport'?.56:k==='lips'?.32:k==='chin'?.19:k==='jawRound'?.13:k==='jawEdge'?.38:0,a:lo,b:hi}
})
const center={...baseline,...Object.fromEntries(rules.map(q=>[q.k,q.val]))}
const def=fieldBasis()
if(process.argv[2]==='setup'){
    const a=getVertices(center)
    save('center.f32',a);save('rest.f32',rig.rest)
    fs.writeFileSync(root+'basis.json',JSON.stringify({rules,def,center},null,1))
    console.log(rules.length,new Set(keys).size,def.nodes.length)
}else{
    const ids=new Int32Array(Uint8Array.from(fs.readFileSync(root+'triangles')).buffer)
    const row=V=>{
        const x=new Float32Array(ids.length)
        for(let j=0;j<x.length;j+=3)for(let k=0;k<3;k++)x[j+k]=(V[3*ids[j]+k]+V[3*ids[j+1]+k]+V[3*ids[j+2]+k])/3
        return x
    }
    const job=+(process.env.JOB||0)
    for(let j=job;j<rules.length;j+=+(process.env.JOBS||1)){
       const {k,val,a,b}=rules[j]
       const low=Math.max(a,val-.22),high=Math.min(b,val+.22)
       const key=k+'.f32'
       if(fs.existsSync(root+key)&&!process.env.REPLACE)continue
       const m=row(getVertices({...center,[k]:low}))
       const p=row(getVertices({...center,[k]:high}))
       const diff=p.map((x,i)=>(x-m[i])/(high-low))
       save(key,diff)
       console.log(k,Math.max(...diff.map(Math.abs)).toFixed(2))
    }
}
