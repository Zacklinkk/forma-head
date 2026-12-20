// Offline test of the actual shipped HTML. Optional private input stays local.
// node tests/browser-public.mjs [Forma.html] [optional front photo]
import {run} from './driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const [, ,file='Forma.html',photo]=process.argv
const out=photo?'qa/own':'qa/example'
fs.mkdirSync(out,{recursive:true})
await run(file,async(page,ctx,errors)=>{
  page.setDefaultTimeout(150000)
  const external=[]
  page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(new URL(r.url()).hostname)})
  const wait=t=>page.waitForTimeout(t)
  const act=k=>page.evaluate(k=>{
    const b=document.querySelector('[data-act="'+k+'"]')
    if(!b||b.disabled)throw Error('No command '+k)
    b.click()
  },k)
  const click=k=>page.locator('[data-photo="'+k+'"]').first().click()
  async function download(k){
    if(k==='model')await act('export')
    const [item]=await Promise.all([page.waitForEvent('download'),act(k)])
    return await item.path()
  }
  await page.waitForFunction(()=>window.formaReady)
  assert(!await page.evaluate(()=>window.lab||window.calibrate||window.FORMA_INCOMPLETE))
  await page.waitForSelector('[data-photo=front]')
  console.log('Offline editor ready',file)
  await page.screenshot({path:out+'/start.png'})
  if(photo){
    const chooser=page.waitForEvent('filechooser')
    await click('front')
    await (await chooser).setFiles(photo)
  }else await click('example')
  async function score(){
    await page.waitForFunction(()=>document.querySelector('#ph-timing')?.dataset.ms||!document.querySelector('#ph-error')?.hidden)
    await page.waitForFunction(()=>!document.querySelector('.ph-busy'))
    if(await page.locator('#ph-error').isVisible())throw Error(await page.locator('#ph-error').innerText())
    console.log('Fit',await page.locator('.ph-res').first().innerText())
    await wait(600)
  }
  await score()
  await page.screenshot({path:out+'/fit.png'})
  if(!photo){
    await click('estimates')
    await wait(1600)
    await score()
    const status=await page.locator('#ph-batch-status').innerText()
    console.log(status)
    assert.match(status,/采用 2 幅/)
    await page.screenshot({path:out+'/views.png'})
  }
  await click('apply')
  await page.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
  await wait(1200)
  const result=JSON.parse(fs.readFileSync(await download('save')))
  assert.equal(result.format,'forma/1')
  const {values,character}=result.settings
  assert(character?.nodes?.length>0)
  assert(Object.keys(values).length>113)
  assert([values.eyeSize,values.slant,values.bridge,values.upperLip].every(Number.isFinite))
  console.log('Applied',Object.keys(values).length,'settings,',character.nodes.length,'nodes')
  await page.screenshot({path:out+'/applied.png'})
  await act('play')
  await page.waitForFunction(()=>document.querySelector('#play')?.title==='暂停播放')
  await wait(600)
  await page.evaluate(()=>{if(document.querySelector('#play')?.title==='暂停播放')document.querySelector('#play').click()})
  console.log('Audio started')
  const glb=fs.readFileSync(await download('model'))
  assert.equal(glb.toString('ascii',0,4),'glTF')
  assert.equal(glb.readUInt32LE(8),glb.length)
  console.log('GLB',glb.length,'bytes')
  if(!photo){
    for(const k of ['mode:1','mode:2','mode:4','mode:0','tab:hair']){
      await act(k)
      await page.waitForFunction(key=>document.querySelector('[data-act="'+key+'"]')?.classList.contains('active'),k,{timeout:35000})
      await wait(700)
      await page.screenshot({path:out+'/'+k.replace(':','')+'.png'})
      console.log('Opened',k)
    }
    assert(await page.locator('[data-act^="groom:"]').count())
  }
  assert.deepEqual(external,[])
  assert.equal(errors.length,0,errors.join('\n'))
},{offline:true,width:1536,height:960})
