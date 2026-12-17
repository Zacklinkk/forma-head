// Consecutive heads can have identical sliders and different 3D registrations.
// Reuse the same guide object. Compare each cached result with a fresh binding.
import assert from 'node:assert/strict'
import {gunzipSync}from 'node:zlib'
import fs from 'node:fs'
import {resolve}from 'node:path'
const home=process.env.ORIGINAL||'.'
const load=q=>import(resolve(home,'src',q+'.js'))
const [{hairStyles},{decodeData,Rig,Volume},{followScalp},{alt},{safeShape}]=await Promise.all(['lib/groom-styles','rig','lib/scalp-follow','lib/artist','limits'].map(load))
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const s=new Rig(open('face')),vol=new Volume(open('fields'))
const report=[]
for(const id of (process.env.IDS||'12 8 15 17').split(' ').map(Number)){
 const [name,v]=hairStyles[id],kind=v.cutStyle||0
 const data=open(kind?'style'+kind:'groom')
 const follow=followScalp(data,s,[])
 const reg={nodes:[[65,41,-67]],coeff:[[6.5,3,1]],radius:[43]}
 const brush={center:[62,45,-55],radius:37,vec:[6,1,0]}
 const cfg={...(kind>=2?alt.values:{}),...v,bulk:-.28}
 const cases=[]
 let current
 function step(tag,character,edits=[],bulk=cfg.bulk){
   const c=safeShape({...cfg,character,bulk})
   vol.solve(c);s.bind(vol,c,edits)
   const next=follow(s,c)
   const fresh=followScalp(data,s,[])(s,c)
   const delta=next||current
   let movement=0,error=0
   for(let j=3*data.head.cap;j<fresh.length;j+=3){
      const x=fresh[j],y=fresh[j+1],z=fresh[j+2]
      if(current)movement=Math.max(movement,(current[j]-x)**2+(current[j+1]-y)**2+(current[j+2]-z)**2)
      error=Math.max(error,(delta[j]-x)**2+(delta[j+1]-y)**2+(delta[j+2]-z)**2)
   }
   const rec={tag,movementMM:Math.sqrt(movement),errorMM:Math.sqrt(error),updated:!!next}
   console.log(id,tag,rec.movementMM.toFixed(4),rec.errorMM.toFixed(4),!!next)
   cases.push(rec)
   assert(rec.errorMM<.00001,'Stale geometry '+tag+' '+rec.errorMM)
   if(current)assert(rec.movementMM>.01)
   current=delta.slice()
 }
 step('rest',null)
 step('registered',reg)
 reg.coeff[0][0]=-3
 step('replaced',reg)
 step('brushed',reg,[brush])
 brush.vec[0]=2
 step('moved',reg,[brush])
 if(kind>=2)step('full',reg,[brush],.43)
 step('restored',null)
 report.push({id,name,cases})
}
if(process.env.REPORT)fs.writeFileSync(process.env.REPORT,JSON.stringify(report,null,1)+'\n')
