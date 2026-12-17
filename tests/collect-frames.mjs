import {run} from './driver.mjs'
import {visionPlugin,copyVision} from '../engine/vision.mjs'
import {build}from 'esbuild'
import fs from 'node:fs'
const dir='build/v75/'+(process.env.CAPTURE||'data')
fs.mkdirSync(dir,{recursive:true})
copyVision(dir)
const result=await build({stdin:{contents:`import {locate,detect,photoCanvas,segment}from "./src/photo/detect.js"
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}
function slice(image,box){
 const [x,y,w,h]=box
 const el=document.createElement('canvas')
 el.width=w;el.height=h
 el.getContext('2d',{willReadFrequently:true}).drawImage(image,x,y,w,h,0,0,w,h)
 return el
}
import {findFaces,portrait} from "./src/photo/locate.js"
window.go=async function({quad,box,keep,mask,small,large,find,auto}){
 let input=await photoCanvas(document.querySelector("input").files[0])
 const iw=input.width,ih=input.height
 if(quad!=null){const w=iw>>1,h=ih>>1;box=[(quad%2)*w,Math.floor(quad/2)*h,w,h]}
 if(box)input=slice(input,box)
 if(large){
   const c=document.createElement('canvas')
   c.width=input.width*large;c.height=input.height*large
   c.getContext('2d',{willReadFrequently:true}).drawImage(input,0,0,c.width,c.height)
   input=c
 }
 if(find)return {iw,ih,boxes:await findFaces(input)}
 let obs=null,fail='',roi=null
 let candidates
 try{
   if(auto){
     const {image,roi:bounds,candidates:n,...hit}=await portrait(input)
     input=image;obs=hit;roi=bounds;candidates=n
   }else obs=await detect(input)
 }catch(e){fail=e.message}
 if(!obs&&small){
   const L=Math.min(iw,ih)
   const trials=[[.52,.5,.30],[.55,.5,.48],[.38,.5,.25],[.38,.34,.34],[.38,.66,.34],[.31,.45,.3]]
   for(const [w,x,y]of trials){
     const n=Math.round(L*w)
     const region=[Math.round(iw*x-n*.5),Math.round(ih*y-n*.5),n,n]
     const m=slice(input,region)
     try{obs=await detect(m);roi=region;input=m;break}catch{}
   }
 }
 let part
 if(mask){const a=await segment(input);part={w:a.w,h:a.h,mask:b64(a.classes)}}
 return {obs,fail,roi,candidates,iw,ih,w:input.width,h:input.height,part,pixels:keep?input.toDataURL('image/png').split(',')[1]:null}
}`,resolveDir:process.cwd()},plugins:[visionPlugin],bundle:true,target:'es2020',minify:true,write:false})
const code=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const asset=k=>fs.readFileSync(k).toString('base64')
const A=Object.fromEntries(['points.bin','vision.bin','locator.bin'].map(k=>[k,asset(dir+'/assets/'+k)]))
A['segment.bin']=asset('build/segment.bin')
fs.writeFileSync(dir+'/test.html','<!doctype html><meta charset=utf-8><input type=file><script>globalThis.FORMA_ASSETS='+JSON.stringify(A)+'</script><script>'+code+'</script>')
const todo=process.env.LIST?JSON.parse(fs.readFileSync(process.env.LIST)):[]
if(!process.env.LIST){
 for(const f of fs.readdirSync('qa/v75/inputs'))todo.push({path:'qa/v75/inputs/'+f,id:f.split('.')[0],keep:true,small:true,mask:true})
 for(const f of fs.readdirSync('qa/v75/generated'))for(let quad=0;quad<4;quad++)todo.push({path:'qa/v75/generated/'+f,id:f.split('.')[0]+'-img'+quad,quad,keep:true,mask:true})
 for(const f of fs.readdirSync('qa/v75/oracle'))if(f.endsWith('.png')&&!f.includes('profile'))todo.push({path:'qa/v75/oracle/'+f,id:f.split('.')[0],mask:true})
}
const ids=process.argv.slice(2)
const out=fs.existsSync(dir+'/results.json')?JSON.parse(fs.readFileSync(dir+'/results.json')):{}
const flush=()=>fs.writeFileSync(dir+'/results.json',JSON.stringify(out))
await run(dir+'/test.html',async(p,c,errors)=>{
  p.setDefaultTimeout(100000)
  for(const item of todo){
    const {path,id}=item
    if(ids.length?!ids.includes(id):out[id]&&!process.env.REPLACE)continue
    await p.setInputFiles('input',path)
    const d=await p.evaluate(o=>go(o),item)
    if(d.pixels){fs.writeFileSync(dir+'/'+id+'.png',Buffer.from(d.pixels,'base64'));delete d.pixels}
    if(d.part){fs.writeFileSync(dir+'/'+id+'.bin',Buffer.from(d.part.mask,'base64'));delete d.part.mask}
    const im=d.obs
    out[id]={...d,path,keep:item.keep}
    if(Object.keys(out).length%80===0)flush()
    console.log(id,d.w,d.h,im?Math.round(Math.atan2(im.mat[8],im.mat[10])*57.2958):'x',im?Math.round(Math.hypot(...im.points[468].slice(0,2).map((v,k)=>v-im.points[473][k]))):'-',d.roi||'',d.fail)
  }
  flush()
},{offline:true})
