import {run} from './driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const mobile=process.argv.includes('mobile'),file=process.argv[2]||'deliver/Forma-发束测量.html'
const out='qa/'+(process.env.TAG||'plook')+(mobile?'mobile':'')
fs.mkdirSync(out,{recursive:true})
await run(file,async(p,c,errors)=>{
 p.setDefaultTimeout(120000)
 await p.waitForFunction(()=>window.formaReady||document.getElementById('loading').textContent.includes('未能启动'))
 assert.ok(await p.evaluate(()=>window.formaReady))
 let wait=async()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
 const shot=async n=>{await wait();await p.screenshot({path:out+'/'+n+'.png'});console.log(n,await p.innerText('#strandTitle'),await p.innerText('#strandHint'))}
 await shot('start')
 const b=await p.locator('#model').boundingBox()
 await p.mouse.click(b.x+b.width*.60,b.y+b.height*.416)
 await shot('picked')
 await p.locator('#strandRead').click()
 await shot('measure')
 await p.locator('#strandFold').click()
 assert.ok(await p.isVisible('#strandCompare'))
 await p.locator('#strandCompare').click()
 const adjust=async(k,x)=>p.evaluate(([key,v])=>{
    const slider=document.getElementById('param-'+key)
    slider.value=v;for(const s of ['input','change'])slider.dispatchEvent(new Event(s,{bubbles:true}))
    slider.scrollIntoView({block:'center'})
 },[k,x])
 await adjust('topCrop',.89);await adjust('whorlTwist',-.98)
 await shot('changed')
 await p.locator('#strandRead').click()
 await shot('values')
 assert.deepEqual(errors,[])
},{width:mobile?390:1324,height:mobile?844:818,offline:file.endsWith('.html')})
