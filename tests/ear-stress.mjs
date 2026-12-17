import {rig,getVertices,baseline}from '../engine/photo-lab.mjs'
import fs from 'node:fs'
import {seeded} from '../src/rig.js'
const ref=getVertices(),F=rig.conn
const triangles=[],v=(P,i)=>P.subarray(i*3,i*3+3)
const prod=([x,y,z],[a,b,c],[l,m,n])=>[(b-y)*(n-z)-(c-z)*(m-y),(c-z)*(l-x)-(a-x)*(n-z),(a-x)*(m-y)-(b-y)*(l-x)]
const n=(P,k)=>prod(v(P,F[k]),v(P,F[k+1]),v(P,F[k+2]))
for(let k=0;k<F.length;k+=3){
 const [x,y,z]=v(ref,F[k])
 if(Math.abs(x)<57||y< -55||y>22||z> -45||z< -108)continue
 const u=n(ref,k)
 if(Math.hypot(...u)>.0001)triangles.push([k,u,Math.hypot(...u)])
}
let rnd=seeded(10303)
const cases=[]
for(let i=0;i<8;i++)cases.push({earRoot:i&1?1:-1,helixTurn:i&2?1:-1,earJoin:i&4?1:-1})
for(const k of ['earScale','earWidth','ears','earUp','earTop','earLobe','earRim','earBowl','earTilt','earForward','skullWidth']){
 for(const s of [1,-1])cases.push({[k]:s})
}
for(let i=0;i<72;i++){
 const o={};for(const k of ['earRoot','helixTurn','earJoin','earScale','earWidth','ears','earUp','earTop','earLobe','earRim','earBowl','earForward','earTilt','skullWidth','temple','width']){
   o[k]=+(i<48?(rnd()*2-1)*.68:rnd()>.5?.96:-.96).toFixed(3)
 }
 cases.push(o)
}
const extra=['earFold','earTragus','earCrease','templeSpan','earHollow','ramusWidth','ramusDepth']
for(const k of extra)for(const s of [-1,1])cases.push({[k]:s})
for(let i=0;i<84;i++){
 const o={}
 for(const k of [...Object.keys(cases[101]),...extra,'lobeX','earTopX','earRimY']){
   o[k]=+(i<48?(rnd()*2-1)*.76:rnd()>.5?.89:-.89).toFixed(3)
 }
 cases.push(o)
}
const results=[]
for(const [i,c] of cases.entries()){
 const p=getVertices({...baseline,...c})
 let min=Infinity,small=0,opposite=0,minAt,low=1,lowAt,nan=false
 for(const [k,[x,y,z],a]of triangles){
   const [u,w,t]=n(p,k),q=Math.hypot(u,w,t)/a
   if(!isFinite(q)){nan=true;continue}
   const r=(x*u+y*w+z*t)/(a*a*q)
   if(q<min){min=q;minAt=[...v(ref,F[k])]}
   if(r<low){low=r;lowAt=[...v(ref,F[k])]}
   if(q<.12)small++
   if(r<0)opposite++
 }
 results.push({i,c,travel:rig.earTravel,min,small,opposite,nan,minAt,low,lowAt})
}
for(const [a,b]of [[0,8],[8,30],[30,78],[78,102],[102,116],[116,164],[164,200]]){
 let m=results.slice(a,b)
 const result=m.sort((x,y)=>y.opposite-x.opposite||x.min-y.min)[0]
 console.log(a,b,triangles.length,'opposite samples',m.filter(t=>t.opposite).length,'max',result.opposite,'min',Math.min(...m.map(t=>t.min)),'small',m.filter(t=>t.small).length,'worst',result.i)
}
fs.writeFileSync('qa/v75/'+(process.env.REPORT||'ear-stress')+'.json',JSON.stringify({faces:triangles.length,results}))
if(results.some(t=>t.nan))throw Error('unstable mesh')

