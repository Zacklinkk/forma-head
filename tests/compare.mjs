import {run} from './driver.mjs'
import fs from 'node:fs'
const metrics=JSON.parse(fs.readFileSync('build/metrics.json','utf8'))
const p=Object.keys(metrics).slice(0,3)
const names=['参考图','修改前','当前模型']
const captions=['用户提供的正面图','早期发型和偏窄下颌','分层发丝和重新配准的颌面']
const W=462,H=618,eye=318,D=119
function panel(key,i){
 const a=metrics[key],s=D/a.eyeDistance,center=a.eyeCenter,x=W/2-center[0]*s,y=eye-center[1]*s
 let mime=key.endsWith('.png')?'image/png':'image/jpeg'
 let url='data:'+mime+';base64,'+fs.readFileSync(key).toString('base64')
 const vs=a.atHeight['72']
 let err=100*(vs/metrics[p[0]].atHeight['72']-1)
 let r=i===0?'宽度基准':('相对宽度 '+(err>=0?'+':'')+err.toFixed(1)+'%')
 return `<article><div class="crop" style="width:${W}px;height:${H}px"><img style="position:absolute;transform-origin:0 0;transform:translate(${x}px,${y}px) scale(${s});" src="${url}"></div>
 <span class="title"><b>${names[i]}</b><em>${r}</em></span><small>${captions[i]}</small></article>`
}
const html=`<!doctype html><meta charset="utf-8"><title>眼距对齐的正面比较</title>
<style>*{box-sizing:border-box}body{margin:0;color:#191e2c;background:#f3f5f8;font:17px "Noto Sans CJK SC",sans-serif;padding:26px 35px}h1{font-weight:670;font-size:27px;line-height:43px;letter-spacing:.04em;margin:0 0 23px}h1 i{font-family:Arial,sans-serif;letter-spacing:-.05em;color:#354ee9;margin-right:20px;font-size:33px;font-style:normal}main{display:flex;gap:20px}article{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 4px #3247660f}.crop{overflow:hidden;position:relative;background:#d2d9e2}.title{display:flex;justify-content:space-between;align-items:center;padding:15px 22px 5px}b{font-size:22px}em{font-size:16px;background:#f0f2fa;border-radius:7px;padding:4px 10px;color:#495267;font-style:normal}article:last-child em{background:#eef1ff;color:#2842d3}small{display:block;padding:0 22px 20px;color:#5d6579;font-size:16px}footer{font-size:16px;color:#606a7f;padding:21px 0;line-height:1.6}footer b{font-size:16px;color:#323a4e}</style>
<h1><i>Forma</i>发型与下半脸轮廓</h1>
<main>${p.map(panel).join('')}</main><footer><b>读图方法　</b>以双眼瞳距统一缩放，在眼睛至下巴垂直距离的 72% 处比较面部宽度。数值来自正面二维标志点估计，仅用于检查外形。</footer>`
fs.mkdirSync('build/proof',{recursive:true})
fs.writeFileSync('build/proof/index.html',html)
await run('build/proof',async(page)=>{
 await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())))
 await page.screenshot({path:'deliver/Compare.png'})
},{width:1496,height:872})
