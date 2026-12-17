// Compare intermediate volume states in model space. Motion and lighting
// are applied only after this solve. Test cold / warm history separately.
import fs from 'node:fs'
import {resolve}from 'node:path'
import {createHash}from 'node:crypto'
import {gunzipSync}from 'node:zlib'
import assert from 'node:assert/strict'
import {drapedTurns}from './drape-turn.mjs'
const home=process.env.ORIGINAL||'.'
const load=q=>import(resolve(home,'src',q+'.js'))
const [{hairStyles},{decodeData,Rig,Volume},{followScalp},{alt},{safeShape}]=await Promise.all(['lib/groom-styles','rig','lib/scalp-follow','lib/artist','limits'].map(load))
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const skin=new Rig(open('face')),vol=new Volume(open('fields'))
const out=process.env.PATH_RESULT||'qa/v76/volume-path.json'
const root=process.env.PATH_POINTS||'build/v76/path'
const schedule=Array.from({length:33},(_,j)=>process.env.WIDE==='1'
 ? (j-16)/16 : (j<16?-.64:.76)*Math.abs(j-16)/16)
const digest=x=>createHash('sha256').update(x).digest('hex')
const ids=(process.env.IDS||'17 16 10 15 9 11 7 8 18').split(' ').map(Number)
fs.mkdirSync(root,{recursive:true})
const result=[]
const midStat=(a,b,c,base)=>{
 let max=0,over=0,sum=0
 for(let j=base;j<a.length;j+=3){
    const x=b[j]-(a[j]+c[j])*.5
    const y=b[j+1]-(a[j+1]+c[j+1])*.5
    const z=b[j+2]-(a[j+2]+c[j+2])*.5
    const d=Math.sqrt(x*x+y*y+z*z)
    sum+=d
    if(d>max)max=d
    if(d>.5)over++
 }
 return {max,mean:sum/(a.length-base)*3,over}
}
for(let id of ids){
 const [name,v]=hairStyles[id],kind=v.cutStyle
 const data=open('style'+kind),H=data.head
 const follow=followScalp(data,skin,[])
 const M=new Uint32Array(H.guides*6),pins=[]
 let pos=H.cap
 for(let i=0;i<H.guides;i++){
    const n=data.style[i*7],z=data.zones[i]
    const tie=z===3?Math.round(data.joins[i]*(n-1)/65535):0
    M.set([pos,n,z,tie,0,0],6*i)
    pins.push(3*pos)
    if(tie)pins.push(3*(pos+tie))
    pos+=n
 }
 const run=(bulk,f=follow,add={},strokes=[])=>{
    const ctrl={...v,bulk,feminine:1,...add}
    const c=safeShape({...alt.values,...ctrl})
    vol.solve(c);skin.bind(vol,c)
    const d=f(skin,ctrl,strokes)
    assert(d,'test schedule requires a different input at each step')
    const p=d.slice()
    for(let i=0;i<d.length;i++)p[i]+=.01*data.points[i]
    return p
 }
 const ref=run(0),initial=digest(ref)
 const affected=[]
 // Profile sensitive temple and eyelid samples in the rest chart. Index
 // membership is independent of the state under test.
 for(let i=0;i<H.guides;i++){
   const [a,n]=M.subarray(6*i,6*i+2)
   for(let m=Math.ceil(.09*(n-1));m<n;m++){
     const j=(a+m)*3
     if(Math.abs(ref[j])<78&&ref[j+2]>-62&&ref[j+1]<41&&ref[j+1]>-51)affected.push(j)
   }
 }
 const zone=new Float32Array(schedule.length*affected.length*3)
 const test=[...schedule]
 let a,b,worst=0,error=0,warm,maxPins=0
 const rows=[]
 for(let j=0;j<test.length;j++){
    const key=test[j],p=run(key)
    if(key===0)assert.equal(digest(p),initial)
    if(j===5)warm=digest(p)
    let k=j*affected.length*3
    for(let i of affected){zone[k++]=p[i];zone[k++]=p[i+1];zone[k++]=p[i+2]}
    for(let i of pins)for(let q=i;q<i+3;q++)maxPins=Math.max(maxPins,Math.abs(ref[q]-p[q]))
    const probe=drapedTurns(p,M,kind,vol)
    const t={value:key,peak:probe.peak,over105:probe.over105,bends:probe.bends}
    if(j>0){
       const left=j%2?a:b
       let gap=0
       for(let i=3*H.cap;i<p.length;i+=3){
          const dx=left[i]-p[i],dy=left[i+1]-p[i+1],dz=left[i+2]-p[i+2]
          gap=Math.max(gap,dx*dx+dy*dy+dz*dz)
       }
       worst=Math.max(worst,Math.sqrt(gap))
       t.stepMM=Math.sqrt(gap)
    }
    if(j>0&&j%2===0){
       t.mid=midStat(a,b,p,3*H.cap)
       error=Math.max(error,t.mid.max)
    }
    rows.push(t)
    if(j%2===0)a=p
    else b=p
 }
 assert(zone.every(Number.isFinite)&&maxPins<.0001)
 fs.writeFileSync(root+'/'+id+'.points',zone)
 // Revisit after an unrelated head and comb. The final comb is applied
 // twice, once with updated tracking and once from a new binding.
 const value=test[5]
 assert.equal(digest(run(value)),warm)
 run(-.195,follow,{skullWidth:.4,occiput:.29})
 assert.equal(digest(run(value)),warm)
 const edit=[{anchor:[33,105,-80],radius:43,mirror:false,vec:[2.5,4.5,3.1]}]
 const edited=digest(run(-.18,follow,{},edit))
 assert.equal(edited,digest(run(-.18,followScalp(data,skin,[]),{},edit)))
 assert.notEqual(edited,digest(run(-.18)))
 const record={id,name,pinned:pins.length,affected:affected.length,points:pos-H.cap,maxPins,worst,midpoint:error,transparentCache:true,rows}
 console.log('path',id,name,'pinned',pins.length,'step',worst.toFixed(3),'mid',error.toFixed(5),'turns',rows.reduce((s,r)=>s+r.over105,0) )
 result.push(record)
 fs.writeFileSync(out,JSON.stringify({schedule,result},null,1)+'\n')
}
