// One preselected triptych per cut plus five sheets covering every row.
// Labels refer to the actual controls, not to the person's anatomy.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'
const root='qa/turns/fall/'
const {groups,summary}=JSON.parse(fs.readFileSync(root+'results.json'))
const order=[7,18,8,10,16]
const names=['前发放低','前发抬高','额角后移','两侧垂落','保持原样']
const conditions=[1,2,0,3,4]
const metric=v=>v==null?'未测得':v.toFixed(2)
assert.equal(summary.all.n,25)
for(const which of [-1,0,1,2,3,4]){
 const tiles=order.map((id,i)=>{
   const j=which===-1?conditions[i]:which
   const r=groups.find(v=>v.id===id).rows[j]
   const style=hairStyles[id][0]
   const label='<aside><b>'+style+'</b><small>'+names[j]+'</small><div>'+metric(r.before)+' → '+metric(r.after)+'</div></aside>'
   const pics=['输入','原预设','自动调整'].map((alt,k)=>{
     const file=[id,j,k].join('-')+'.png'
     return '<figure><img src="'+file+'" alt="'+style+alt+'"></figure>'
   })
   return label+pics.join('')
 }).join('')
 const dest=root+(which<0?'forelocks':'all-'+which)
 const source=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>相形 · 前发弧度</title>
 <style>
 *{margin:0;box-sizing:border-box}
 body{background:#fff;color:#182327;font-family:"Noto Sans CJK SC",sans-serif}
 main{display:grid;grid-template-columns:206px repeat(3,1fr);gap:3px}
 header,footer{padding:24px 28px}header{display:flex;align-items:baseline;justify-content:space-between}
 h1{font-size:35px;font-weight:620}p,footer{font-size:19px;color:#4c606b}
 h2{background:#eef1f3;text-align:center;font-size:23px;line-height:61px;font-weight:600}
 h2:last-of-type{background:#e6f3ee;color:#03654f}
 figure,aside{position:relative;height:257px;overflow:hidden;background:#f4f6f7}
 aside{display:flex;gap:4px;flex-direction:column;justify-content:center;padding-left:26px;font-size:24px}
 small{color:#536572;font-size:20px}aside div{margin-top:15px;font-size:20px;font-variant-numeric:tabular-nums;color:#0a6758}
 img{position:absolute;left:50%;top:50%;width:123%;transform:translate(-50%,-30%)}
 </style>
 <header><h1>从照片反推前发弧度</h1><p>相形 Forma　/　合成图回测</p></header>
 <main><h2>发型与误差</h2><h2>输入图像</h2><h2>原发型预设</h2><h2>自动调整后</h2>${tiles}</main>
 <footer>每行使用同一头模与发型。左侧数字是调整前后四段前发边界的平均绝对误差。瞳距归一为 63.24，数值越小越接近输入。</footer></html>`
 fs.writeFileSync(dest+'.html',source)
 await run(dest+'.html',async(page,ctx,errors)=>{
   await page.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(im=>im.decode()))
   })
   assert.equal(errors.length,0)
   assert.equal(await page.locator('img').count(),15)
   await page.screenshot({path:dest+'.jpg',quality:95,fullPage:true})
   if(which===-1){
     await page.addStyleTag({content:'body{zoom:.55}'})
     await page.setViewportSize({width:816,height:856})
     await page.screenshot({path:root+'small.jpg',quality:95,fullPage:false})
   }
 },{width:1480,height:1515,offline:true})
}
console.log('Rendered 25 synthetic forehead comparisons')
