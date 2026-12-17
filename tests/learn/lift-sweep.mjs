// Five settings on each of six heads. Only the volume control changes.
// Compare absolute outer positions and hashes of every bound root/ponytail join.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {hairStyles,salonOrder}from '../../src/lib/groom-styles.js'
import {liftFor}from '../../src/lib/groom-levels.js'
const root=process.env.SWEEP_ROOT||'build/v76/sweep'
const variants=JSON.parse(fs.readFileSync('qa/v76/hold/plan.json')).variants
const styles=salonOrder.filter(i=>hairStyles[i][1].cutStyle>=2)
const a=liftFor('low').bulk,b=liftFor('high').bulk
const scale=[a,a*.5,0,b*.5,b]
const heads=Object.fromEntries(Object.entries(variants).flatMap(([k,v])=>scale.map((bulk,i)=>[k+i,{...v,bulk,base:4}])))
const out=[]
const cases=[]
const axes=['top','side','rear']
const run=id=>{
 const dir=root+'/'+id
 const r=spawnSync(process.execPath,['tests/learn/groom-geometry.mjs',dir],{
  stdio:'inherit',env:{...process.env,IDS:String(id),HEADS:JSON.stringify(heads),MEASURE_BINDING:'1',ORIGINAL:process.env.ORIGINAL||'.',SAVE:''}})
 if(r.error)throw r.error
 assert.equal(r.status,0)
 return JSON.parse(fs.readFileSync(dir+'/summary.json'))
}
for(const id of styles){
  const rows=run(id)
  assert.equal(rows.length,Object.keys(heads).length)
  for(const k of Object.keys(variants)){
    const q=scale.map((_,i)=>rows.find(a=>a.head===k+i))
    const keys=['skinHash','rootHash','joinHash']
    const fixed=keys.map(s=>new Set(q.map(z=>z[s])).size===1)
    const fit=Object.fromEntries(axes.map(key=>[key,q.map(r=>r[key][1])]))
    assert(fixed[0]&&q.every(r=>r.invalid===0&&r.rootMax<.001))
    cases.push({id,k,fixed,fit,join:q[0].joined})
  }
  out.push(...rows)
}
const extreme=a=>[Math.min(...a),Math.max(...a)]
const monotone=x=>x.every((v,i)=>!i||v>=x[i-1])
const results={
 scale,variants,styles,sets:out.length,cases:cases.length,
 unchanged:['skinHash','rootHash','joinHash'].map((_,j)=>cases.filter(z=>z.fixed[j]).length),
 ties:cases.filter(z=>z.join>0).length,
 maxError:Math.max(...out.map(z=>z.rootMax)),
 over105:out.reduce((a,z)=>a+z.over105,0),bands:out.reduce((a,z)=>a+z.edges,0),
 peak:Math.max(...out.map(z=>z.lastAngle)),
 draped:{bands:out.reduce((a,z)=>a+z.draped.bends,0),over105:out.reduce((a,z)=>a+z.draped.over105,0),
   peak:Math.max(...out.map(z=>z.draped.peak))},
 growth:Object.fromEntries(axes.map(k=>{
  const values=cases.map(q=>q.fit[k])
  return [k,{monotone:values.filter(monotone).length,fromNormal:extreme(values.map(v=>v[4]-v[2])),total:extreme(values.map(v=>v[4]-v[0]))}]
 }))
}
console.log(JSON.stringify(results))
fs.writeFileSync(process.env.SWEEP_REPORT||'qa/v76/lift-sweep.json',JSON.stringify({results,cases,rows:out.map(({time,...rest})=>rest)},null,1)+'\n')
