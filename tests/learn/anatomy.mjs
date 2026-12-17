// Reuse old saved parameters including volume edits and side biases.
import fs from 'node:fs'
import {getVertices,baseline,read,rig,model}from '../../engine/photo-lab.mjs'
const dir='build/v76/'+(process.argv[2]||'anatomy')+'/'
fs.mkdirSync(dir,{recursive:true})
const save=(k,p)=>fs.writeFileSync(dir+k+'.f32',Buffer.from(p.buffer,p.byteOffset,p.byteLength))
const A=read('build/v75/variantsK/R3-single.json').settings
const ear=['earScale','ears','earUp','earTop','earForward','earTilt','earWidth','earLobe','earRim','earBowl','earRoot','helixTurn','earJoin','lobeX','earTopX','earRimY']
const v={...A.values,character:A.character}
let cols={}
for(const k of ear){
 const J=rig.data[k+'I'],D=rig.data[k+'D']
 if(!J)continue
 const x=new Float32Array(rig.rest.length)
 for(let i=0;i<J.length;i++)for(let a=0;a<3;a++)x[3*J[i]+a]=D[3*i+a]*rig.head.morphs[k]
 save('delta-'+k,x)
 cols[k]={size:J.length,factor:rig.head.morphs[k],gain:v[k]}
}
fs.writeFileSync(dir+'cols.json',JSON.stringify(cols))
const quiet={...v}
for(const k of ear){quiet[k]=quiet[k+'Bias']=0}
save('rest',rig.rest);save('raw',Float32Array.from(rig.data.P,x=>x*.01))
save('photo',Float32Array.from(model.P))
for(const [k,c] of Object.entries({default:baseline,R3:v,quiet,naked:{},earOnly:Object.fromEntries(ear.map(k=>[k,v[k]])),R3shape:{...v,character:null}})){
 save(k,getVertices(c))
 console.log(k,rig.earTravel||'-')
}

