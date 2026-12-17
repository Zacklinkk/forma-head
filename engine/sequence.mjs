// Emit the very same posed triangles the browser uses. No material or lighting heuristics.
import {readFileSync as read,writeFileSync as write,mkdirSync,openSync,writeSync,closeSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {revision,second} from '../src/lib/artist.js'
const baseline=process.env.PREVIOUS==='1',source=baseline?'../build/v21/src/':'../src/',root=baseline?'build/v21/':'build/'
const [{Rig,Volume,decodeData},{Motion,atSpeech},{safeShape},{makeVestibuleData,liningPose}]=await Promise.all(['rig','motion','limits','surface-contact'].map(k=>import(source+k+'.js')))
const load=n=>{const u=gunzipSync(read(root+n+'.bin'));return decodeData(u.buffer.slice(u.byteOffset,u.byteOffset+u.byteLength))}
const dst='build/'+(process.argv[2]||'sequence')
mkdirSync(dst,{recursive:true})
const face=new Rig(load('face')),oral=new Rig(load('oral')),vol=new Volume(load('fields'))
const controls={...second.values,...(process.env.STUDIO==='1'?revision:{}),dentalCover:.65,jawSpeech:1,...JSON.parse(process.env.CHANGES||'{}')}
const c=safeShape(controls)
vol.solve(c)
for(let r of [face,oral]){r.bind(vol,c);r.normals=()=>{}}
let vest=makeVestibuleData(face,oral)
const skin=[],indices=[],classes=[],picked=new Map()
let count=0
for(let r of [face,oral]){
 let p=r.rest,q=r.conn
 for(let t=0;t<q.length;t+=3){
  let j=q[t]*3
  if(r===face&&(Math.abs(p[j])>54||Math.abs(p[j+1]+70)>39||p[j+2]<-21))continue
  for(let k=0;k<3;k++){
   let v=q[t+k]
   if(!picked.has(v)){
    picked.set(v,count++)
    classes.push(r===face?1:r.data.ID[v]);skin.push([r,3*v])
   }
   indices.push(picked.get(v))
  }
 }
 picked.clear()
}
for(let j of vest.idx)indices.push(count+j)
for(let i=0;i<vest.bindings.length;i++)classes.push(2)
const pos=new Float32Array(3*classes.length),lining=pos.subarray(3*count)
write(dst+'/labels.bin',new Uint8Array(classes));write(dst+'/indices.bin',new Uint32Array(indices))
const demos=JSON.parse(read('src/assets/demos.json'))
const fps=+(process.env.FPS||30)
const out=openSync(dst+'/frames.raw','w'),info=[]
for(let d of demos){
 if(!(process.env.LINES||'hello sounds smile').split(' ').includes(d.id))continue
 const m=new Motion()
 for(let f=0;f/fps<d.duration;f++){
  let t=f/fps,A=m.evaluate(t,controls,d,t,false),s=atSpeech(d,t)
  face.pose(A);oral.pose(A)
  let i=0
  for(let [r,j]of skin){pos[i++]=r.pos[j];pos[i++]=r.pos[j+1];pos[i++]=r.pos[j+2]}
  liningPose(vest.bindings,face,oral,lining)
  info.push({id:d.id,t,closure:s.closure,py:d.cues[A.cue]?.py||'',...A})
  writeSync(out,pos)
 }
}
closeSync(out);write(dst+'/frames.json',JSON.stringify({fps,info,controls,baseline}))
console.log(dst,count,classes.length,info.length)

