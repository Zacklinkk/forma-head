// Independence check: run the detector again on the full WebGL image, after
// material deformation, lighting, skinning, eyelids, hair and glasses.
import {primary,traces,assigned}from'../src/photo/model.js'
import {mixFit}from'../src/photo/solver.js'
import {second,revision} from '../src/lib/artist.js'
import fs from 'node:fs'
const tag=process.env.ALIGN||'reproject'
const keys=['round','slim','express','source','fromUser2','artist'],solved=JSON.parse(fs.readFileSync('qa/inversion.json'))
const frames=[['original',{base:3,panY:-3,zoom:1.13}]]
for(let k of keys){
 const opts=solved[k],base=k==='fromUser2'?3:0
 const v={...opts.vals}
 frames.push([k,{base,panY:-3,zoom:1.13,v}])
 if(base===3){
   let current={...second.values,...revision}
   const proposal=mixFit(current,{solution:v,changed:Object.keys(v)},1,[true,true,true,true,false])
   frames.push(['quiet',{base,panY:-3,zoom:1.13,v:proposal}])
 }
}
if(!process.argv.includes('--check')){
 console.log(JSON.stringify(frames))
}else{
 const stored=k=>JSON.parse(fs.readFileSync('build/detector/'+k+'.json'))
 const train=stored('calibration4'),run=stored(tag),refs=stored('detected')
 const anchor=[...new Set([...traces.flat(),...primary])]
 function score(a,b){
   let cx=0,cy=0,tx=0,ty=0,sz=anchor.length
   for(let i of anchor){
    cx+=a[i][0]/sz;cy+=a[i][1]/sz;tx+=b[i][0]/sz;ty+=b[i][1]/sz
   }
   let u=0,v=0,n=0
   for(let i of anchor){
    let x=a[i][0]-cx,y=a[i][1]-cy,w=b[i][0]-tx,h=b[i][1]-ty
    u+=x*w+y*h;v+=x*h-y*w;n+=x*x+y*y
   }
   const norm=100/Math.hypot(b[468][0]-b[473][0],b[468][1]-b[473][1])
   let group=[[],[],[],[],[]]
   for(let i of anchor){
     let x=a[i][0]-cx,y=a[i][1]-cy,w=b[i][0]-tx,h=b[i][1]-ty
     const d=norm*Math.hypot((x*u-y*v)/n-w,(x*v+y*u)/n-h)
     group[assigned[i]].push(d);group[4].push(d)
   }
   return group.map(g=>+(g.reduce((v,k)=>v+k,0)/g.length).toFixed(3))
 }
 const report={}
 const actual=k=>run['qa/'+tag+'/'+k+'.png'].points
 for(let n of [...keys,'quiet']){
  const match=n==='quiet'?'fromUser2':n
  const target=['source','fromUser2'].includes(match)?refs['source/head/reference.jpg']:match==='artist'?refs['source/artist/user.png']:train['qa/calibration4/'+n+'0.png']
  const base=match==='fromUser2'?actual('original'):train['qa/calibration4/v0.png'].points
  let before=score(base,target.points),after=score(actual(n),target.points)
  report[n]={before,after}
  console.log(n,before,'->',after)
 }
 fs.writeFileSync('qa/'+tag+'/projected.json',JSON.stringify({points:anchor.length,metric:'mean error over landmarks / target projected pupil distance, percent after similarity alignment',order:['eyes+brows','nose','mouth','face','all'],report},null,2))
}
