// Follow the same deep link as the gallery. The public editor must
// initialize the cut, keep the head editable and export its settings.
import {run} from './driver.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {hairStyles} from '../src/lib/groom-styles.js'
const [path='Forma.html',id='17']=process.argv.slice(2)
const [title,preset]=hairStyles[id]
fs.mkdirSync('qa/link',{recursive:true})
await run(path,async(page,ctx,errors)=>{
  page.setDefaultTimeout(140000)
  await page.waitForFunction(()=>window.formaReady)
  assert.equal(await page.locator('[data-photo=front]').count(),0)
  const button=k=>page.locator('[data-act="'+k+'"]').first()
  await button('groom:'+id).waitFor()
  assert((await button('groom:'+id).getAttribute('class')).includes('active'))
  await page.waitForTimeout(300)
  await page.screenshot({path:'qa/link/'+id+'-start.png'})
  const [file]=await Promise.all([page.waitForEvent('download'),
    page.evaluate(()=>document.querySelector('[data-act=save]').click())])
  const {settings:{values:v}}=JSON.parse(fs.readFileSync(await file.path()))
  assert.equal(v.feminine,1)
  for(const [k,x] of Object.entries(preset)){
    if(k==='hairShine'||k==='spring')continue
    assert.equal(v[k],x,k+' '+v[k]+' vs '+x)
  }
  for(const key of ['hairView:2','checkHair:1','checkHair:3','checkHair:0']){
    await button(key).click()
    await page.waitForTimeout(950)
    if(key==='checkHair:1')await page.screenshot({path:'qa/link/'+id+'-inspect.png'})
  }
  assert(!errors.length)
  console.log(title,'offline, preselected, saved and inspected')
},{offline:true,hash:'#cut='+id,width:1500,height:954})
