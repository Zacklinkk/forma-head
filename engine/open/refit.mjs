// Measure exactly the data exported by the application in offline mode.
// Only synthetic portraits produced by faces.mjs are used here.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from '../../tests/driver.mjs'
const names=['example','studio','round','long','boy','broad','slim','soft','thin','strong','angular','smile']
const [app='Forma.html',out='now',list=names.join(',')]=process.argv.slice(2)
const noGnm=process.argv.includes('--no-gnm')
assert(/^[\w-]+$/.test(out)&&out!=='bench')
const folder='qa/roundtrip/'+out
fs.mkdirSync(folder,{recursive:true})
await run(app,async(page,ctx,errors)=>{
  page.setDefaultTimeout(180000)
  let n=0
  for(const name of list.split(',')){
    assert(names.includes(name))
    // The latter part of the URL is a fragment. A goto on the same
    // fragment may leave the previous face, camera and dialog in place.
    if(n++)await page.reload({waitUntil:'load'})
    await page.waitForFunction(()=>window.formaReady)
    await page.waitForSelector('[data-photo=front]')
    if(noGnm)await page.locator('#ph-gnm').evaluate(box=>{
      // This field is in the collapsible options until a photo is loaded.
      if(box.checked){box.checked=false;box.dispatchEvent(new Event('change',{bubbles:true}))}
    })
    await page.locator('#ph-file').setInputFiles('qa/roundtrip/bench/'+name+'.jpg')
    await page.waitForFunction(()=>document.querySelector('#ph-timing')?.dataset.ms||!document.querySelector('#ph-error')?.hidden)
    await page.waitForFunction(()=>!document.querySelector('.ph-busy'))
    if(await page.locator('#ph-error').isVisible())throw Error(await page.locator('#ph-error').innerText())
    await page.waitForTimeout(520)
    const base=await page.locator('#ph-gender option:checked').textContent()
    const aux=page.locator('#ph-gnm-state')
    const method=await aux.count()?await aux.textContent():''
    if(noGnm)assert.match(method,/使用基础标点/)
    else if(await aux.count())assert.match(method,/个辅助点/)
    const style=await page.locator('#ph-style option:checked').textContent()
    await page.screenshot({path:folder+'/'+name+'.png'})
    await page.locator('[data-photo=apply]').first().click()
    await page.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
    await page.waitForTimeout(840)
    const [download]=await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(()=>document.querySelector('[data-act=save]').click())
    ])
    const {format,settings}=JSON.parse(fs.readFileSync(await download.path()))
    assert.equal(format,'forma/1')
    const {values,character}=settings
    assert(values&&character?.nodes?.length)
    assert(!errors.length)
    fs.writeFileSync(folder+'/'+name+'.json',JSON.stringify({base,method,style,values,character}))
    console.log(name,base,values.feminine,values.photoFeminine)
  }
},{width:1536,height:960,offline:true,hash:'#photo'})
