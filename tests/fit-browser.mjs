import {run}from'./driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
import {gunzipSync}from'node:zlib'
import {hydrate,project}from'../src/photo/model.js'
const file=process.argv[2]||'build/fit5.html'
const mob=process.argv.includes('mob'),remote=process.argv.includes('site')
const tag=process.env.FIT||'fit5'+(mob?'mob':remote?'site':'')
const root='qa/'+tag
fs.mkdirSync(root,{recursive:true})
const record={test:file,steps:{}}
await run(file,async(page,ctx,errors)=>{
 page.setDefaultTimeout(155000)
 await page.waitForFunction(()=>window.formaReady,null,{timeout:155000})
 const act=k=>page.evaluate(k=>document.querySelector('[data-act="'+k+'"]').click(),k)
 const get=k=>page.evaluate(k=>+document.getElementById('param-'+k).value,k)
 const button=k=>page.locator('[data-photo="'+k+'"]')
 const click=k=>button(k).click()
 const busy=async()=>{
  await page.waitForFunction(()=>!document.querySelector('.ph-busy'))
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  if(await page.locator('#ph-error').isVisible())throw Error('Dialog error '+await page.innerText('#ph-error'))
 }
 const shot=async name=>{
   await busy()
   await page.screenshot({path:root+'/'+name+'.png'})
   record.steps[name]=await page.evaluate(()=>({
    active:document.getElementById('ph-kind')?.textContent,
    stats:document.querySelector('.ph-res')?.textContent,angle:document.getElementById('ph-angle')?.textContent,
    changes:document.querySelectorAll('.ph-values>div').length,
    cropped:[...document.querySelectorAll('.ph-content,.ph-views,.ph-cell,.ph-options,#ph-control,.ph-card')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className),
    status:document.getElementById('ph-tip')?.textContent
   }))
   console.log(name,JSON.stringify(record.steps[name]))
 }
 const pick=async(n,file)=>{
   const chooser=page.waitForEvent('filechooser');await click('pick:'+n)
   await (await chooser).setFiles(file)
   await busy()
 }
 const finish=async k=>{
   await click(k)
   await page.waitForFunction(()=>!document.querySelector('#photoWorkspace'))
 }
 if((await page.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await act('flag:live')
 const original=await get('alar')
 await act('fitPhoto')
 await shot('empty')
 if(remote)await pick(0,'source/head/reference.jpg')
 else await click('example')
 await page.waitForFunction(()=>!document.querySelector('#ph-stats').hidden||!document.querySelector('#ph-error').hidden)
 await shot('fit')
 assert.ok(record.steps.fit.changes>8)
 const val=await page.locator('.ph-res').textContent()
 assert.ok(+val.split(' ')[0]>+val.split(' ')[2])
 await click('lines')
 await click('specs')
 await page.locator('[data-id="4"]').check()
 await shot('overlay')
 if(process.env.VERIFY){
   await click('verify');await shot('verify')
   let values=await page.locator('.ph-verification tbody tr').allTextContents()
   assert.equal(values.length,5)
   record.verification=values;console.log('measured',values)
 }
 await page.evaluate(()=>{const s=document.querySelector('#ph-strength');s.value=65;s.dispatchEvent(new Event('input',{bubbles:true}))})
 await busy()
 assert.equal(await page.innerText('#ph-current'),'65%')
 if(!mob&&!remote){
  await click('reset')
  const source=await page.locator('#ph-src').boundingBox()
  const d=JSON.parse(fs.readFileSync('build/detector/detected.json'))['source/head/reference.jpg']
  const s=Math.min(source.width/d.w,source.height/d.h)
  const [x,y]=[source.x+source.width/2+s*(d.points[1][0]-d.w/2),source.y+source.height/2+s*(d.points[1][1]-d.h/2)]
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-6,y-11,{steps:5});await page.mouse.up()
  await busy()
  assert.equal(await button('undo').isEnabled(),true)
  await click('undo');await busy()
  await page.locator('#ph-bias').check();await busy()
  await pick(1,'qa/calibration4/slim36.png')
  await shot('multi')
  await pick(3,'qa/turn/090.png')
  assert.equal(await button('apply').isDisabled(),true)
  let model=hydrate(JSON.parse(gunzipSync(fs.readFileSync('build/photo.bin'))))
  const ids=Array.from({length:10},(_,i)=>i+478)
  const xy=project(model,model.P,[0,0,0,0,Math.PI/2,0],{ids,profile:true,distance:model.D})
  let box=await page.locator('#ph-src').boundingBox()
  for(const id of ids){
    await page.mouse.click(box.x+box.width*.46+xy[id*2]*box.width/318,box.y+box.height*.50+xy[id*2+1]*box.width/318)
  }
  await shot('profile')
  assert.equal(await button('apply').isEnabled(),true)
  await click('remove:3');await busy();await click('remove:1');await busy()
  await page.locator('#ph-bias').uncheck();await busy()
 }
 await click('zero')
 assert.equal(await button('apply').isDisabled(),true)
 await click('zero')
 await finish('apply')
 const changed=await get('alar')
 assert.notEqual(changed,original)
 await shot('applied')
 const [fileEvent]=await Promise.all([page.waitForEvent('download'),act('save')])
 const saved=JSON.parse(fs.readFileSync(await fileEvent.path()))
 assert.ok(JSON.stringify(saved).length<15000&&!/reference\.jpg|faceLandmarks|data:image|ph-/.test(JSON.stringify(saved)))
 assert.equal(saved.settings.values.bridge,1)
 assert.equal(saved.settings.values.tip,.4)
 fs.writeFileSync(root+'/settings.json',JSON.stringify(saved,null,2))
 await act('undo');assert.equal(await get('alar'),original)
 await act('fitPhoto')
 await shot('reopen')
 assert.equal(await page.locator('#ph-empty').isVisible(),true)
 if(!remote&&!mob){
  await click('example');await busy()
  await click('clear');await busy()
  assert.ok(await page.locator('#ph-empty').isVisible())
 }
 await finish('cancel');assert.equal(await get('alar'),original)
 const req=await page.evaluate(()=>performance.getEntriesByType('resource').filter(a=>/^https?:/.test(a.name)).length)
 if(!remote)assert.equal(req,0)
 assert.equal(errors.length,0)
 Object.assign(record,{original,changed,errors,req})
 fs.writeFileSync(root+'/report.json',JSON.stringify(record,null,2))
 console.log('PASS',original,changed,errors,req)
},{width:mob?393:1438,height:mob?849:898,offline:!remote})

