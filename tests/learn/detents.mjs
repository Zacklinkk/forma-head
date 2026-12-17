// Replay every integer on the -100..100 slider. Use the editor's fast path
// for a fixed skin. Measure centreline continuity before and after the
// static cloth adjustment. This is independent of frame time and wind.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {drapedTurns} from './drape-turn.mjs'
import {decodeData,Volume,Rig} from '../../src/rig.js'
import {hairStyles,salonOrder} from '../../src/lib/groom-styles.js'
import {alt,second,revision} from '../../src/lib/artist.js'
import {safeShape} from '../../src/limits.js'
import {followScalp} from '../../src/lib/scalp-follow.js'
const read=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const vol=new Volume(read('fields')),skin=new Rig(read('face'))
const path=process.env.REPORT||'qa/v76/detents.json'
const kits={female:alt.values,revised:{...second.values,...revision}}
const results=[]
function maxDist(a,b,first){
 let d=0
 for(let i=first;i<a.length;i+=3){
   const x=a[i]-b[i],y=a[i+1]-b[i+1],z=a[i+2]-b[i+2]
   d=Math.max(d,x*x+y*y+z*z)
 }
 assert(Number.isFinite(d))
 return Math.sqrt(d)
}
for(const [base,subject]of Object.entries(kits)){
 // On the other base also check the slider stops and the three UI choices.
 const values=base==='female'?Array.from({length:201},(_,i)=>i-100):[-100,-64,0,76,100]
 for(const id of salonOrder){
   const [name,o]=hairStyles[id],kind=o.cutStyle
   if(!(kind>=2))continue
   const data=read('style'+kind),H=data.head,P=data.points
   const bind=followScalp(data,skin,[]),c={feminine:subject.feminine||0,...o}
   const face=safeShape({...subject,...c})
   vol.solve(face);skin.bind(vol,face)
   const M=new Uint32Array(6*H.guides),pins=[]
   let start=H.cap
   for(let i=0;i<H.guides;i++){
     const n=data.style[7*i],zone=data.zones[i],band=zone===3?Math.round(data.joins[i]*(n-1)/65535):0
     M.set([start,n,zone,band],6*i)
     pins.push(3*start)
     if(band)pins.push(3*(start+band))
     start+=n
   }
   const a=new Float32Array(P.length),b=new Float32Array(P.length)
   const top=new Float32Array(start),side=new Float32Array(start),rear=new Float32Array(start)
   let previous,projected,initial
   const q=(set,n)=>set.subarray(0,n).sort()[Math.floor((n-1)*.99)]
   const rows=[]
   for(const value of values){
      const d=bind(skin,{...c,bulk:value/100})
      assert(d)
      for(let j=0;j<a.length;j++)a[j]=d[j]+P[j]*.01
      if(!initial)initial=a.slice()
      for(let p of pins)for(let k=p;k<p+3;k++)assert.equal(a[k],initial[k])
      const r=drapedTurns(a,M,kind,vol,b)
      let u=0,v=0,w=0
      for(let i=0;i<M.length;i+=6){
        const n=M[i+3]||M[i+1]
        for(let j=1;j<n;j++){
          const k=3*(M[i]+j),x=Math.abs(a[k]),y=a[k+1],z=a[k+2]
          if(y>=81&&z>=-141&&z<=-14)top[u++]=y
          if(y>8&&y<75&&z>=-129&&z<-6)side[v++]=x
          if(y> -35&&y<78&&x<57&&z< -89)rear[w++]=-z
        }
      }
      const stepMM=previous?maxDist(a,previous,3*H.cap):0
      const drapeMM=projected?maxDist(b,projected,3*H.cap):0
      rows.push({value,top:q(top,u),side:q(side,v),rear:q(rear,w),stepMM,drapeMM,...r})
      if(!previous){previous=a.slice();projected=b.slice()}
      else{previous.set(a);projected.set(b)}
   }
   results.push({base,id,name,pins:pins.length,n:start-H.cap,rows})
   const peak=k=>Math.max(...rows.map(t=>t[k])).toFixed(3)
   console.log(base,id,name,'max adjacent mm',peak('stepMM'),peak('drapeMM'),'peak angle',peak('peak'),'sharp bends',rows.reduce((s,t)=>s+t.over105,0))
   fs.writeFileSync(path,JSON.stringify(results,null,1)+'\n')
 }
}
assert.equal(results.length,18)
