// Fixed crop policy used in the 300-W ablation. Ground truth supplies only
// the bounding square to the known-target condition.
import fs from 'node:fs'
const dir='build/v75/'
const read=k=>JSON.parse(fs.readFileSync(dir+k+'.json'))
const list=read('wild-labels')
const save=(k,o)=>{
 const path=dir+k+'-jobs.json'
 if(process.env.CHECK){
   const old=read(k+'-jobs')
   let diffs=0
   for(let i=0;i<o.length;i++)if(JSON.stringify(o[i])!==JSON.stringify(old[i])){
    if(!diffs)console.log('difference',k,o[i],old[i]);diffs++
   }
   console.log(k,'differences',diffs)
   if(old.length!==o.length||diffs)process.exitCode=1
 }else fs.writeFileSync(path,JSON.stringify(o))
}
const ref=['R1.webp','R2.jpeg','R3.jpg'].map(n=>({id:n.slice(0,2),path:'qa/v75/inputs/'+n}))
for(const [k,size]of [['subject',480],['reduced',128]]){
 save(k,Object.entries(list).map(([id,{path,dims,marks}])=>{
  const m=Math.min(1,1800/Math.max(...dims)),x=marks.map(a=>a[0]*m),y=marks.map(a=>a[1]*m)
  const xo=(Math.max(...x)+Math.min(...x))/2,yo=(Math.max(...y)+Math.min(...y))/2
  const w=Math.ceil(Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y))*1.72)
  const box=[Math.round(xo-w*.5),Math.round(yo-w*.58),w,w]
  return {id,path,box,mask:k==='subject',large:size/w}
 }))
}
const all=[...ref,...Object.entries(list).map(([id,v])=>({id,path:v.path}))]
save('auto',all.map((a,i)=>({...a,auto:true,keep:i<3,mask:i<3})))
save('find',all.map((a,i)=>i<3?({...a,find:true}):({...a,mask:true,small:false,find:true})))

