import {hydrate,traces,primary,assigned}from '../src/photo/model.js'
import {calibrate,fit,mixFit}from '../src/photo/solver.js'
import {second,revision}from '../src/lib/artist.js'
import fs from 'node:fs'
import {gunzipSync}from 'node:zlib'
const model=hydrate(JSON.parse(gunzipSync(fs.readFileSync('build/photo.bin'))))
const json=k=>JSON.parse(fs.readFileSync('build/detector/'+k+'.json'))
const source=json('detected')['source/head/reference.jpg']
const original=json('reproject')
const base={...second.values,...revision,oralSupport:.91}
const previous=JSON.parse(fs.readFileSync('qa/inversion.json')).fromUser2.vals
const keys='nasal alar rotation wingY eyeSize upperLid lowerLid mouthWidth chinWidth chin mandible jawDrop smile cornerLevel'.split(' ')
const F=[]
const metrics={}
let v
for(let [name,rig,view,gain] of [['half',base,'original',.58],['full',base,'original',1],['redo',previous,'fromUser2',.88],['redo1',previous,'fromUser2',1.16],['auto',base,'original',.87]]){
 const offsets=calibrate(model,rig,original['qa/reproject/'+view+'.png'],0,gain)
 const q=fit(model,[{...source,offsets}],base,{start:'current',asymmetry:false})
 let full=q.solution
 let no=mixFit(base,q,1,[true,true,true,true,false])
 for(let [tag,c] of [[name,full],[name+'Rest',no]]){
   console.error(tag,keys.map(k=>+(c[k]??0).toFixed(2)).join(' '),q.before[0].averages[4].toFixed(3),q.after[0].averages[4].toFixed(3))
   F.push([tag,{base:3,zoom:1.13,panY:-3,v:c}])
 }
}
if(process.argv.includes('--check')){
 const anchors=[...new Set([...traces.flat(),...primary])]
 function score(a,b){
   let cx=0,cy=0,tx=0,ty=0,sz=anchors.length
   for(let i of anchors){
    cx+=a[i][0]/sz;cy+=a[i][1]/sz;tx+=b[i][0]/sz;ty+=b[i][1]/sz
   }
   let u=0,v=0,n=0
   for(let i of anchors){
    let x=a[i][0]-cx,y=a[i][1]-cy,w=b[i][0]-tx,h=b[i][1]-ty
    u+=x*w+y*h;v+=x*h-y*w;n+=x*x+y*y
   }
   const norm=100/Math.hypot(b[468][0]-b[473][0],b[468][1]-b[473][1])
   let group=[[],[],[],[],[]]
   for(let i of anchors){
     let x=a[i][0]-cx,y=a[i][1]-cy,w=b[i][0]-tx,h=b[i][1]-ty
     const d=norm*Math.hypot((x*u-y*v)/n-w,(x*v+y*u)/n-h)
     group[assigned[i]].push(d);group[4].push(d)
   }
   return group.map(g=>+(g.reduce((v,k)=>v+k,0)/g.length).toFixed(3))
 }
 const files={...original,...json('iterate')}
 for(let p of Object.keys(files)){
  const n=p.split('/').at(-1).split('.')[0]
  if(p.includes('reproject/')&&!['original','fromUser2','quiet'].includes(n))continue
  metrics[n]=score(files[p].points,source.points)
  console.log(n,metrics[n])
 }
 fs.writeFileSync('qa/iterate/errors.json',JSON.stringify(metrics,null,2))
}else console.log(JSON.stringify(F))
