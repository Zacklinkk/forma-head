import {run} from './driver.mjs'
import {visionPlugin,copyVision} from '../engine/vision.mjs'
import {build}from 'esbuild'
import fs from 'node:fs'
const dir='build/detector'
copyVision(dir)
const result=await build({stdin:{contents:'import {detect,photoCanvas}from "./src/photo/detect.js";window.go=async()=>detect(await photoCanvas(document.querySelector("input").files[0]))',resolveDir:process.cwd()},plugins:[visionPlugin],bundle:true,target:'es2020',minify:true,write:false})
const src=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const A=Object.fromEntries(['points.bin','vision.bin'].map(k=>[k,fs.readFileSync(dir+'/assets/'+k).toString('base64')]))
fs.writeFileSync(dir+'/test.html','<!doctype html><meta charset=utf-8><input type=file><script>globalThis.FORMA_ASSETS='+JSON.stringify(A)+'</script><script>'+src+'</script>')
await run(dir+'/test.html',async(page,ctx,errs)=>{
 const out={}
 let files=process.env.QA?fs.readdirSync('qa/'+process.env.QA).filter(k=>k.endsWith('.png')).map(k=>'qa/'+process.env.QA+'/'+k):['source/head/reference.jpg','source/head/scan.png','source/head/female.png','qa/turn/000.png','qa/turn/015.png','qa/turn/030.png','qa/turn/045.png','qa/turn/060.png','qa/turn/075.png','qa/turn/090.png','qa/turn/315.png','source/artist/user.png']
 for(let each of files){
  await page.setInputFiles('input',each)
  const o=await page.evaluate(()=>go().catch(e=>({error:String(e.message)})))
  if(o.error){console.log(each,o.error);continue}
  out[each]=o
  console.log(each,o.points.length,o.mat.slice(8,11).map(x=>+x.toFixed(3)),o.expression.jawOpen)
 }
 fs.writeFileSync(dir+'/'+(process.env.QA||'detected')+'.json',JSON.stringify(out))
 if((!process.env.QA&&!out['source/head/reference.jpg'])||!Object.keys(out).length)throw Error('Reference failed')
},{offline:true})
