// Original editor renders only. Use the same HTML layout for the README
// and the offline review at two sizes. No retouching of the models.
import fs from 'node:fs'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const [batch='head-79']=process.argv.slice(2)
if(!/^[\w-]+$/.test(batch))throw Error('Invalid batch')
const path='qa/turns/analysis/'+batch
const shots=[[7,-45],[15,45],[18,0],[8,-45],[10,0],[16,45],[9,90],[11,180],[17,45]]
const markup=shots.map(([id,angle],index)=>
  '<figure><img src="'+id+'-'+angle+'.webp" alt=""><figcaption><span>0'+(index+1)+'</span>'+hairStyles[id][0]+'</figcaption></figure>').join('')
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>相形 · 发型</title>'+
  '<style>*{box-sizing:border-box;margin:0}body{display:grid;grid-template-columns:repeat(3,1fr);background:white;gap:2px}'+
  'figure{position:relative;overflow:hidden;height:38.7vw;background:#e9edf2}img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 19%}'+
  'figcaption{position:absolute;bottom:1.1vw;left:1.15vw;display:flex;align-items:center;gap:.68vw;font:600 1.52vw/1.3 "Noto Sans CJK SC",sans-serif;letter-spacing:.06em;color:#1c272d;padding:.48vw .9vw;border-radius:.6vw;background:#fffffff2}'+
  'span{font:500 1.25vw/1.5 Arial;color:#387177;letter-spacing:.035em;padding-right:.65vw;border-right:1px solid #9baab1}</style>'+markup+'</html>'
fs.writeFileSync(path+'/poster.html',html)
for(const w of [1512,840]){
 await run(path+'/poster.html',async page=>{
   await page.evaluate(()=>Promise.all([...document.images].map(x=>x.decode())))
   await page.screenshot({path:w>900?'docs/salon.jpg':path+'/poster.jpg',quality:96,fullPage:true})
 },{width:w,height:Math.ceil(w*.387)*3,offline:true})
}
