// Inspect the centre and perimeter of each temple on the bound skin.
// Safe to run with no external photographs, using the included presets.
import {rig,vol,getVertices,baseline,read,artist,limits}from '../../engine/photo-lab.mjs'
import {makeGlasses}from '../../src/features.js'
import {uniforms}from '../../src/shaders.js'
import * as T from 'three'
import fs from 'node:fs'
const out=process.argv[2]||'build/v76/eyewear'
fs.mkdirSync(out,{recursive:true})
const set={base:baseline,slim:{...baseline,skullWidth:-.34,earRoot:.14,earUp:.21},wide:{...baseline,earUp:-.27,skullWidth:.51,earWidth:.25},woman:artist.alt.values,
  offset:{...baseline,frameSize:.58,earUp:.45,earUpBias:-.43,frameDepth:.24,frameRise:-.57}}
if(process.env.CASES)for(let k of process.env.CASES.split(' ')){
 const row=read('build/v76/final-user/'+k+'.forma').settings
 set[k]={...row.values,character:row.character}
}
const glasses=makeGlasses(new T.Group(),uniforms()),g=glasses.frame
function emit(f,p){
 fs.writeFileSync(out+'/'+f,Buffer.from(p.buffer,p.byteOffset,p.byteLength))
}
emit('faces',rig.conn)
for(const [k,p]of Object.entries(set)){
 const P=getVertices(p)
 glasses.bind(vol,limits.safeShape(p),rig)
 g.updateMatrixWorld(true)
 emit(k+'.skin',P)
 for(const name of ['Temple','Hinge','Bridge pads','Titanium rim']){
    const f=g.children.find(q=>q.name===name)
    const x=f.geometry.getAttribute('position').clone().applyMatrix4(f.matrixWorld)
    emit(k+'.'+name.replace(' ','_'),x.array)
 }
}
