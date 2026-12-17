import {run} from './driver.mjs'
import {visionPlugin,copyVision} from '../engine/vision.mjs'
import {build}from 'esbuild'
import fs from 'node:fs'
const dir='build/'+(process.env.SEGMENTS||'segments')
fs.mkdirSync(dir,{recursive:true})
copyVision(dir)
const result=await build({stdin:{contents:`import {detect,photoCanvas,segment}from "./src/photo/detect.js"
window.go=async compare=>{
 const input=await photoCanvas(document.querySelector("input").files[0])
 let t=performance.now()
 const obs=await detect(input),ms=performance.now()-t
 t=performance.now()
 const {w,h,classes}=await segment(input,true)
 const ctime=performance.now()-t
 let metrics
 if(compare){
   const ref=await segment(input,false)
   const cnt=[],over=[]
   for(let code of [1,3,4,5]){
     let n=0,s=0
     for(let i=0;i<classes.length;i++){const a=classes[i]===code,b=ref.classes[i]===code;n+=a||b;s+=a&&b}
     over.push(n?Number((s/n).toFixed(4)):null);cnt.push(n)
   }
   metrics={over,cnt}
 }
 let string=''
 for(let each=0;each<classes.length;each+=8192)string+=String.fromCharCode(...classes.subarray(each,each+8192))
 return {w,h,obs,ms,ctime,classes:btoa(string),metrics}
}`,resolveDir:process.cwd()},plugins:[visionPlugin],bundle:true,target:'es2020',minify:true,write:false})
const src=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const A=Object.fromEntries(['points.bin','vision.bin'].map(k=>[k,fs.readFileSync(dir+'/assets/'+k).toString('base64')]))
A['segment.bin']=fs.readFileSync('build/segment.bin').toString('base64')
A['reference-segment.bin']=fs.readFileSync('source/head/selfie.tflite').toString('base64')
fs.writeFileSync(dir+'/test.html','<!doctype html><meta charset=utf-8><input type=file><script>globalThis.FORMA_ASSETS='+JSON.stringify(A)+'</script><script>'+src+'</script>')
const list=process.env.HEAD?[...fs.readdirSync('qa/headTruth').filter(s=>s.endsWith('.png')&&!s.startsWith('sheet')).map(n=>'qa/headTruth/'+n),'source/head/reference.jpg']:process.env.PROBES?Array.from({length:12},(_,j)=>'qa/style-probes/probe'+j+'.png'):['source/head/reference.jpg','source/head/female.png','source/head/scan.png','source/artist/user.png',...[6,7,8,9].map(j=>'qa/flow6b/g'+j+'a0.png').filter(f=>fs.existsSync(f))]
if(process.env.GALLERY)list.push(...Array.from({length:12},(_,i)=>'qa/gallery7/hair'+i+'-face.webp'))

await run(dir+'/test.html',async(page,ctx,errs)=>{
 const out=process.env.REUSE&&fs.existsSync(dir+'/data.json')?JSON.parse(fs.readFileSync(dir+'/data.json')):{}
 for(let each of list){
   if(process.env.REUSE&&out[each]&&fs.existsSync(dir+'/'+each.split('/').at(-1)+'.mask'))continue
  await page.setInputFiles('input',each)
   let obs=await page.evaluate(c=>go(c),process.env.ALL==='1'||!process.env.HEAD&&Object.keys(out).length<2).catch(e=>{if(!process.env.HEAD)throw e;console.log(each,e.message);return null});if(!obs)continue
   const {classes,...rest}=obs
   out[each]=rest
   fs.writeFileSync(dir+'/'+each.split('/').at(-1)+'.mask',Buffer.from(classes,'base64'))
   console.log(each,'ms',Math.round(rest.ms),Math.round(rest.ctime),rest.w,rest.h,JSON.stringify(rest.metrics))
 }
 fs.writeFileSync(dir+'/data.json',JSON.stringify(out))
},{offline:true})
