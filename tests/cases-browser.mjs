import {run}from'./driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
const file=process.env.LAB||'build/v75/lab1.html',N=process.env.NAME||'lab1'
const path='qa/v75/'+N
fs.mkdirSync(path,{recursive:true})
const inspect={}
await run(file,async(p,ctx,errors)=>{
 p.setDefaultTimeout(370000)
 const ready=()=>p.waitForFunction(()=>window.formaReady||document.querySelector('#loading p'))
 const stable=async()=>{
   if(errors.length)throw Error(errors[0])
   await p.waitForFunction(()=>!document.querySelector('[aria-busy=true]'))
   await p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(res)))))
 }
 await ready()
 assert.ok(await p.evaluate(()=>!!window.formaReady),await p.locator('#loading').textContent())
 const b=k=>p.locator('[data-cb="'+k+'"]')
 const press=async k=>{await b(k).click();await stable()}
 const shot=async k=>{
   await stable()
   await p.screenshot({path:path+'/'+k+'.png'})
   inspect[k]=await p.evaluate(()=>({
      studio:document.body.classList.contains('cb-lab'),name:document.querySelector('#cb-label b')?.textContent,
      width:innerWidth,height:innerHeight,
      cuts:[...document.querySelectorAll('#cb-bar,.cb-pane,#cb-roll,#cb-orbit,.cb-slider,.cb-file,#cb-label')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className),
      glare:[...document.querySelectorAll('[aria-pressed=true][data-cb]')].map(e=>e.dataset.cb),forms:document.querySelectorAll('dialog[open]').length
   }))
   console.log(k,JSON.stringify(inspect[k]));fs.writeFileSync(path+'/report.json',JSON.stringify(inspect,null,2))
 }
 await shot('desktop')
 if(await b('multi').isVisible()){
   for(const version of ['single','multi','sub']){
    await press(version);await shot('v-'+version)
    assert.equal(await b(version).getAttribute('aria-pressed'),'true')
   }
 }
 await press('clay');await shot('clay-R3')
 assert.ok(await b('glasses').isDisabled())
 if(await b('multi').isVisible()){
    await press('multi')
    assert.equal(await b('clay').getAttribute('aria-pressed'),'true')
    await shot('clay-multi-R3');await press('sub')
 }
 await press('skin')
 assert.ok(!await b('glasses').isDisabled())
 await press('image4');await shot('profile')
 if(await b('multi').isVisible()){
   await press('multi');await shot('profile-auto')
   assert.equal(await b('pose2').getAttribute('aria-pressed'),'true')
   await press('sub')
 }
 await p.locator('#cb-photo').click();await p.locator('.cb-gallery img').waitFor()
 await p.keyboard.press('Escape')
 await press('person0')
 await shot('mono')
 await press('clay');await shot('clay')
 const c=p.locator('[data-adjust="crown"]')
 const init=await c.inputValue()
 await c.fill('0.34')
 await c.dispatchEvent('change');await stable()
 assert.ok(Math.abs(Number(await c.inputValue())-.34)<.007)
 await press('skin')
 if(await b('single').isVisible()){
   await press('single')
   assert.notEqual(Number(await c.inputValue()),.34)
   await press('multi')
   await press('sub')
   assert.equal(Number(await c.inputValue()),.34)
 }
 await press('person1')
 await press('person0')
 assert.equal(Number(await c.inputValue()),.34)
 await press('reset')
 assert.equal(await c.inputValue(),init)
 await press('report');await shot('report')
 await p.locator('.cb-report .cb-close').click()
 await press('person2')
 await press('editor');await shot('editor')
 await press('return');await shot('back')
 const area=await p.locator('#model').boundingBox()
 await p.mouse.move(area.x+area.width*.38,area.y+area.height*.51);await p.mouse.down()
 await p.mouse.move(area.x+area.width*.58,area.y+area.height*.52,{steps:5});await p.mouse.up();await shot('drag')
 await press('center')
 if(process.env.EXPORT){
  for(const [id,f]of [['save','roundtrip.json'],['model','preview.glb']]){
    const down=p.waitForEvent('download')
    await press(id);await (await down).saveAs('build/v75/'+f)
  }
  const data=JSON.parse(fs.readFileSync('build/v75/roundtrip.json'))
  assert.ok(data.settings.character?.nodes?.length>12&&data.atlas?.length>10000)
  await press('editor')
  await p.locator('#choose').setInputFiles('build/v75/roundtrip.json')
  await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('已载入形态'),null,{timeout:125000})
  await shot('reloaded')
  await press('return')
 }
 await p.setViewportSize({width:390,height:844});await shot('mobile')
 if(await b('multi').isVisible()){
   const boxes=await p.locator('#cb-viewtools>.cb-switch').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right]}))
   assert.equal(boxes.length,3)
   assert.ok(boxes[0][1]<=boxes[1][0]+.5&&boxes[1][1]<=boxes[2][0]+.5)
 }
 await press('references');await shot('images')
 await press('image3');await press('sliders');await shot('controls')
 await press('sliders')
 await p.setViewportSize({width:1024,height:768});await shot('tablet')
 assert.equal(errors.length,0)
 console.log('verified',file)
},{width:1456,height:936,offline:true})
