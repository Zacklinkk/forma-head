// The crop uses the selected MediaPipe face. GLR indices are vertex
// references into GNM v4.0 and never double as MediaPipe point numbers.
import {asset} from '../rig.js'
let creating,serial=0
const requests=new Map()
const resource=k=>globalThis.FORMA_ASSETS?.[k]
export const hasGLR=()=>!!(resource('glr.bin')&&resource('glr-worker.js')&&resource('litert.bin')&&globalThis.Worker&&globalThis.DecompressionStream)
async function bytes(key){
  const buffer=await asset(key)
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function dispose(w){
  clearTimeout(w.timer)
  w.terminate()
  for(const item of requests.values())if(item.worker===w)item.end(Error('GLR 工作线程不可用'))
  if(w.active===creating)creating=null
}
function idle(w){
  clearTimeout(w.timer)
  if(!requests.size)w.timer=setTimeout(()=>dispose(w),90000)
}
async function start(){
  const [script,wasm,model]=await Promise.all([asset('glr-worker.js'),bytes('litert.bin'),bytes('glr.bin')])
  const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
  let w
  try{w=new Worker(url)}finally{URL.revokeObjectURL(url)}
  w.active=creating
  w.onmessage=({data})=>requests.get(data.id)?.end(data.error&&Error(data.error),data)
  w.onerror=()=>dispose(w)
  w.postMessage({wasm,model},[wasm,model])
  idle(w)
  return w
}
async function predict(rgb){
  const worker=await (creating??=start().catch(e=>{creating=null;throw e}))
  clearTimeout(worker.timer)
  const id=++serial
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>dispose(worker),30000)
    const end=(err,data)=>{
      clearTimeout(timer)
      requests.delete(id)
      if(err)reject(err)
      else resolve(data)
      idle(worker)
    }
    requests.set(id,{worker,end})
    worker.postMessage({id,rgb},[rgb.buffer])
  })
}
export function glrCrop(im){
  const {points}=im
  let l=Infinity,t=Infinity,b=-Infinity,r=-Infinity
  for(let i=0;i<468;i++){
    const [x,y]=points[i]
    l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)
  }
  const size=1.2*Math.max(r-l,b-t)
  if(!Number.isFinite(size)||size<72)return null
  return {left:(l+r-size)/2,top:(t+b-size)/2,size}
}
export async function readGLR(image,im){
  if(!hasGLR()||im.synthetic||im.profile||!image||im.points?.length!==478)return null
  const crop=glrCrop(im)
  if(!crop)return null
  const {left,top,size}=crop
  const scale=size/448
  const c=document.createElement('canvas')
  c.width=c.height=448
  const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true})
  ctx.fillStyle='#000'
  ctx.fillRect(0,0,448,448)
  ctx.drawImage(image,left,top,size,size,0,0,448,448)
  const rgba=ctx.getImageData(0,0,448,448).data,rgb=new Uint8Array(448*448*3)
  c.width=c.height=0
  for(let i=0,j=0;i<rgba.length;i+=4){rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2]}
  const {points,variance}=await predict(rgb)
  // Keep the 663 external face samples. Tongue landmarks aren't evidence
  // about the surface of a closed mouth. Convert crop variance to image sigma.
  const result=[]
  for(let i=0;i<663;i++){
    const x=points[2*i]*scale+left,y=points[2*i+1]*scale+top
    const sigma=Math.sqrt(Math.max(0,variance[i]))*scale
    if(!Number.isFinite(x+y+sigma))return null
    result.push([x,y,sigma])
  }
  return result
}
