// Exercise the actual canvas hit test, closed-lip contact, re-fit and restore.
import {run}from './driver.mjs'
import {strict as assert}from 'node:assert'
import fs from 'node:fs'
const folder='qa/v75/'+(process.env.TEST||'detail')
fs.mkdirSync(folder,{recursive:true})
const site=process.env.SITE||'build/v75/web75L',qa=process.env.PUBLIC!=='1'
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(360000)
 await p.waitForFunction(()=>window.formaReady)
 const action=k=>p.evaluate(k=>document.querySelector('[data-act="'+k+'"]').click(),k)
 const hit=k=>p.locator('[data-photo="'+k+'"]').first().click()
 const ready=async()=>{
    await p.waitForFunction(()=>!document.querySelector('.ph-busy'))
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const msg=await p.locator('#ph-error').evaluate(el=>el.hidden?'':el.textContent)
    assert.equal(msg,'');assert.equal(errors.length,0)
 }
 await action('fitPhoto')
 const upload=p.waitForEvent('filechooser')
 await hit('front');await(await upload).setFiles('qa/v75/inputs/R2.jpeg')
 await p.locator('#ph-check summary').waitFor()
 await ready()
 const shot=async k=>{await p.screenshot({path:folder+'/'+k+'.png'});console.log(k)}
 await p.locator('#ph-check summary').click()
 const all=p.locator('#ph-check .ph-local[data-photo]')
 assert.equal(await all.count(),12)
 const cb=p.locator('#ph-src')
 const points=()=>cb.evaluate(e=>e.probe().points)
 const before=await p.locator('#ph-check').textContent()
 assert.ok(!/NaN|undefined/.test(before))
 await hit('local:7')
 await p.locator('[data-photo="local:7"]').scrollIntoViewIfNeeded()
 await shot('upper')
 if(qa){
   const up=(await points()).map(p=>p[0])
   assert.ok(up.includes(13)&&!up.includes(14))
 }
 await hit('local:8');await shot('lower')
 if(qa){
   const b=await cb.boundingBox(),arr=await points()
   const [id,x,y]=arr.find(z=>z[0]===14)
   assert.ok(x>=0&&x<b.width&&y>=0&&y<b.height&&!arr.some(q=>q[0]===13))
   const move=async(dx,dy)=>{
     await p.mouse.move(b.x+x,b.y+y)
     await p.mouse.down()
     await p.mouse.move(b.x+x+dx,b.y+y+dy,{steps:4})
     await p.mouse.up()
     await ready()
   }
   await move(0,25)
   const edits=await points()
   assert.ok(edits.find(v=>v[0]===14)[3],JSON.stringify(edits))
   assert.equal(edits.filter(v=>v[3]).length,1)
   await hit('local:7')
   assert.equal((await points()).filter(v=>v[3]).length,0)
   await hit('local:8')
   await shot('corrected')
   await hit('localClear');await ready()
   assert.ok(!/已调 /.test(await p.locator('#ph-check').textContent()))
   await shot('restored')
 }
 for(const i of [0,1,2,3,4,5,6,9,10,11]){
   await hit('local:'+i)
   if(qa){
     const b=await cb.boundingBox(),a=await points()
     assert.ok(a.length>=4&&a.every(([id,x,y])=>x>0&&x<b.width&&y>0&&y<b.height),JSON.stringify({i,b,a}))
   }
 }
 await hit('local:-1')
 await p.setViewportSize({width:390,height:844})
 await hit('local:1')
 await p.locator('[data-photo="local:0"]').scrollIntoViewIfNeeded()
 await shot('mobile')
 assert.ok(await p.locator('#ph-check').evaluate(e=>e.scrollWidth<=e.clientWidth+2))
 await hit('reset')
 if(qa)assert.equal((await points()).length,33)
 await hit('apply')
 await p.waitForFunction(()=>!document.querySelector('#photoWorkspace[open]'))
 console.log('Local feature checks passed',qa?'QA':'production')
},{width:1440,height:928,offline:site.endsWith('.html')})

