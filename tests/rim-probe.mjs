import fs from 'node:fs'
import {createRequire} from 'node:module'
import {getPhoto,read,model,baseline,recover,shell,solver,projection}from'../engine/photo-lab.mjs'
import {suggestProfile}from'../src/photo/profile.js'
import {alignVolume}from'../src/photo/field.js'
const {PNG}=createRequire(import.meta.url)('../node_modules/playwright-core/lib/utilsBundle.js')
const {variants}=read('qa/v75/oracle/plan.json')
const records=read('build/v75/oracleProfile/results.json')
for(const k of process.argv.slice(2)){
 const id=k+'-profile',entry=records[id]
 const {width:w,height:h,data:rgba}=PNG.sync.read(fs.readFileSync(entry.path))
 const parts={...entry.part,classes:fs.readFileSync('build/v75/oracleProfile/'+id+'.bin')}
 const p={w,h,rgba,id,parts,profile:true,suggested:true,edits:{}}
 p.points=suggestProfile(p).points
 const refs=[getPhoto(k+'-front'),getPhoto(k+'-bareLeft'),getPhoto(k+'-bareRight')]
 const {q,h:head,settings,views}=recover([...refs,p],baseline,{enabled:Array(6).fill(true),asymmetry:true})
 const init=solver.evaluate(model,baseline)
 const field=alignVolume(model,q,Array(6).fill(true),true)
 let finalL=head.views.at(-1).L,raw=projection.lens(q.views.at(-1),q.post.at(-1))
 const rm=q=>+q.toFixed(2)
 console.log(k,JSON.stringify(views.map(x=>[x.yaw,x.mag,x.tags.skin,x.top,x.outlinePx])))
 const priorP=shell.at({...baseline,...variants[k]})
 for(let L of [raw,finalL]){
   const rim=projection.contour(shell,priorP,L)
   let B=head.views.at(-1)
   console.log([L.ox,L.oy,L.cx,L.cy,L.mag,L.roll*57.29].map(rm))
   const a=p.points.map(([x,y],i)=>{
     const j=3*(i+478)
     let [l,t]=L.point(init[j]*(i>6?-1:1),init[j+1],init[j+2])
     return [Math.round(x-l),Math.round(y-t)]
   })
   console.log('XY',JSON.stringify(a))
   const pts=[]
   for(const {k,kind,target}of B.obs)if(kind==='skin'&&k%8===0){
     const [x,y]=target
     pts.push([projection.theta(k),Math.round(((x-L.ox)*L.dx[k]+(y-L.oy)*L.dy[k]-rim.radius[k])/L.mag*10)/10])
   }
   console.log(JSON.stringify(pts))
 }
 console.log(JSON.stringify(projection.headKeys.map(k=>[k,settings[k]])))
}

