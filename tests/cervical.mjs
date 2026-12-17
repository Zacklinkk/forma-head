import {decodeData,Rig,Volume,smooth}from '../src/rig.js'
import {safeShape}from '../src/limits.js'
import fs from 'node:fs'
import {gunzipSync}from 'node:zlib'
import * as T from 'three'
const read=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const props=JSON.parse(fs.readFileSync('build/throat/cases.json')).find(x=>x[0]==='max')
const S=new Rig(read("face")),v=new Volume(read("fields")),q=new T.Quaternion()
const pt=new T.Vector3(0,-49,-78)
const center=pt.clone(),mat=new T.Matrix4()
const ix=[],links=[],map=new Map()
const h=S.rest
for(let i=0;i<S.conn.length;i+=3){
 const a=S.conn[i],b=S.conn[i+1],c=S.conn[i+2],p=[a,b,c]
 const x=p.reduce((v,k)=>v+h[3*k],0)/3,y=p.reduce((v,k)=>v+h[3*k+1],0)/3,z=p.reduce((v,k)=>v+h[3*k+2],0)/3
 if(y< -180||y> -106||z< -155||z> -19||Math.abs(x)>69)continue
 const j=ix.length
 for(let [i,k]of [[a,b],[b,c],[c,a]]){
  let key=Math.min(i,k)+Math.max(i,k)*S.n
  if(map.has(key))links.push([map.get(key),j]);else map.set(key,j)
 }
 ix.push([a*3,b*3,c*3])
}
const SN=new Float64Array(3*ix.length),len=new Float64Array(ix.length)
function metric(r,seed){
 let tiny=0,limit=0
 for(let j=0;j<ix.length;j++){
  let [a,b,c]=ix[j]
  let A=r[b]-r[a],B=r[b+1]-r[a+1],C=r[b+2]-r[a+2],D=r[c]-r[a],E=r[c+1]-r[a+1],F=r[c+2]-r[a+2]
  let X=B*F-C*E,Y=C*D-A*F,Z=A*E-B*D
  let L=Math.sqrt(X*X+Y*Y+Z*Z)
  if(seed)len[j]=L
  if(L<.2*len[j])tiny++
  if(L<.32*len[j])limit++
  SN[3*j]=X/L;SN[3*j+1]=Y/L;SN[3*j+2]=Z/L
 }
 let count=0,worst=1,from
 for(let j=0;j<links.length;j++){
  const a=links[j][0]*3,b=links[j][1]*3
  let d=SN[a]*SN[b]+SN[a+1]*SN[b+1]+SN[a+2]*SN[b+2]
  if(d<0)count++
  if(d<worst){worst=d;from=ix[a/3][0]}
 }
 return [count,tiny,limit,Math.round(180*Math.acos(worst)/Math.PI),...Array.from(h.slice(from,from+3)).map(Math.round)]
}
metric(h,true)
let lastShape;function check(c=props[1],yaw=-52,pitch=21,roll=19,B=1){
 const t=safeShape(c)
 if(lastShape!==c){v.solve(t);S.bind(v,t);lastShape=c}
 q.setFromEuler(new T.Euler(pitch*Math.PI/180,yaw*Math.PI/180,roll*Math.PI/180,'YXZ'))
 mat.makeRotationFromQuaternion(q)
 center.copy(pt).applyQuaternion(q)
 mat.setPosition(pt.x-center.x,pt.y-center.y,pt.z-center.z)
 S.pose({swallow:B},mat.invert().elements,null,true)
 return metric(S.pos,false)
}
const c=props[1]
if(!process.env.DEEP)for(const [title,d] of [['usual',{}],['max',c],['short',{neckLength:-.9}],['without height',{...c,throatHeight:0}],['without lean',{...c,neckLean:0}],['without neckFront',{...c,neckFront:0}],['without length',{...c,neckLength:0}],['reverse lean',{...c,neckLean:1}]]){
 const row=[check(d,0,0,0),check(d,0,21,0),check(d,-52,0,0),check(d),check(d,-52,-21,19)]
 console.log(title,JSON.stringify(row))
}

if(process.env.DEEP){
 const rows=[]
 for(const [name,shape]of [['max',c],['lean',{...c,neckLean:1}],['forward',{...c,neckFront:1}],['reverse',{...c,neckLean:1,neckFront:1}],['simple',{}],['small',{...c,neckDepth:-.99,neckWidth:-.97,feminine:1}]]){
   for(let y of [-52,0,52])for(let p of [-22,0,23])for(let r of [-24,0,24]){
    const d=check(shape,y,p,r)
    rows.push({name,y,p,r,folds:d[0],small:d[1],turn:d[3],at:d.slice(-3)})
   }
 }
 rows.sort((a,b)=>b.folds-a.folds||b.turn-a.turn)
 console.log(rows.length,rows.filter(q=>q.folds>0).length)
 rows.slice(0,6).forEach(q=>console.log(JSON.stringify(q)))
 fs.writeFileSync('qa/neck-sweep.json',JSON.stringify(rows,null,2))
}
