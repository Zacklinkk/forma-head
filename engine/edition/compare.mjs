/** Layout an index of aligned WebGL captures. The model images are used as-is. */
import fs from 'node:fs'
import {chromium} from 'playwright'
const read=k=>JSON.parse(fs.readFileSync('qa/v76/'+k+'.json'))
const index=read('salon').items
const ids=[7,8,9,10,11],latest=read('volume').filter(a=>a.head==='normal'),before=read('old-volume')
const item=(id,v,a)=>'<img alt="'+index[id].title+'" src="data:image/webp;base64,'+fs.readFileSync('qa/v76/'+v+'/hair'+id+'-'+a+'.webp').toString('base64')+'">'
const cards=(row,key)=>'<div class="row"><aside>'+row+'</aside>'+ids.map(key).join('')+'</div>'
const delta=(i,k)=>'＋'+(latest.find(v=>v.id===i)[k][1]-before.find(v=>v.id===i)[k][1]).toFixed(1)
const face=ids.map((i,j)=>[j===4?'left':'face','side'])
const doc=`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><style>
 *{box-sizing:border-box;margin:0}
 body{color:#1d2a32;background:#f9f8f4;font:18px 'Noto Sans CJK SC',sans-serif;padding:39px 46px 32px}
 header, footer{display:flex;justify-content:space-between;align-items:center}
 header{padding-bottom:21px;border-bottom:1px solid #ccd4d0}
 h1{letter-spacing:.02em;font-size:32px;font-weight:600}header span{color:#47655e;letter-spacing:2.4px;font:600 18px Arial}
 .row{display:grid;grid-template-columns:110px repeat(5,1fr);gap:10px;align-items:center;margin-bottom:10px;text-align:center}
 .row img{width:100%;border-radius:6px;display:block}
 aside{font-weight:400;font-size:16px;text-align:left;color:#597070}
 aside b{display:block;font-size:25px;font-weight:500;color:#465353;font-family:Arial;margin-bottom:4px}
 aside b.new{color:#006f62} aside small{display:inline-block;border-radius:3px;background:#d7ede6;color:#016659;padding:3px 8px;margin-bottom:10px;font-size:14px}
 strong{font-weight:500;font-size:20px;display:block;padding:16px 0 7px}
 .note{display:flex;justify-content:center;column-gap:14px;font-size:15px;align-items:center;color:#48625f}
 .note b{color:#016659;font:600 17px Arial}
 .row+.row{margin-top:4px}
 footer{color:#63726e;font-size:14px;margin-top:19px;border-top:1px solid #ccd4d0;padding-top:19px}
 </style><body><header><h1>女士发型　·　蓬松度对照</h1><span>FORMA　/　HAIR STUDIO　 7.6</span></header>`+
 cards('同一头模',i=>'<strong>'+index[i].title+'</strong>')+
 cards('<b>7.5</b>原版', (i,j)=>item(i,'oldSalon',face[j][0]))+
 cards('<small>新版</small><b class="new">7.6</b>正面或斜侧',(i,j)=>item(i,'salon',face[j][0]))+
 cards('<b class="new">7.6</b>侧面',(i,j)=>item(i,'salon',face[j][1]))+
 cards('轮廓变化',i=>'<div class="note">发顶 <b>'+delta(i,'top')+'</b> 单侧 <b>'+delta(i,'side')+'</b></div>')+
 '<footer><p>上两排逐列使用相同相机和灯光。低束马尾以斜侧展示，其余为正面。</p><p>数值为发束外缘第 99 百分位相对 7.5 的位移，单位为模型毫米。</p></footer></body></html>'
let executablePath='runtime/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
if(!fs.existsSync(executablePath))executablePath=process.env.CHROME
const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage']})
try{
 const p=await browser.newPage({viewport:{width:1480,height:480},deviceScaleFactor:1.25})
 await p.setContent(doc)
 await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));await document.fonts.ready})
 fs.mkdirSync('deliver',{recursive:true})
 await p.screenshot({path:'deliver/Forma-v7.6-女士新旧对照.jpg',type:'jpeg',quality:94,fullPage:true})
}finally{await browser.close()}
