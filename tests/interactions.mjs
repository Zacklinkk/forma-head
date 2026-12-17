import {run}from'./driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const base=process.argv[2]||'deliver/Forma.html'
const name=process.argv[3]||'v4'
const mobile=process.argv.includes('mobile')
await run(base,async(page,ctx,errors)=>{
 page.setDefaultTimeout(180000)
 await page.waitForFunction(()=>window.formaReady,null,{timeout:180000})
 const act=async k=>page.evaluate(k=>{
   const el=document.querySelector('[data-act="'+k+'"]')
   if(!el)throw Error('Missing '+k)
   el.click()
 },k)
 const set=(k,n)=>page.evaluate(([k,n])=>{
    const v=document.getElementById('param-'+k)
    if(!v)throw Error('No slider for '+k)
    v.value=n
    for(let t of ['input','change'])v.dispatchEvent(new Event(t,{bubbles:true}))
    return Number(v.value)
 },[k,n])
 const shot=async id=>{await page.waitForTimeout(260);await page.screenshot({path:'qa/'+name+'-'+id+'.png'})}
 const get=async k=>+await page.locator('#param-'+k).inputValue()
 const wait=async()=>{await page.waitForFunction(()=>!document.getElementById('pinLabel').textContent.includes('正在梳理'));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))}
 if((await page.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await act('flag:live')
 const start=await get('alar')
 await act('page:4')
 await shot('mouth')
 const report={}
 for(const k of ['mouthWidth','upperLip','lowerLip','upperDepth','lowerDepth','cornerDepth'])report[k]=await set(k,.17)
 await act('tune:1')
 assert.equal(await get('lowerLip'),.17)
 assert.equal(await set('lowerLip',.197),.197)
 await act('tune:2');assert.equal(await set('mouthWidth',1.18),1.18)
 await act('undo')
 await act('page:8');await act('side:1')
 for(const k of ['lashLower','lashCurl','browThick','browDensity','lashWidth'])report[k]=await set(k,.24)
 await act('side:-1');assert.equal(await get('lashCurl'),0)
 await act('side:0');await act('page:0')
 await act('avatar:1');await wait()
 assert.equal(await get('feminine'),1)
 await shot('female')
 await act('tab:hair')
 for(const n of [6,7,9,8]){
  await act('groom:'+n)
  await wait()
  if(n===9){await act('poseList');await act('pose:1');await shot('ponytail');await act('front')}
 }
 await act('tab:shape');await act('avatar:0');await wait()
 assert.equal(await get('alar'),start)
 await act('page:4');assert.equal(await get('lowerLip'),.197)
 await act('tab:act')
 for(const n of [1,2,5]){await act('expression:'+n);await page.waitForTimeout(950);await wait()}
 await shot('happy')
 await act('tab:shape');await act('page:0')
 await act('basis:3')
 await act('front');await wait(); await shot('home')
 const req=await page.evaluate(()=>performance.getEntriesByType('resource').filter(a=>/^https?:/.test(a.name)).length)
 assert.equal(req,0);assert.equal(errors.length,0)
 console.log('offline interactions pass',report)
 fs.writeFileSync('qa/'+name+'-test.json',JSON.stringify({report,req,errors,ok:true},null,2))
},mobile?{width:402,height:847,offline:true}:{width:1378,height:868,offline:true})

