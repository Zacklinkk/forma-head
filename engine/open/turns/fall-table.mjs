// Fit a quadratic forward response for the four bands. The intercept
// is the measured default. Penalise mixed and second-order terms most.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {hairStyles} from '../../../src/lib/groom-styles.js'

const root='qa/turns/fall/'
const digest=createHash('sha256').update(fs.readFileSync('qa/editor.html'))
    .update(fs.readFileSync(new URL('fall.mjs',import.meta.url))).digest('hex')
const round=x=>+x.toFixed(3)
function fit(data){
 const n=9
 const gram=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>j===i?(i<3?.075:.41):0))
 for(const [a,b,c,target] of data){
   const row=[a,b,c,a*a,b*b,c*c,a*b,a*c,b*c,target]
   for(let i=0;i<n;i++)for(let j=0;j<=n;j++)gram[i][j]+=row[i]*row[j]
 }
 // Positive definite for every design, including collinear controls.
 for(let k=0;k<n;k++){
   const u=gram[k],pivot=u[k]
   assert(pivot>1e-7)
   for(let i=k;i<=n;i++)u[i]/=pivot
   for(let j=0;j<n;j++)if(j!==k){
     const v=gram[j],a=v[k]
     for(let i=k;i<=n;i++)v[i]-=a*u[i]
   }
 }
 return gram.map(r=>r[n])
}

const out={}
for(const id of [7,18,8,10,16]){
 const ref=JSON.parse(fs.readFileSync(root+'capture-'+id+'.json'))
 assert(ref.id===id&&ref.digest===digest)
 const {rows}=ref,prior=hairStyles[id][1]
 assert.equal(rows.length,25)
 out[id]=[0,1,2,3].map(j=>{
   const y=rows[0].edge[j]
   assert(Number.isFinite(y))
   const data=[]
   for(const {patch:p,edge} of rows.slice(1,-6)){
     if(Number.isFinite(edge?.[j]))data.push([p.frontEdge||0,p.fringeDrop||0,p.cornerEdge||0,edge[j]-y])
   }
   assert(data.length>=12)
   const slopes=['crownVolume','sideVolume','earReveal'].map((k,i)=>{
     const a=rows[19+2*i],b=rows[20+2*i]
     const lo=a.edge?.[j],hi=b.edge?.[j]
     if(!Number.isFinite(lo)||!Number.isFinite(hi))return 0
     const d=(hi-lo)/(b.patch[k]-a.patch[k])
     assert(Number.isFinite(d)&&Number.isFinite(prior[k]??0))
     return Math.max(-20,Math.min(20,d))
   })
   const v=[y,...fit(data),...slopes].map(round)
   console.log(id,j,data.length,v.slice(0,4).join(' '),v.slice(-3).join(' '))
   return v
 })
}
fs.writeFileSync(root+'response.json',JSON.stringify(out)+'\n')
