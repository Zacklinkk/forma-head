import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const prefix='node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal'
const cpuCode=()=>{
 const s=fs.readFileSync(prefix+'.js','utf8')
 const mark=s.indexOf(';if(typeof exports==="object"')
 if(mark<0||!s.startsWith('var ModuleFactory='))throw Error('Check MediaPipe version')
 return '/*! MediaPipe Tasks Vision 0.10.32 · Google · Apache 2.0 · ESM wrapper */\n'+ 'const custom_dbg=(...msg)=>console.warn(...msg);'+s.slice(0,mark)+';export default ModuleFactory'
}
export const visionPlugin={name:'mediapipe-embedded',setup(build){
 build.onResolve({filter:/^(fs|crypto)$/,namespace:'forma'},args=>({path:args.path,external:true}))
 build.onResolve({filter:/^forma:wasm$/},()=>({path:'simd',namespace:'forma'}))
 build.onLoad({filter:/^simd$/,namespace:'forma'},()=>({contents:cpuCode(),loader:'js'}))
}}
export function copyVision(dest){
 const dir=dest+'/assets/'
 fs.mkdirSync(dir,{recursive:true})
 for(const [file,input]of [['vision.bin',prefix+'.wasm'],['points.bin','source/head/face_landmarker.task'],['locator.bin','source/head/blaze_face_short_range.tflite']]){
  const data=fs.readFileSync(input),out=dir+file
  if(file==='points.bin'&&createHash('sha256').update(data).digest('hex')!=='64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff')throw Error('Face tracking archive mismatch')
  fs.writeFileSync(out,gzipSync(data,{level:6}))
 }
}
