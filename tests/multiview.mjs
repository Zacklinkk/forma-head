import {run}from'./driver.mjs'
import fs from'node:fs'
import assert from'node:assert/strict'
const out='qa/'+(process.env.MULTI||'multi71')+'/'
const mobile=process.argv.includes('mobile')
const file=process.argv[2]||'build/batch71.html'
fs.mkdirSync(out,{recursive:true})
const data=[]
await run(file,async(page,context,errors)=>{
 page.setDefaultTimeout(200000)
 await page.waitForFunction(()=>window.formaReady)
 const photo=k=>page.locator('[data-photo="'+k+'"]').first()
 const idle=async()=>{
  await page.waitForFunction(()=>!document.querySelector('.ph-busy'))
  if(await page.locator('#ph-error').isVisible())throw Error(await page.innerText('#ph-error'))
 }
 const log=async tag=>{
  await idle()
  const item=await page.evaluate(()=>({
   shots:[...document.querySelectorAll('#ph-views .ph-chosen, #ph-views .ph-card')].map(x=>x.innerText),
   tabs:document.querySelectorAll('#ph-tabs button').length,
   summary:document.getElementById('ph-batch-status').textContent,
   stats:document.querySelector('.ph-res')?.innerText,
   angle:document.querySelector('#ph-angle').textContent,
   model:document.querySelector('#ph-model').dataset.frame,
   head:{...document.querySelector('#ph-head').dataset},
   overflow:[...document.querySelectorAll('#ph-control,.ph-card,.ph-options,.ph-views')].some(o=>o.scrollWidth>o.clientWidth+2),
   requests:performance.getEntriesByType('resource').filter(x=>/^https?:/.test(x.name)).length
  }))
  item.name=tag
  console.log(tag,JSON.stringify(item))
  data.push(item)
  await page.screenshot({path:out+tag+'.png'})
  assert.equal(item.overflow,false)
  assert.equal(item.requests,0)
  return item
 }
 await page.evaluate(()=>{
  const live=document.querySelector('[data-act="flag:live"]')
  if(live?.classList.contains('active'))live.click()
  if(!document.getElementById('photoWorkspace'))document.querySelector('[data-act=fitPhoto]').click()
 })
 await photo('example').click()
 await page.waitForFunction(()=>document.querySelector('#ph-model').dataset.frame||!document.getElementById('ph-error').hidden)
 await idle()
 await page.locator('#ph-batch summary').click()
 await photo('estimates').click()
 await page.waitForFunction(()=>document.getElementById('ph-batch-status').textContent||!document.getElementById('ph-error').hidden)
 const example=await log('inferred')
 assert.equal(example.tabs,3)
 assert.equal(example.shots.filter(s=>s.includes('推测')).length,2)
 await photo('view:2').click();await idle()
 await log('tilt')
 await photo('clear').click();await idle()
 await photo('front').click({noWaitAfter:true}).catch(()=>{})
 await page.setInputFiles('#ph-file',['qa/turn/045.png','qa/turn/315.png','qa/turn/000.png','qa/turn/075.png'])
 await page.waitForFunction(()=>document.getElementById('ph-batch-status').textContent||!document.getElementById('ph-error').hidden)
 const multi=await log('photos')
 assert.equal(multi.tabs,3)
 assert.equal(multi.shots.filter(s=>s.includes('推测')).length,0)
 await photo('view:1').click();await idle()
 const oblique=await log('left')
 assert.ok(Math.abs(parseFloat(oblique.angle))>18)
 assert.ok(+oblique.head.samples>60)
 await photo('view:2').click();await idle()
 const other=await log('right')
 assert.ok(parseFloat(other.angle)*parseFloat(oblique.angle)<0)
 await photo('view:1').click();await idle()
 await page.locator('#ph-views [data-photo="remove:1"]').click()
 await idle()
 assert.equal((await log('removed')).tabs,2)
 await photo('apply').click()
 await page.waitForFunction(()=>!document.querySelector('#photoWorkspace'))
 await page.locator('[data-act="save"]').first().waitFor()
 const pair=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>document.querySelector('[data-act=save]').click())])
 await pair[0].saveAs(out+'result.json')
 const values=JSON.parse(fs.readFileSync(out+'result.json')).settings
 assert.ok(Object.values(values.values).every(Number.isFinite))
 assert.ok(!JSON.stringify(values).includes('base64'))
 assert.equal(errors.length,0)
 fs.writeFileSync(out+'report.json',JSON.stringify(data,null,2))
 console.log('MULTIVIEW PASS')
},{width:mobile?393:1370,height:mobile?832:897,offline:true})
