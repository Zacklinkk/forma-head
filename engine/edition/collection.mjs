// Same-view board from genuine WebGL captures. No background segmentation,
// camera adjustments, masks or image scaling between the two volumes.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium}from 'playwright'
import {liftFor}from '../../src/lib/groom-levels.js'
import {hairStyles}from '../../src/lib/groom-styles.js'
const root='qa/v76/'
const members=[
 [7,'left','耳上留量'],[15,'face','内收短卷'],[18,'left','发梢外翘'],
 [8,'left','披肩层次'],[10,'face','错开波峰'],[16,'back','后侧长卷'],
 [9,'side','尾束抛落'],[11,'oblique','枕下收束'],[17,'left','额前碎发']
]
assert.deepEqual(members.map(a=>a[0]).sort((a,b)=>a-b),hairStyles.flatMap((q,i)=>q[1].cutStyle>=2?[i]:[]))
const photo=(i,d,high)=>{
 const title=high?'丰盈':'自然'
 const dir='salon'+(high?'-high':'')
 const u=fs.readFileSync(root+dir+'/hair'+i+'-'+d+'.webp').toString('base64')
 return '<div><img alt="'+title+'" src="data:image/webp;base64,'+u+'"><label>'+title+'</label></div>'
}
const rows=JSON.parse(fs.readFileSync(root+'volume.json'))
const range=(id,key)=>rows.find(r=>r.id===id&&r.head===key)
const items=members.map(([i,d,note],j)=>{
 const delta=['top','side','rear'].map(k=>(range(i,'high')[k][1]-range(i,'normal')[k][1]).toFixed(1))
 return '<article><h2><b>0'+(j+1)+'</b>'+hairStyles[i][0]+'<em>'+note+'</em></h2><div class="shots">'+photo(i,d,false)+photo(i,d,true)+'</div>'+
 '<div class="list">'+['发顶','单侧','后脑'].map((v,n)=>'<span>'+v+'　<strong>+'+delta[n]+'</strong></span>').join('')+'</div></article>'
}).join('')
const doc=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#faf9f6;color:#172628;padding:39px 56px 34px;font:18px/1.5 "Noto Sans CJK SC",sans-serif}
header,footer,h2,.list{display:flex;align-items:center}
header{border-bottom:1px solid #b7c8c4;padding-bottom:23px}
h1{font-size:43px;letter-spacing:-1px;font-weight:600}
header p{font-size:21px;color:#4f6764;margin-left:34px;letter-spacing:1px}
aside{margin-left:auto;color:#316760;font:600 18px Arial;letter-spacing:3px}
main{display:grid;grid-template-columns:repeat(3,1fr);column-gap:30px;row-gap:9px}
h2{line-height:1.48;gap:15px;font-size:25px;font-weight:600;padding:18px 0 13px}
h2 b{font:600 18px Arial;letter-spacing:1px;color:#218174}
h2 em{margin-left:auto;color:#516c67;font:400 18px "Noto Sans CJK SC"}
.shots{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;border-radius:12px;overflow:hidden}
.shots div{position:relative}
label{position:absolute;bottom:9px;left:10px;color:white;background:#233541b8;font-size:15px;padding:3px 9px;border-radius:6px}
.shots div+div label{background:#145e58e6}
img{display:block;width:100%;aspect-ratio:540/604}
.list{font-variant-numeric:tabular-nums;padding:10px 4px 15px;justify-content:space-between;color:#445c5b;border-bottom:1px solid #c9d3d0;font-size:17px}
strong{color:#146f67;font-weight:600}
footer{font-size:17px;color:#4a615f;justify-content:space-between;margin-top:18px}
</style>
<header><h1>九款女士发型</h1><p>同一头型　/　自然 0　与　丰盈 ＋${Math.round(liftFor('high').bulk*100)}</p><aside>FORMA　/　HAIR STUDIO　7.6</aside></header>
<main>${items}</main>
<footer><div>各组相机与光照固定。数字为发束外缘第 99 百分位相对自然档的位移，单位为模型毫米。</div><span>在「发型 → 发型轮廓」打开「三档同看」</span></footer>`
let executablePath='runtime/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
if(!fs.existsSync(executablePath))executablePath=process.env.CHROME
const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage']})
try{
 const p=await browser.newPage({viewport:{width:1620,height:720},deviceScaleFactor:1.74})
 await p.setContent(doc)
 const n=await p.evaluate(async()=>{
   await Promise.all([...document.images].map(i=>i.decode()));await document.fonts.ready
   return [...document.images].filter(i=>i.naturalWidth===540&&i.naturalHeight===604).length
 })
 assert.equal(n,18)
 fs.mkdirSync('deliver',{recursive:true})
 const path=process.env.BOARD||'deliver/Forma-v7.6-女士九款.jpg'
 await p.screenshot({path,type:'jpeg',quality:94,fullPage:true})
 console.log(path,fs.statSync(path).size,'bytes')
}finally{await browser.close()}

