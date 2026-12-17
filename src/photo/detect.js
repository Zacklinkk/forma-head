// CPU on-device landmark inference. No network call with a photo, descriptor or filename.
import factory from 'forma:wasm'
import {FaceDetector,FaceLandmarker,FilesetResolver,ImageSegmenter}from '@mediapipe/tasks-vision'
import {asset} from '../rig.js'
async function load(k){
 const bytes=new Uint8Array(await asset(k+'.bin'))
 if(bytes[0]!==31)return bytes
 return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
let creating
async function setup(what="points",packed=true){
 if(!await FilesetResolver.isSimdSupported())throw new Error('需要支持 SIMD 的浏览器。请使用新版 Chrome、Edge 或 Safari。')
 const [wasmBinary,raw]=await Promise.all([load('vision'),load(what)])
 const modelAssetBuffer=what==='segment'&&packed?expand(raw):raw
 const previous=[self.Module,self.ModuleFactory]
 try{
  self.ModuleFactory=options=>factory({...options,wasmBinary,printErr:msg=>{
    if(/^INFO:/.test(msg))console.info(msg)
    else if(/^W|WARNING/.test(msg))console.warn(msg)
    else console.error(msg)
  }})
  if(what==='locator')return await FaceDetector.createFromOptions({wasmLoaderPath:'',wasmBinaryPath:'inline.wasm'},{
   baseOptions:{modelAssetBuffer,delegate:'CPU'},runningMode:'IMAGE',minDetectionConfidence:.47,minSuppressionThreshold:.28
  })
  if(what!=='points')return await ImageSegmenter.createFromOptions({wasmLoaderPath:'',wasmBinaryPath:'inline.wasm'},{
    baseOptions:{modelAssetBuffer,delegate:'CPU'},runningMode:'IMAGE',
    outputCategoryMask:true,outputConfidenceMasks:false
  })
  return await FaceLandmarker.createFromOptions({wasmLoaderPath:'',wasmBinaryPath:'inline.wasm'},{
   baseOptions:{modelAssetBuffer,delegate:'CPU'},numFaces:2,runningMode:'IMAGE',
   minFaceDetectionConfidence:.36,minFacePresenceConfidence:.44,
   outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true
  })
 }finally{[self.Module,self.ModuleFactory]=previous}
}
export function prepareDetector(){
 return creating??=setup().catch(err=>{creating=undefined;throw err})
}
let looking
export async function locate(canvas){
 await prepareDetector()
 const service=await (looking??=setup('locator').catch(e=>{looking=null;throw e}))
 return service.detect(canvas).detections.map(v=>{
  const {originX:x,originY:y,width:w,height:h}=v.boundingBox
  return {x,y,w,h,score:v.categories[0].score}
 }).filter(d=>Math.min(d.w,d.h)>18).sort((a,b)=>b.score-a.score)
}
export async function detect(canvas,center=false){
 const service=await prepareDetector()
 const r=service.detect(canvas)
 if(!r.faceLandmarks.length||!center&&r.faceLandmarks.length!==1)throw Error(r.faceLandmarks.length?'检测到多张脸。请选单人照片。':'未能找到完整面部。试试双眼清楚、光线均匀的单人近照。')
 const w=canvas.width,h=canvas.height
 const target=center?r.faceLandmarks.map((p,i)=>({i,d:Math.hypot(p[1].x-.5,p[1].y-.56)})).sort((a,b)=>a.d-b.d)[0].i:0
 const points=r.faceLandmarks[target].map(q=>[q.x*w,q.y*h,q.z*w])
 const expression=Object.fromEntries(r.faceBlendshapes[target].categories.map(c=>[c.categoryName,c.score]))
 const mat=r.facialTransformationMatrixes[target].data
 if(points.length!==478||!points.flat().every(Number.isFinite))throw Error('关键点不完整')
 return {w,h,points,expression,mat:[...mat]}
}
export async function photoCanvas(file){
 if(!file||!file.type.startsWith('image/'))throw Error('请选择 JPG、PNG 或 WebP 格式的单人照片')
 let im
 try{ im=await createImageBitmap(file,{imageOrientation:'from-image'}) }catch{
   let url=URL.createObjectURL(file)
   try{im=new Image();im.src=url;await im.decode()}catch{throw Error('无法解码图片，请改用 JPG 或 PNG')}finally{URL.revokeObjectURL(url)}
 }
 if(!im.width||!im.height)throw Error('图片内容为空')
 const elt=document.createElement('canvas'),f=Math.min(1,1800/Math.max(im.width,im.height))
 elt.width=Math.round(im.width*f);elt.height=Math.round(im.height*f)
 const ctx=elt.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle='#fff';ctx.fillRect(0,0,elt.width,elt.height)
 ctx.drawImage(im,0,0,elt.width,elt.height);im.close?.()
 return elt
}

function expand(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(view.getUint32(0)!==0x46534547)throw Error('分区模型格式错误')
 const size=view.getUint32(4,true),N=view.getUint32(8,true),step=view.getUint32(12,true)
 if(size!==16371837||step===0)throw Error('分区模型与版本不匹配')
 const out=bytes.slice(16,16+size)
 let index=16+size
 for(let p=0;p<N;p++){
   const offset=view.getUint32(index,true),count=view.getUint32(index+4,true)
   const rows=new Float32Array(out.buffer,offset,count)
   index+=8
   for(let j=0;j<rows.length;j+=step){
    const scale=view.getFloat32(index,true)
    index+=4
    const end=Math.min(rows.length,j+step)
    for(let i=j;i<end;i++)rows[i]=scale*view.getInt8(index++)
   }
 }
 if(index!==bytes.length)throw Error('分区数据不完整')
 return out
}
let segmenting
export async function segment(image,packed=true){
 await prepareDetector()
 const api=await (packed?(segmenting??=setup('segment').catch(err=>{segmenting=null;throw err})):setup('reference-segment',false))
 const m=Math.min(1,672/Math.max(image.width,image.height))
 const el=document.createElement('canvas')
 el.width=Math.round(image.width*m);el.height=Math.round(image.height*m)
 el.getContext('2d',{willReadFrequently:true}).drawImage(image,0,0,el.width,el.height)
 let result
 api.segment(el,r=>{
   const map=r.categoryMask
   result={w:map.width,h:map.height,classes:map.getAsUint8Array().slice()}
 })
 if(!packed)api.close()
 el.width=el.height=0
 return result
}
