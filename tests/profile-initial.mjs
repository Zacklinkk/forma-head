// Inspect geometry from the actual R2 browser states. No source texture,
// simulated pose or remapping of the central section. The section is
// evaluated at x = 0 in model coordinates by intersecting the triangles.
import fs from'node:fs'
import {rig,getVertices,read,areas,score}from'../engine/photo-lab.mjs'
import assert from'node:assert/strict'
const file=process.env.PROBE||'qa/v75/depthProbe/'
const pin=read('build/photo-anchors.json')
const a=areas(rig.rest),f=rig.conn
const round=x=>+x.toFixed(4)
function anchor(P,id){
 return [0,1,2].map(k=>pin.idx[id].reduce((s,j,n)=>s+pin.weights[id][n]*P[3*j+k],0))
}
function section(p){
 const result=new Float64Array(589).fill(-Infinity)
 for(let i=0;i<f.length;i+=3){
    const u=p[3*f[i]],v=p[3*f[i+1]],w=p[3*f[i+2]]
    if(Math.min(u,v,w)>0||Math.max(u,v,w)<0)continue
    const pts=[]
    for(let l=0;l<3;l++){
       const x=f[i+l]*3,y=f[i+(l+1)%3]*3,A=p[x],B=p[y]
       if((A<0)===(B<0))continue
       const t=A/(A-B)
       pts.push([p[x+1]*(1-t)+p[y+1]*t,p[x+2]*(1-t)+p[y+2]*t])
    }
    if(pts.length!==2)continue
    const [[y,z],[Y,Z]]=pts
    const lo=Math.max(0,Math.ceil((14-Math.max(y,Y))*4)),hi=Math.min(result.length-1,Math.floor((14-Math.min(y,Y))*4))
    if(Math.abs(Y-y)<1.e-7)continue
    for(let j=lo;j<=hi;j++){
       const t=(14-j*.25-y)/(Y-y)
       result[j]=Math.max(result[j],z*(1-t)+t*Z)
    }
 }
 return Array.from(result,v=>v> -7?round(v):null)
}
const ids={nose:1,upper:0,seam:13,lower:17,chin:152,chinFront:483}
const table={},input={}
for(let k of ['initial','upper','half','generic','chin','back']){
 const data=read(file+k+'.json'),save=data.values
 const P=getVertices({...save,character:data.character})
 if(k==='initial'){
    const saved=read('build/v75/variantsK/R2-single.json').settings
    const S=getVertices({...saved.values,character:saved.character})
    const d=score(P,S,rig.rest,a)
    assert.ok(d.face.max<.001,JSON.stringify(d.face))
 }
 input[k]=P
 const series=section(P)
 assert.ok(series.filter(x=>x!==null).length>450)
 const stats=score(P,input.initial,rig.rest,a)
 const marks=Object.fromEntries(Object.entries(ids).map(([s,id])=>{
   const u=anchor(P,id),v=anchor(input.initial,id)
   return [s,{pt:u.map(round),dz:round(u[2]-v[2]),d:round(Math.hypot(...u.map((y,j)=>y-v[j])))}]
 }))
 table[k]={series,marks,error:data.error,face:stats.face}
 console.log(k,data.error,Object.fromEntries(Object.entries(marks).map(([a,b])=>[a,b.dz])),stats.face.mean)
}
assert.deepEqual(input.initial,input.back)
delete table.back
fs.writeFileSync('build/v75/profile-depth.json',JSON.stringify(table))
const summary=Object.fromEntries(Object.entries(table).map(([t,v])=>[t,{error:v.error,face:v.face,marks:Object.fromEntries(Object.entries(v.marks).map(([name,m])=>[name,{dz:m.dz,d:m.d}]))}]))
fs.writeFileSync('qa/v75/profile-start.json',JSON.stringify(summary,null,2))
