import {run}from'./driver.mjs'
import {build}from'esbuild'
import fs from'node:fs'
const dir='build/'+(process.env.SEGMENTS||'segments')
fs.mkdirSync(dir,{recursive:true})
const data=JSON.parse(fs.readFileSync(dir+'/data.json'))
const r=await build({stdin:{contents:`import {imagePlane,readAppearance}from"./src/photo/read.js"
window.cues=async(input,m)=>{
 const file=document.querySelector("input").files[0]
 const {w,h,obs,mask}=input
 const bitmap=await createImageBitmap(file)
 const image=document.createElement('canvas')
 image.width=obs.w;image.height=obs.h
 const ctx=image.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(bitmap,0,0,obs.w,obs.h)
 const plane=imagePlane({...obs,image},{w,h,classes:Uint8Array.from(atob(mask),s=>s.charCodeAt(0))})
 const info=readAppearance(plane)
 return info
}`,resolveDir:process.cwd()},bundle:true,write:false})
fs.writeFileSync(dir+'/cue.html','<meta charset=utf-8><input type="file"><script>'+r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
await run(dir+'/cue.html',async page=>{
 let out={}
 for(let [file,entry] of Object.entries(data)){
  await page.setInputFiles('input',file)
  const info=await page.evaluate(obj=>window.cues(obj),{...entry,mask:fs.readFileSync(dir+'/'+file.split('/').at(-1)+'.mask').toString('base64')})
  out[file]=info
  console.log(file,info.skin,info.pigment,info.hasSpecs,info.hair,info.brows.map(b=>b.trust.toFixed(2)),info.brows[0].nodes.map(({x,y,up,down})=>[x,y,up+down].map(Math.round).join('/')).join(' '))
 }
 fs.writeFileSync(dir+'/cues.json',JSON.stringify(out,null,2))
},{offline:true})
