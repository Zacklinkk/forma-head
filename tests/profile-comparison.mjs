// Registered orthographic contour plots on the frozen reference rig used
// for the surface-distance measurements. A display only, no further fitting.
import fs from 'node:fs'
import {projectedVolume}from'../src/lib/registration.js'
import {rig,projection,shell,read,getVertices,baseline,dimensions}from'../engine/photo-lab.mjs'
import assert from'node:assert/strict'
const data=read('qa/v75/reverse75Final/results.json')
const plot=(p,side)=>{
 const P=new Float32Array(shell.N*3)
 shell.map.forEach((k,j)=>{for(let i=0;i<3;i++)P[3*j+i]=p[3*k+i]})
 const L=projection.lens({origin:[0,0],mag:1,distance:1e8},[0,0,0,0,side?Math.PI*.5:0,0])
 const round=x=>Math.round(x*100)/100
 const rim=projection.contour(shell,P,L)
 return rim.points.map(([x,y],k)=>[round(x-L.ox),round(y-L.oy),projection.theta(k)])
   .map(([x,y,k])=>[x,y,k>180?k-360:k]).filter(([x,y,k])=>k>=-111&&k<=(side?78:111)).sort((a,b)=>a[2]-b[2]).map(([x,y])=>[x,y])
}
const dump=p=>[plot(p,0),plot(p,1)]
const result={}
for(let [k,measure]of Object.entries(data.all)){
 const target=getVertices({...baseline,...measure.single.target})
 result[k]={truth:dump(target)}
 for(let [mode,test]of Object.entries(measure)){
   if(['visibleGen','original'].includes(mode))continue
   const p=getVertices(test.settings)
   if(test.warp)projectedVolume(p,rig.rest,test.warp)
   const v=dimensions(p)
   for(const name of Object.keys(v))assert.ok(Math.abs(v[name]-test.dimensions[name])<.00011,k+'/'+name)
   result[k][mode]=dump(p)
 }
 console.log('orthographic',k)
}
fs.writeFileSync('build/v75/profiles.json',JSON.stringify(result))

