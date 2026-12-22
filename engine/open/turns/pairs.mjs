// Report the contrasts separately. A correct ordering of two heads does
// not imply that the fitted width or height difference is large enough.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Rig,Volume,decodeData} from '../../../src/rig.js'
import {safeShape} from '../../../src/limits.js'
import {controls} from '../../../src/lib/brow-curve.js'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const [label='pairs',app='deliver/Forma.html']=process.argv.slice(2).filter(s=>!s.startsWith('--'))
assert(/^[\w-]+$/.test(label))
const dir='qa/turns/'+label+'/'
const noPrior=process.argv.includes('--no-volume')
const read=p=>JSON.parse(fs.readFileSync(dir+p+'.json','utf8'))
const digest=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const qa=digest('qa/editor.html'),version=digest(app)
const asset=n=>{
 const a=gunzipSync(fs.readFileSync('qa/train/input/'+n+'.bin'))
 return decodeData(a.buffer.slice(a.byteOffset,a.byteOffset+a.length))
}
const rig=new Rig(asset('face')),vol=new Volume(asset('fields'))
const ids=[7,15,18,8,10,16,9,11,17]
const mean=a=>a.reduce((t,x)=>t+x,0)/a.length
const rms=a=>Math.sqrt(mean(a.map(x=>x*x)))
const absMean=a=>mean(a.map(Math.abs))
const round=x=>+x.toFixed(3)
function measure({values,character}){
 const c=safeShape({...values,character})
 vol.solve(c)
 rig.bind(vol,c,[])
 let left=0,right=0,top=0
 const P=rig.shape,R=rig.rest
 const chin=[],eye=[],brow=[],cap=[],vault=[]
 for(let j=0;j<R.length;j+=3){
   const x=Math.abs(R[j]),y=R[j+1],z=R[j+2]
   if(y>32){
     cap.push([P[j],P[j+1]])
     vault.push(P[j],P[j+1],P[j+2])
     left=Math.min(left,P[j])
     right=Math.max(right,P[j])
     top=Math.max(top,P[j+1])
   }
   const add=arr=>arr.push(P[j],P[j+1],P[j+2])
   if(y< -73&&y>=-109&&x<31&&z>-12)add(chin)
   if(Math.abs(y)<10&&Math.abs(x-32)<16&&z>1)add(eye)
 }
 for(const side of [-1,1]){
   const [,,up,down]=controls(values,side)
   for(let i=0;i<6;i++)brow.push(up[i]+down[i])
 }
 assert(chin.length&&eye.length&&top>70&&right-left>95)
 // The convex upper envelope is only for the plot. Numbers above use
 // all eligible points, without smoothing, rasterization or scaling.
 cap.sort((a,b)=>a[0]-b[0]||b[1]-a[1])
 const h=[]
 for(const p of cap){
   while(h.length>1){
     const [a,b]=h.slice(-2)
     if((b[0]-a[0])*(p[1]-a[1])<(b[1]-a[1])*(p[0]-a[0]))break
     h.pop()
   }
   h.push(p)
 }
 return {width:right-left,top,brow,chin,eye,vault,crownVolume:values.crownVolume,sideVolume:values.sideVolume,rim:h.map(p=>p.map(round))}
}
const dist=(a,b,field)=>rms(a[field].map((x,i)=>x-b[field][i]))*(field==='brow'?1:Math.sqrt(3))
const stress=process.argv.includes('--stress')
const check=process.argv.includes('--holdout')
assert(!check||!stress)
const groups=check?['mn','op']:stress?['gh','ij','kl']:['ab','cd','ef']
const results=[]
for(const id of ids){
 for(const key of groups.join('')){
   const k=id+'-'+key
   const x=read(k),y=read(k+(noPrior?'-off':'-fit'))
   assert.equal(y.noPrior,noPrior)
   assert.equal(x.id,id)
   assert.equal(x.variant,key)
   assert.equal(x.check,check)
   assert.equal(x.version,qa)
   assert.equal(y.version,version)
   assert.equal(x.image,y.image)
   assert.equal(digest(dir+k+'.jpg'),x.image)
   assert.equal(y.expected,hairStyles[id][0])
   const target=measure(x),fit=measure(y)
   results.push({id,key,style:y.style,evidence:y.evidence,matched:y.style.endsWith(y.expected),
    first3:y.candidates.slice(0,3).includes(y.expected),same:y.values.feminine===x.values.feminine,
    target,fit})
 }
}
const subsets={}
for(const pair of groups){
 const a=results.filter(r=>r.key===pair[0])
 const b=results.filter(r=>r.key===pair[1])
 const all=[...a,...b]
 const sum=test=>all.filter(test).length
 const stats={first:sum(r=>r.matched),first3:sum(r=>r.first3),base:sum(r=>r.same),n:all.length}
 stats.appearanceRef=sum(r=>r.evidence.used)
 stats.hairline=sum(r=>r.evidence.inner>0)
 stats.mismatched=all.filter(r=>!r.matched).map(r=>[r.id,r.key,r.style])
 for(const k of ['width','top']){
   const d=state=>b.map((r,i)=>r[state][k]-a[i][state][k])
   const target=d('target'),fit=d('fit')
   assert(target.every(v=>Math.abs(v-target[0])<1e-4))
   const delta=all.map(r=>r.fit[k]-r.target[k])
   stats[k]={target:round(mean(target)),fit:round(mean(fit)),absoluteError:round(absMean(delta)),
      absolutePairError:round(absMean(target.map((x,i)=>x-fit[i]))),
      ordered:Math.abs(target[0])<.0001?null:fit.filter((x,i)=>target[i]*x>0).length}
 }
 for(const k of ['crownVolume','sideVolume']){
   // Keep slider units separate from distances measured on the mesh.
   assert(all.every(r=>Number.isFinite(r.target[k])&&Number.isFinite(r.fit[k])))
   const delta=state=>b.map((r,i)=>r[state][k]-a[i][state][k])
   const truth=delta('target'),guess=delta('fit')
   stats[k]={target:round(mean(truth)),fit:round(mean(guess)),
     absoluteError:round(absMean(all.map(r=>r.fit[k]-r.target[k]))),
     absolutePairError:round(absMean(truth.map((v,i)=>v-guess[i]))),
     ordered:truth.every(x=>Math.abs(x)<1e-5)?null:guess.filter((x,i)=>truth[i]*x>0).length}
 }
 for(const k of ['chin','brow','eye','vault']){
    stats[k]={rms:round(mean(all.map(r=>dist(r.fit,r.target,k))))}
    if(['ef','gh','kl','op'].includes(pair))stats[k][pair==='ef'?'lighting':'drift']=round(mean(b.map((r,i)=>dist(a[i].fit,r.fit,k))))
 }
 subsets[pair]=stats
 console.log(pair,JSON.stringify(stats))
}
const summary={first:results.filter(r=>r.matched).length,first3:results.filter(r=>r.first3).length,
 base:results.filter(r=>r.same).length,n:results.length}
console.log('Total',summary)
const outline=({width,top,rim})=>({width:round(width),top:round(top),rim})
const contours=results.map(r=>({
 id:r.id,key:r.key,target:outline(r.target),fit:outline(r.fit),
 style:r.style,base:r.same,evidence:r.evidence,hash:digest(dir+r.id+'-'+r.key+'.jpg')
}))
fs.writeFileSync(dir+(noPrior?'contours-off.json':'contours.json'),JSON.stringify({qa,version,contours})+'\n')
fs.writeFileSync(dir+(noPrior?'report-off.json':'report.json'),JSON.stringify({summary,subsets},null,2)+'\n')
