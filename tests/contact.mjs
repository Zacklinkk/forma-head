import {run}from './driver.mjs'
import fs from 'node:fs'
const folder='qa/'+process.argv[2],names=process.argv.slice(3).filter(s=>s!=='.')
if(!names.length)names.push(...fs.readdirSync(folder).filter(s=>s.endsWith('.png')&&!s.startsWith('sheet')).sort().map(s=>s.replace('.png','')))
const w=+(process.env.TW||270),columns=+(process.env.COLS||4),labels=(process.env.LABELS||'').split('|')
const out=process.env.SHEET||folder+'/sheet.png'
const html=`<!doctype html><html><meta charset=utf-8><style>*{box-sizing:border-box}body{padding:0;margin:0;display:grid;grid-template-columns:repeat(${columns},${w}px);background:#dee5ef;font:600 14px Arial,"Noto Sans CJK SC",sans-serif}div{position:relative}img{width:100%;display:block}span{${process.env.HIDE==='1'?'display:none;':''}position:absolute;left:8px;bottom:8px;background:#ffffffeb;padding:5px 9px;border-radius:7px;color:#30364c;font-size:${Math.max(11,w*.044)}px}</style><body>${names.map((k,i)=>'<div><img src="./'+k+(fs.existsSync(folder+'/'+k+'.png')?'.png':fs.existsSync(folder+'/'+k+'.webp')?'.webp':'.jpg')+'"><span>'+(labels[i]||k)+'</span></div>').join('')}</body></html>`
const tmp=folder+'/qa-contact-'+process.pid+'.html'
fs.writeFileSync(tmp,html)
await run(tmp,async p=>{
 await p.waitForFunction(()=>Array.from(document.images).every(im=>im.naturalWidth))
 const height=await p.evaluate(()=>document.body.getBoundingClientRect().height)
 await p.setViewportSize({width:w*columns,height:Math.ceil(height)})
 await p.screenshot({path:out,fullPage:true})
 console.log(out)
},{width:w*columns,height:200,offline:true})
fs.unlinkSync(tmp)
