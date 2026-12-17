import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {measures2D as M} from '../src/lib/landmarks.js'
const mode=process.argv[2]||'working',base=mode==='v31'?'build/v31/':''
const {Volume,Rig,decodeData}=await import('../'+base+'src/rig.js')
const {safeShape}=await import('../'+base+'src/limits.js')
const {Motion}=await import('../'+base+'src/motion.js')
const {second,revision}=await import('../'+base+'src/lib/artist.js')
const D=n=>{let t=gunzipSync(fs.readFileSync((base||'build/')+n+'.bin'));return decodeData(t.buffer.slice(t.byteOffset,t.byteOffset+t.byteLength))}
const V=new Volume(D('fields')),S=new Rig(D('face'))
const stat={},R=n=>+n.toFixed(3)
function point(k,p=S.pos){
 let [ids,w]=M.marks[k]
 return [0,1,2].map(i=>w.reduce((a,b,j)=>a+b*p[ids[j]*3+i],0))
}
function measure(c){
 const v=safeShape(c)
 V.solve(v);S.bind(V,v);S.pose(new Motion().evaluate(0,c,null,0,false),null,null,true)
 let pts=[61,291,13,14,0,17,37,84,40,91].map(k=>point(k)),[L,B,T,J,U,F,A,K]=pts
 let entry={span:B[0]-L[0],cornerZ:(L[2]+B[2])/2,gap:T[1]-J[1],upper:T[1]-U[1],lower:J[1]-F[1],upperZ:U[2],lowerZ:F[2],midZ:T[2],level:(L[1]+B[1])/2-.5*(T[1]+J[1])}
 entry.upper*=-1
 return Object.fromEntries(Object.entries(entry).map(([k,v])=>[k,R(v)]))
}
for(let [id,e]of [['neutral',{}],['second',second.values],['revision',{...second.values,...revision}]]){
 if(mode!=='v31')e={...e,oralSupport:e.oralSupport??e.lips??0}
 let out=stat[id]={}
 for(let key of ['mouthWidth','upperLip','lowerLip','lips','lipDepth','cornerDepth','eversion','lowerEversion']){
  if(mode==='v31'&&key!=='mouthWidth'&&key!=='lips')continue
  out[key]=[-1,-.5,0,.5,1].map(t=>measure({...e,[key]:t}))
  if(id==='second'&&['mouthWidth','upperLip','lowerLip','lips'].includes(key))console.log(id,key,'span cornerZ gap upper lower upperZ lowerZ midZ level\n',out[key].map(row=>Object.values(row).join(' ')).join('\n '))
 }
}
fs.writeFileSync('qa/lips-'+mode+'.json',JSON.stringify(stat,null,2))
