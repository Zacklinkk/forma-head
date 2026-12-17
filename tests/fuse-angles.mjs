import {run}from'./driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
const site=process.env.SITE||'build/v75/web75H'
const path='qa/v75/'+(process.env.TEST||'fuseH')
const selection=process.argv.slice(2)
const report={}
fs.mkdirSync(path,{recursive:true})
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(500000)
 await p.waitForFunction(()=>window.formaReady)
 const action=k=>p.evaluate(k=>document.querySelector('[data-act="'+k+'"]').click(),k)
 const click=k=>p.locator('[data-photo="'+k+'"]').first().click()
 const wait=async()=>{
    await p.waitForFunction(()=>!document.querySelector('.ph-busy'))
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))))
    const msg=await p.locator('#ph-error').evaluate(el=>el.hidden?'':el.textContent)
    if(msg)throw Error(msg)
    if(errors.length)throw Error(errors[0])
 }
 const pick=async(key,file)=>{
    const next=p.waitForEvent('filechooser')
    await click(key)
    await(await next).setFiles(file)
    await wait()
 }
 const shot=async tag=>{
    await wait()
    const stats=await p.evaluate(()=>({
      notice:document.querySelector('#ph-batch-status')?.textContent,details:document.querySelector('#ph-textureInfo')?.textContent,solve:document.querySelector('#ph-timing')?.textContent,marks:performance.getEntriesByType('mark').filter(t=>t.name.startsWith('forma:')).map(t=>[t.name,Math.round(t.startTime)]),stats:document.querySelector('#ph-stats')?.textContent.slice(0,85),
      preview:document.querySelector('#ph-model').toDataURL('image/png').split(',')[1]
    }))
    fs.writeFileSync(path+'/'+tag+'.png',Buffer.from(stats.preview,'base64'))
    delete stats.preview
    if(process.env.SNAPSHOT&&/(single|before|fused)$/.test(tag)){
     const data=await p.evaluate(()=>document.querySelector('#photoWorkspace').previewFile())
     assert.ok(data.atlas?.length>15000)
     fs.writeFileSync(path+'/'+tag+'.json',JSON.stringify(data))
    }
    report[tag]=stats;console.log(tag,JSON.stringify(stats).slice(0,250))
    fs.writeFileSync(path+'/report.json',JSON.stringify(report,null,1))
 }
 if((await p.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await action('flag:live')
 await action('fitPhoto')
 for(const id of selection.length?selection:['R3','R2','R1']){
   const key=id.slice(0,2)
   const input={R1:'R1.webp',R2:'R2.jpeg',R3:'R3.jpg'}[key]
   await pick(Object.keys(report).length?'pick:0':'front','qa/v75/inputs/'+input)
   await shot(id+'-single')
   await p.locator('#ph-batch').evaluate(el=>el.open=true)
   await pick('grid','qa/v75/generated/'+id+'.png')
   await shot(id+'-before')
   await click('fuse');await shot(id+'-fused')
   assert.match(report[id+'-fused'].details,/已融合/)
   await p.screenshot({path:path+'/'+id+'-panel.png'})
   if(process.env.EXPORT){
     const promise=p.waitForEvent('download')
     await click('download')
     const file=await promise
     await file.saveAs(path+'/'+id+'.glb')
     await wait()
   }
   if(process.env.SNAPSHOT&&process.env.QUICK)continue
   await p.locator('.ph-switch[data-photo="view:1"]').click()
   await shot(id+'-turn')
   await p.locator('.ph-switch[data-photo="view:3"]').click()
   await shot(id+'-side')
   await p.locator('.ph-switch[data-photo="view:0"]').click()
   if(!process.env.KEEP){await click('fuse');await shot(id+'-restored')}
 }
 await click(process.env.KEEP?'apply':'cancel')
 if(process.env.KEEP){
   await p.waitForFunction(()=>!document.querySelector('#ph-model'))
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const pending=p.waitForEvent('download')
   await p.evaluate(()=>window.lab.press(null,'project'))
   const file=await pending
   await file.saveAs(path+'/applied.json')
   const d=JSON.parse(fs.readFileSync(path+'/applied.json'))
   assert.ok(d.atlas?.length>30000)
   assert.ok(d.settings?.character?.nodes?.length>40)
 }
 assert.equal(errors.length,0)
},{width:1370,height:934,offline:site.endsWith('.html')})
