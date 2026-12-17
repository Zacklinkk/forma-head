import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run}from'../tests/driver.mjs'
const list=k=>fs.readdirSync(k)
const read=p=>fs.readFileSync(p,'utf8')
const key=process.env.OUT||'gallery7',directory='qa/'+key+'/'
const data=JSON.parse(read(directory+'info.json'))
const audit=JSON.parse(read('qa/'+(process.env.CHECK||'auditFinal')+'.json'))
data.counts=data.titles.map((k,j)=>audit[j].count)
const lengths=JSON.parse(read('qa/guide-directions.json'))
data.profiles=data.titles.map((name,id)=>{
 const row=lengths[id]
 assert.equal(row.name,name)
 assert.equal(row.guides,data.counts[id])
 return {regions:row.regions,whorl:row.whorl,tie:row.tie}
})
const shots=data.shots={}
const embed=(file,type='webp')=>'data:image/'+type+';base64,'+fs.readFileSync(file).toString('base64')
const cache='build/turn-web/'
fs.mkdirSync(cache,{recursive:true})
const spin=list('qa/turn').filter(k=>k.endsWith('.png'))
assert.equal(spin.length,30)
let todo=spin.filter(n=>!fs.existsSync(cache+n+'.webp')||fs.statSync(cache+n+'.webp').mtimeMs<fs.statSync('qa/turn/'+n).mtimeMs)
if(todo.length){
 fs.writeFileSync('build/spin.html','<!doctype html><html lang="zh"><title>转台</title><body></body></html>')
 await run('build/spin.html',async page=>{
  for(let file of todo){
   const png=embed('qa/turn/'+file,'png')
   const base64=await page.evaluate(async src=>{
    const im=new Image();im.src=src
    await im.decode()
    const cv=document.createElement('canvas')
    cv.width=im.naturalWidth;cv.height=im.naturalHeight
    cv.getContext('2d').drawImage(im,0,0)
    return cv.toDataURL('image/webp',.941).split(',')[1]
   },png)
   fs.writeFileSync(cache+file+'.webp',Buffer.from(base64,'base64'))
  }
 },{offline:true})
}
for(let file of spin)shots[file.slice(0,-4)]=embed(cache+file+'.webp')
shots.original=embed('source/head/reference.jpg','jpeg')
for(let file of list('source/multiview').filter(k=>/^(left|right)[123]\.png$/.test(k)))shots[file.slice(0,-4)]=embed('source/multiview/'+file,'png')
for(let id=0;id<data.titles.length;id++)for(let tag of ['hair','flow'])for(let [name] of data.directions){
 const x=tag+id+'-'+name
 shots[x]=embed(directory+x+'.webp')
}
assert.equal(Object.keys(shots).length,181)
const out='deliver/Forma-毛流与多视角.html'
const result=read('engine/gallery.html').replace('__CSS__',()=>read('engine/gallery.css')).replace('__JS__',()=>read('engine/gallery.js')).replace('__BOOK__',()=>JSON.stringify(data))
fs.writeFileSync(out,result)
console.log(out,Object.keys(shots).length,fs.statSync(out).size)

