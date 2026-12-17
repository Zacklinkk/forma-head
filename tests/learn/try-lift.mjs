// Exercise the real chooser. Instrument only the QA entry to record camera
// equality during each capture. On production rely on the actual exports.
import {run}from '../driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const path=process.argv[2]||'deliver/Forma-v7.6-发型.html',mobile=process.argv.includes('mob')
const out=(process.env.OUT||'qa/v76/tryLift')+(mobile?'-mobile':'')
const hash=process.env.HASH||(mobile?'#cut=17&lift=high':'#cut=15&lift=normal')
fs.mkdirSync(out,{recursive:true})
await run(path,async p=>{
 p.setDefaultTimeout(660000)
 const act=k=>p.locator('[data-act="'+k+'"]').first()
 const dialog=p.locator('#dialog')
 const done=()=>p.waitForFunction(()=>document.querySelector('#dialog.lift-sheet[open] [data-save]')?.disabled===false)
 await p.waitForFunction(()=>window.formaReady||document.querySelector('#loading')?.textContent.includes('三维视图未能启动'))
 assert(await p.evaluate(()=>window.formaReady))
 const lab=await p.evaluate(()=>{
    const h=window.lab
    if(!h)return false
    const s=h.stage,d=s.draw.bind(s)
    window.liftTests={shots:[],cam:{...s.cam}}
    s.draw=(a,dt,quick)=>{
      const v=d(a,dt,quick)
      if(dt===0&&document.querySelector('#dialog.lift-sheet[open]'))window.liftTests.shots.push({
        cam:{...s.cam},proj:s.camera.projectionMatrix.toArray(),view:s.camera.matrixWorldInverse.toArray(),
        slide:s.options.bulk,pose:[a.yaw,a.roll,a.nod,a.blinkL,a.blinkR],face:s.revision})
      return v
    }
    return true
 })
 const save=async()=>{
    const [file]=await Promise.all([p.waitForEvent('download'),act('save').evaluate(b=>b.click())])
    const data=JSON.parse(fs.readFileSync(await file.path())).settings
    const val=data.values.bulk;delete data.values.bulk
    return {data,val}
 }
 const open=async()=>{
   await act('liftCompare').click()
   await dialog.waitFor({state:'visible'})
 }
 const shots={}
 async function capture(name){
    await done()
    const test=await dialog.evaluate(d=>{
      const boxes=[...d.querySelectorAll('canvas')]
      const hashes=boxes.map(canvas=>{
        const img=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
        const pixels=img.data
        let hash=12343,n=0
        for(let i=0;i<pixels.length;i+=4){hash=Math.imul(hash^pixels[i],16777619);if(pixels[i]<110)n++}
        return [canvas.width,canvas.height,hash,n]
      })
      return {w:d.scrollWidth,h:d.scrollHeight,available:[d.clientWidth,d.clientHeight],hashes,
         labels:[...d.querySelectorAll('[data-option]')].map(b=>b.innerText),note:d.querySelector('[role=status]').innerText}
    })
    assert.equal(test.hashes.length,3)
    assert(test.w<=test.available[0]+1&&test.hashes.every(c=>c[3]>1500))
    assert.equal(new Set(test.hashes.map(x=>x[2])).size,3)
    shots[name]=test
    console.log('captured',name,test.hashes)
    await p.screenshot({path:out+'/'+name+'.png'})
 }
 // Include a manual change outside the three levels. The chooser must
 // preserve it even if the model no longer highlights a preset.
 const manual=async(key,v)=>p.locator('#param-'+key).evaluate((b,val)=>{
    b.value=String(val)
    for(const t of ['input','change'])b.dispatchEvent(new Event(t,{bubbles:true}))
 },v)
 await manual('sideVolume',.19)
 const previous=Number(process.env.MANUAL_BULK??.17)
 await manual('bulk',previous)
 const before=await save()
 assert.equal(before.val,previous)
 assert.equal(before.data.values.sideVolume,.19)
 await open()
 await capture('live')
 if(!mobile&&!process.env.FAST){
    await dialog.locator('[data-view="3"]').click()
    await capture('back')
 }
 const [dl]=await Promise.all([p.waitForEvent('download'),dialog.locator('[data-save]').click()])
 const image=fs.readFileSync(await dl.path())
 assert.equal(image.readUInt32BE(0),0x89504e47)
 assert(image.length>10000)
 fs.writeFileSync(out+'/comparison.png',image)
 const measure=()=>p.evaluate(()=>({...window.liftTests,rest:{...window.lab?.stage?.cam}}))
 const trace=await measure()
 if(lab)for(let i=0;i<trace.shots.length;i+=3){
   const a=trace.shots.slice(i,i+3)
   assert.deepEqual(a.map(q=>q.slide),[.76,0,-.64])
   for(let q of a)for(let prop of ['cam','proj','view','pose','face'])assert.deepEqual(q[prop],a[0][prop],prop)
 }
 await dialog.locator('[data-option=high]').click()
 await p.waitForFunction(()=>!document.querySelector('#dialog.lift-sheet')&&+document.querySelector('#param-bulk').value===.76)
 const after=await save()
 assert.equal(after.val,.76);assert.deepEqual(after.data,before.data)
 if(lab){const m=await measure();assert.deepEqual(m.cam,m.rest)}
 await act('undo').evaluate(b=>b.click())
 assert.deepEqual(await save(),before)
 await open()
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>!document.querySelector('#dialog.lift-sheet'))
 assert.deepEqual(await save(),before)
 if(lab){const m=await measure();assert.deepEqual(m.cam,m.rest)}
 const http=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.startsWith('http')).length)
 if(path.endsWith('.html'))assert.equal(http,0)
 fs.writeFileSync(out+'/result.json',JSON.stringify({hash,previous,shots,lab,trace,http,applied:true,undo:true,cancel:true},null,1))
 console.log('Only bulk changed. Apply, undo and cancel OK',mobile,lab,http)
},{width:mobile?354:1280,height:mobile?771:858,hash,offline:path.endsWith('.html'),reducedMotion:'reduce'})

