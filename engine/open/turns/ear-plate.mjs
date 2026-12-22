// Choose the displayed control setting before inspecting the fits. Retain
// all four contact sheets, including cases where the preset was closer.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'

const root='qa/turns/ears/'
const {summary,rows}=JSON.parse(fs.readFileSync(root+'results.json'))
const cuts=[7,15,18,8,10,16]
const conditions=['两侧遮耳','两侧露耳','画面左侧收束','画面右侧收束']
assert.equal(summary.all.total,24)
assert.equal(rows.length,6)
for(const which of [-1,0,1,2,3]){
 const lines=cuts.map((id,n)=>{
   const k=which===-1?[0,1,2,0,3,1][n]:which
   const item=rows.find(r=>r.id===id).tests[k]
   const heading=hairStyles[id][0]+' · '+conditions[k]
   const pics=['目标','预设','反推'].map((alt,i)=>{
     const file=[id,k,i].join('-')+'.webp'
     const caption=i===0?heading:i===2&&!item.fit?'保留预设':''
     return '<figure class="'+(id===15||id===7?'short':'long')+'"><img src="'+file+'" alt="'+alt+'">'+
        (caption?'<figcaption>'+caption+'</figcaption>':'')+'</figure>'
   })
   return pics.join('')
 })
 const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>相形 · 耳侧发束</title>
   <style>*{box-sizing:border-box;margin:0}
   body{font-family:"Noto Sans CJK SC",sans-serif;background:#fff;color:#1a2428}
   main{display:grid;grid-template-columns:repeat(3,1fr);gap:3px}
   h2{font-size:23px;letter-spacing:.02em;line-height:69px;text-align:center;font-weight:600}
   h2:last-of-type{color:#0f695f;background:#eef7f4}h2:not(:last-of-type){background:#f4f5f5}
   figure{overflow:hidden;position:relative;background:#eae9e3;height:260px}
   img{position:absolute;left:50%;top:50%;width:158%;transform:translate(-50%,-40%)}
   .short img{width:115%;transform:translate(-50%,-48%)}
   figcaption{position:absolute;bottom:9px;left:10px;padding:7px 13px;border-radius:7px;background:#fffe;color:#263434;font-size:16px;font-weight:500}
   </style><main><h2>输入图像</h2><h2>原发型预设</h2><h2>按图调整耳侧发束</h2>`+lines.join('')+'</main></html>'
 const dest=root+(which===-1?'ears':'ears-'+which)
 fs.writeFileSync(dest+'.html',html)
 await run(dest+'.html',async(page,ctx,errors)=>{
   await page.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())))
   assert.equal(errors.length,0)
   await page.screenshot({path:dest+'.jpg',quality:95,fullPage:true})
   if(which===-1){
     await page.addStyleTag({content:'body{zoom:.57}'})
     await page.setViewportSize({width:768,height:939})
     await page.screenshot({path:root+'small.jpg',quality:95,fullPage:false})
   }
 },{width:1348,height:1610,offline:true})
}
console.log('Rendered all 24 synthetic ear comparisons in',root)
