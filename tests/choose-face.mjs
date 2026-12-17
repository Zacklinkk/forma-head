import {run}from'./driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
const site=process.env.SITE||'build/v75/picksite'
const root='qa/v75/'+(process.env.TEST||'picker')
const mob=!!process.env.MOBILE
fs.mkdirSync(root,{recursive:true})
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(225000)
 await p.waitForFunction(()=>window.formaReady)
 const act=k=>p.evaluate(k=>document.querySelector('[data-act="'+k+'"]').click(),k)
 if((await p.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await act('flag:live')
 await act('fitPhoto')
 const click=k=>p.locator('[data-photo="'+k+'"]').click()
 const wait=async()=>{
  await p.waitForFunction(()=>!document.querySelector('.ph-busy')&&!document.querySelector('.ph-pick-face'))
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 }
 const summary=()=>p.evaluate(()=>Object.fromEntries(['ph-kind','ph-angle','ph-tip','ph-stats','ph-status','ph-error'].map(k=>[k,document.getElementById(k)?.hidden?'':document.getElementById(k)?.textContent?.slice(0,94)])))
 const shot=async k=>{
   await wait()
   const s=await summary()
   console.log(k,JSON.stringify(s));await p.screenshot({path:root+'/'+k+'.png'})
   assert.ok(!s['ph-error']);assert.ok(s['ph-stats'])
 }
 const pick=async (k,item)=>{
   const event=p.waitForEvent('filechooser')
   await click(k);await (await event).setFiles(item)
 }
 await pick('front','qa/v75/inputs/R1.webp')
 await p.waitForFunction(()=>!document.querySelector('#ph-stats').hidden||!document.querySelector('#ph-error').hidden)
 await shot('R1')
 const before=(await summary())['ph-stats']
 await click('selectFace')
 await p.locator('.ph-pick-face canvas').waitFor()
 await p.screenshot({path:root+'/choose.png'})
 await p.locator('.ph-pick-face [data-stop]').click();await wait()
 assert.equal((await summary())['ph-stats'],before)
 await click('selectFace')
 const canvas=p.locator('.ph-pick-face canvas')
 await canvas.waitFor()
 const a=await canvas.boundingBox()
 assert.ok(a.width>110&&a.height>110)
 await p.mouse.move(a.x+.355*a.width,a.y+.184*a.height);await p.mouse.down()
 await p.mouse.move(a.x+.499*a.width,a.y+.286*a.height,{steps:6})
 await p.mouse.up()
 assert.equal(await p.locator('.ph-pick-face [aria-live]').textContent(),'自定义区域')
 await p.locator('.ph-pick-face [data-use]').click()
 await shot('reframed')
 for(const [key,name]of [['R2','R2.jpeg'],['R3','R3.jpg']]){
   await pick('pick:0','qa/v75/inputs/'+name);await shot(key)
   if(!mob){
    await p.locator('#ph-batch').evaluate(el=>el.open=true)
    await pick('grid','qa/v75/generated/'+key+'.png')
    await shot(key+'-grid')
    if(process.env.PROFILE){
     const switcher=p.locator('.ph-switch[data-photo="view:3"]')
     assert.equal(await switcher.count(),1)
     await switcher.click();await shot(key+'-profile')
     assert.match(await p.locator('#ph-tip').textContent(),/预标了 10 点/)
     if(key==='R3'){
       await click('estimateSide');await wait()
       assert.match(await p.locator('#ph-tip').textContent(),/1 \/ 10/)
       await click('estimateSide');await shot(key+'-retrace')
       assert.match(await p.locator('#ph-tip').textContent(),/预标了 10 点/)
       await pick('pick:3','build/v75/data/R3-img3.png')
       await wait();await click('estimateSide');await shot('lateral')
       assert.match(await p.locator('#ph-tip').textContent(),/预标了 10 点/)
     }
    }
   }
 }
 assert.equal(errors.length,0)
 await click('cancel')
 console.log('picker tested',site)
},{width:mob?390:1360,height:mob?844:912,offline:site.endsWith('.html')})
