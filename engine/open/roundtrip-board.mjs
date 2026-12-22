// Compose unretouched preview screenshots and the synthetic input on
// one display. The same crop and display scale are used for both versions.
import fs from 'node:fs'
import {run} from '../../tests/driver.mjs'
const dir='qa/roundtrip'
const summary=JSON.parse(fs.readFileSync(dir+'/summary.json'))
const names=['example','studio','round','long','boy','broad','slim','soft','thin','strong','angular','smile']
const ruler=v=>v.toFixed(2)
for(const many of [false,true]){
  const pages=many?names:['example']
  const size=many?1:1.32,w=many?440:566,h=many?381:568
  const portraits=pages.map(name=>{
    const row=summary.rows[name]
    return '<section>'+['bench','old','now'].map((part,i)=>{
      const actual=i?row[part]:null
      const info=actual?'下巴 '+ruler(actual.chin)+' 　眉宽 '+ruler(actual.brow):('合成样例　'+name)
      const label=i?i===1?'Forma 7.8':'Forma 7.9':'输入图像'
      const image=part+'/'+name+(i?'.png':'.jpg')
      // The fixture camera has an original pupil distance of 122 px.
      // Preview eyes are about 133 px apart. Align the eye centres.
      const scale=i?size:1.09*size
      const loc='left:'+Math.round(w/2-(i?865:411)*scale)+'px;top:'+Math.round(.36*h-(i?444:350)*scale)+'px;transform:scale('+scale+')'
      return '<article><h3>'+label+'</h3><div><img src="'+image+'" alt="" style="'+loc+'"></div><p>'+info+'</p></article>'
    }).join('')+'</section>'
  }).join('')
  const file=dir+'/board'+(many?'-all':'')
  const width=w*3+132
  const markup='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>相形 · 同图回测</title>'+
    '<style>*{box-sizing:border-box;margin:0}body{padding:34px 48px;background:#f6f7f8;color:#16202b;font:20px/1.5 "Noto Sans CJK SC",sans-serif}header,section{display:flex;align-items:center;justify-content:space-between}header{margin-bottom:15px;border-bottom:1px solid #d8e0e5;padding-bottom:19px}h1{font-size:1.75em;letter-spacing:-.03em}h3{font-size:1.03em;font-weight:600;margin-bottom:10px}div{width:'+w+'px;height:'+h+'px;overflow:hidden;position:relative;border-radius:12px;background:#e9ecf1}img{position:absolute;transform-origin:top left}span,footer{font-size:0.88em;color:#526677}b{margin-right:18px}p{font-size:1em;margin:11px 0 18px}article:last-child h3,article:last-child p{color:#03645c;font-weight:600}section{border-bottom:1px solid #d8e0e5;margin-bottom:18px}</style>'+
    '<header><h1>同一张照片，两次拟合</h1><span>相形 Forma　/　合成图回测</span></header>'+
    portraits+
    '<footer>数值为保存模型相对原始头模的均方根误差，单位为模型毫米。下巴按网格顶点计算，眉宽取双侧各六个截面。越小越接近。</footer></html>'
  fs.writeFileSync(file+'.html',markup)
  await run(file+'.html',async page=>{
    await page.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())))
    const height=await page.evaluate(()=>document.body.getBoundingClientRect().height)
    await page.setViewportSize({width,height:Math.ceil(height)})
    await page.screenshot({path:file+'.jpg',quality:96,fullPage:true,timeout:90000})
  },{width,height:600,offline:true})
}
