// Actual perspective extrema and same-photo landmark widths. The most inferior
// point is aligned independently, so a residual one-pixel pitch cannot masquerade
// as several millimetres of lateral error near the tip of the chin.
import {read,model,getPhoto,solver,models,baseline}from '../../engine/photo-lab.mjs'
import {projectedVolume}from '../../src/lib/registration.js'
import fs from'node:fs'
const dir='build/v76/'+process.argv[2]+'/'
const gather=([tx,ty,r,z,a,b],D)=>{const c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b)
 return (x,y,t)=>{
  t+=48;y+=12
  const X=x*c+t*s,Z=t*c-x*s
  const m=(D-63.7)/Math.max(70,D-Z*u-y*v)
  return [X*m,(-y*u+Z*v)*m]
 }}
const levels=[.16,.36,.52,.62,.71,.8,.865,.91,.945,.97]
let full=[]
const rows=(data,opt={})=>{
 const im=getPhoto(data.images[0]),setup=models.prepare(model,im)
 const Q=projectedVolume(solver.evaluate(model,{...data.v,...opt}),model.P,data.W)
 const cam=data.pose[0],M=gather(cam,setup.distance),f=Math.exp(cam[2])
 const transform=([x,y])=>{
    const a=((x-setup.origin[0])/setup.mag-cam[0])/f,b=((y-setup.origin[1])/setup.mag-cam[1])/f
    return [a*Math.cos(cam[3])+b*Math.sin(cam[3]),-a*Math.sin(cam[3])+b*Math.cos(cam[3])]
 }
 const a=im.points.map(transform),b=Array.from({length:Q.length/3},(_,k)=>M(Q[3*k],Q[3*k+1],Q[3*k+2]))
 const chart=Q=>{
    const u=Q.map(q=>q[0]),v=Q.map(q=>q[1])
    const high=Math.max(...v)
    return (lo,hi)=>{
       const res=[]
       for(let i=0;i<u.length;i++)if(v[i]>lo&&v[i]<=hi)res.push(u[i])
       return [Math.min(...res),Math.max(...res),high]
    }
 }
 const R=model.strips
 const face=R.flatMap((t,j)=>j<3||j>25?[]:b.slice(t.start,t.start+t.n).concat(t.cross?b.slice(t.cross.start,t.cross.start+t.cross.n):[]))
 function measured(p,pts){
    const top=(p[468][1]+p[473][1])*.5
    const height=Math.max(...pts.map(q=>q[1]))-top
    const ratios=levels.map(t=>{
       const y=top+t*height
       // Intersect the convex support envelope in the camera plane.
       let L=Infinity,R=Infinity
       for(let k=0;k<=144;k++){
          const s=-2.+k/24.
          let left=-1e3,right=-1e3
          for(const [x,v]of pts){
            left=Math.max(left,-x+s*(v-y))
            right=Math.max(right,x+s*(v-y))
          }
          L=Math.min(L,left);R=Math.min(R,right)
       }
       return L+R
    })
    return [height,...ratios]
 }
 return [measured(a,models.oval.map(i=>a[i])),measured(b,face)]
}
const files=process.argv[3]?process.argv.slice(3):fs.readdirSync(dir).filter(x=>x.endsWith('_joint.json')).map(x=>x.slice(0,-5))
for(const key of files){
 const data=read(dir+key+'.json')
 const [a,p]=rows(data)
 const err=p.map((x,j)=>x-a[j])
 full.push({key,a,p,err})
 if(files.length<8)console.log(key,...[a,p,err].map(d=>d.map(x=>x.toFixed(1)).join(' ')+' / '))
}
console.log('mean',full[0].err.map((_,j)=>(full.reduce((s,x)=>s+x.err[j],0)/full.length).toFixed(1)).join(' '))
fs.writeFileSync(dir+'/widths.json',JSON.stringify(full))
