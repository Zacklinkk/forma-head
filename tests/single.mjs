import {run}from'./driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
const tags=process.env.OUT||'single5',root='qa/'+tags
const browser=process.argv[2]||'deliver/Forma-v5.html',file=process.argv[3]||'source/head/reference.jpg'
fs.mkdirSync(root,{recursive:true})
const dest=process.env.AVATAR||root+'/model'
const report={test:tags,source:file,output:dest}
await run(browser,async(page,ctx,errors)=>{
 page.setDefaultTimeout(250000)
 await page.waitForFunction(()=>window.formaReady,null,{timeout:210000})
 const act=k=>page.evaluate(k=>document.querySelector('[data-act="'+k+'"]').click(),k)
 const click=k=>page.evaluate(k=>{let b=document.querySelector('[data-photo="'+k+'"]');if(!b||b.disabled)throw Error(k+' unavailable');b.click()},k)
 const shot=async k=>{await redraw();await page.screenshot({path:root+'/'+k+'.png',timeout:180000});console.log('shot',k)}
 const redraw=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 const ready=async()=>{
  await page.waitForFunction(()=>!document.querySelector('.ph-busy'))
  if(await page.locator('#ph-error').isVisible())throw Error('Dialog '+await page.innerText('#ph-error'))
 }
 const download=async(k,path)=>{
   let [d]=await Promise.all([page.waitForEvent('download'),act(k)])
   await d.saveAs(path);console.log('saved',path,fs.statSync(path).size)
 }
 if((await page.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await act('flag:live')
 if(process.env.FEMALE){await act('avatar:1');await page.waitForFunction(()=>!document.getElementById('pinLabel').textContent.includes('正在梳理'))}
 if(!await page.locator('#photoWorkspace').count())await act('fitPhoto')
 if(process.env.WELCOME)await shot('welcome')
 await page.waitForSelector('#ph-file',{state:'attached'})
 await redraw()
 const start=Date.now()
 await page.evaluate(()=>{window.started=performance.now()})
 await page.setInputFiles('#ph-file',file)
 await page.waitForFunction(()=>!document.querySelector('#ph-stats').hidden||!document.querySelector('#ph-error').hidden)
 await ready()
 report.timeToSolveMs=Date.now()-start
 if(await page.isVisible('#ph-head'))report.initialHead=await page.locator('#ph-head').evaluate(e=>({...e.dataset}))
 report.localTiming=await page.locator('#ph-timing').getAttribute('data-ms').catch(()=>null)
 console.log('DETECTED',report.timeToSolveMs,report.localTiming)
 await page.waitForFunction(()=>!!document.getElementById('ph-model').dataset.frame)
 report.preview=await page.evaluate(()=>+document.getElementById('ph-model').dataset.frame-started)
 console.log('FRAME',report.preview)
 report.tasks=await page.evaluate(()=>Object.fromEntries(performance.getEntriesByType('mark').filter(q=>q.name.startsWith('forma:')).map(q=>[q.name,Math.round(q.startTime-started)])))
 console.log(report.tasks)
 if(process.env.TIMEONLY){fs.writeFileSync(root+'/report.json',JSON.stringify(report,null,2));return}
 if(process.env.DIRECT){
   const startExport=Date.now()
   let [d]=await Promise.all([page.waitForEvent('download'),click('download')])
   await d.saveAs(dest+'-direct.glb');report.download=Date.now()-startExport
   console.log('DIRECT',report.download,fs.statSync(dest+'-direct.glb').size)
   await ready()
 }
 if(!process.env.REST)await page.evaluate(()=>{const q=document.querySelector('.ph-reg[data-id="4"]');if(!q.checked)q.click()})
 await ready()
 if(!process.env.SKIPVERIFY){
  await click('verify');await ready()
  report.check=await page.locator('.ph-verification tbody tr').evaluateAll(rr=>rr.map(r=>[...r.children].map(t=>t.textContent)))
  assert.equal(report.check.length,5)
  if(await page.locator('#ph-head').isVisible()){
    report.head=await page.locator('#ph-head').evaluate(e=>({...e.dataset}))
    report.notes=await page.locator('.ph-verification .ph-tip').textContent()
    await click('lines')
    assert.match(await page.innerText('#ph-tip .ph-blue'),/渲染标点/)
    await shot('measured')
    await click('lines')
  }
  console.log('verification',JSON.stringify(report.check))
 }
 if(process.env.RETOUCH)await page.evaluate(()=>document.querySelector('[data-photo=retouch]')?.click())
 await ready()
 await click('marks')
 await shot('fit')
 await click('apply')
 await page.waitForFunction(()=>!document.querySelector('#photoWorkspace'))
 await redraw()
 await download('save',dest+'.json')
 await shot('applied')
 if(process.env.COMPLETE){
  await act('export');await download('project',dest+'-full.json')
 }
 if(!process.env.SKIPGLB){
  const get=(k,p)=>download(k,p)
  await act('export');await get('model',dest+'.glb')
  if(!process.env.SKIPPNG){await act('export');await get('png',dest+'.png')}
  assert.equal(fs.readFileSync(dest+'.glb').readUInt32LE(0),0x46546c67)
 }
 report.requests=await page.evaluate(()=>performance.getEntriesByType('resource').filter(a=>/^(https?):/.test(a.name)).length)
 report.errors=errors
 fs.writeFileSync(root+'/report.json',JSON.stringify(report,null,2))
 assert.equal(errors.length,0)
 assert.equal(report.requests,0)
 console.log('PASS')
},{width:1366,height:886,offline:true})
