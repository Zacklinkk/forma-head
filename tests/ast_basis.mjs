// Build a local Jacobian on the actual editor mesh, without patient data.
// Keep the skinning and all parameter limits when replaying the inverse fit.
import fs from 'node:fs'
import {baseline,model,models,solver,rig,getVertices,read}from '../engine/photo-lab.mjs'
import {commonBand}from '../src/tuning.js'
const dir='build/v75/ast-outputs/',out='build/v75/ast-shape/'
fs.mkdirSync(out,{recursive:true})
const probe=read(dir+'probe.json')
const selected=new Int32Array(Uint8Array.from(fs.readFileSync(out+'triangles')).buffer)
const points=P=>{
 const Q=new Float32Array(selected.length)
 for(let i=0;i<selected.length;i+=3)for(let l=0;l<3;l++)
   Q[i+l]=(P[3*selected[i]+l]+P[3*selected[i+1]+l]+P[3*selected[i+2]+l])/3
 return Q
}
const save=(k,p)=>fs.writeFileSync(out+k,Buffer.from(p.buffer,p.byteOffset,p.byteLength))
const specials=['bridge','tip','eyeDepth','wingZ','chinOut','lipDepth','lipSupport','upperDepth','lowerDepth','cornerDepth','maxilla','gonialShape','mentalPad','browBone','malarPad','buccalPad','jawEdge']
const fields=[...new Set([...probe.vars,...specials])].filter(k=>models.getRegion(k)!==4)
const family=['spacing','eyeLevel','eyeSize','browHeight','alar','nasal','noseLength','mouthWidth','mouthLevel','upperLip','lowerLip','chin','mandible','lowerFace','width','malar','zygoma','jawDrop']
const rules=[]
for(const k of fields){
 const val=baseline[k]||0
 let [a,b]=k.endsWith('Bias')?[-.39,.39]:commonBand(k)
 a=Math.min(val,a);b=Math.max(val,b)
 // Derivative averaged over an interior interval.
 const hi=Math.min(val+.24,b),lo=Math.max(val-.24,a)
 const l=points(getVertices({...baseline,[k]:lo})),r=points(getVertices({...baseline,[k]:hi}))
 const deriv=r.map((q,i)=>(q-l[i])/(hi-lo))
 save('basis-'+k,deriv)
 rules.push({k,val,a,b,front:probe.vars.includes(k),small:family.includes(k)})
 if(rules.length%10===0)console.log(k,rules.length,fields.length)
}
fs.writeFileSync(out+'controls.json',JSON.stringify(rules))
save('start',points(getVertices()));save('rest',points(rig.rest))

