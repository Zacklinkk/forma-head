// Source-canvas screenshots from a real, offline photo-fit workflow.
// Fixtures are the same head from one camera, then two changed heads.
import {run} from './driver.mjs'
import fs from 'node:fs'
import assert from'node:assert/strict'
const dir='qa/'+(process.env.TARGET||'shapeProof')
fs.mkdirSync(dir,{recursive:true})
const file=process.argv[2]||'deliver/Forma-单图.html'
const names=(process.env.ITEMS||'g6,g2,g10,g9,crop6,m0,narrow0,wide0').split(',')
const snapshots={}
await run(file,async(p,ctx,errors)=>{
 p.setDefaultTimeout(200000)
 await p.waitForFunction(()=>window.formaReady)
 if(!await p.isVisible('#photoWorkspace'))await p.locator('[data-act=fitPhoto]').first().evaluate(el=>el.click())
 const idle=async()=>{
  await p.waitForFunction(()=>!document.querySelector('.ph-busy')&&!document.querySelector('#ph-head').hidden||!document.querySelector('#ph-error').hidden)
  if(await p.isVisible('#ph-error'))throw Error(await p.innerText('#ph-error'))
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
 }
 const go=k=>p.locator('[data-photo="'+k+'"]').click()
 for(const [i,key]of names.entries()){
  const path='qa/headTruth/'+key+'.png'
  if(!fs.existsSync(path))throw Error('Missing '+path)
  await p.setInputFiles('#ph-file',path)
  await idle()
  if(i===0){
    await go('mask');await go('bare')
    await p.click('#ph-evidence summary')
  }
  await idle()
  const data=await p.evaluate(()=>{
   return {tags:{...document.querySelector('#ph-head').dataset},
    overrides:Array.from(document.querySelectorAll('.ph-values>div')).map(v=>v.textContent).filter(t=>/颅顶|头顶|颅宽|头宽|后脑|额头|颅骨/.test(t)),
    meter:document.querySelector('#ph-headInfo .ph-tip')?.innerText,seconds:+document.querySelector('#ph-timing').dataset.ms/1000}
  })
  console.log(key,JSON.stringify(data))
  if(/^(narrow|wide|m)0$/.test(key))assert.ok(+data.tags.top>16)
  if(/^g\d/.test(key)){
   assert.equal(data.tags.top,'0')
   assert.ok(+data.tags.hair>35)
  }
  if(key.startsWith('crop'))assert.ok(+data.tags.crop>5)
  snapshots[key]=data
  const surface=p.locator('#ph-src')
  fs.writeFileSync(dir+'/'+key+'.png',Buffer.from(await surface.evaluate(c=>c.toDataURL().split(',')[1]),'base64'))
  if(['crop6','g2','wide0'].includes(key))await p.screenshot({path:dir+'/screen-'+key+'.png'})
 }
 assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/^https?:/.test(e.name)).length),0)
 assert.deepEqual(errors,[])
 fs.writeFileSync(dir+'/result.json',JSON.stringify(snapshots,null,2))
},{width:1332,height:798,offline:true})
