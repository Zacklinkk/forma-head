import {run} from './driver.mjs'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
const file=process.argv[2]||'deliver/Forma-v3.html'
await run(file,async(page,ctx,errors)=>{
 await page.waitForFunction(()=>window.formaReady,null,{timeout:330000})
 const report=await page.evaluate(()=>{
  if(window.lab)throw Error('Dev version')
  const act=k=>{let el=document.querySelector('[data-act="'+k+'"]');if(!el)throw Error('Action '+k);el.click()}
  const get=k=>{let el=document.getElementById('param-'+k);if(!el)throw Error('Control '+k);return Number(el.value)}
  const jaw=get('jawEdge')
  if(document.querySelector('[data-act="flag:live"]').classList.contains('active'))act('flag:live')
  act('basis:2')
  const nose=get('alar')
  act('basis:3')
  act('page:3')
  const neck=get('neckTension'),side=get('ramus')
  act('page:1')
  act('side:1')
  const pin=document.getElementById('param-innerEyeX')
  pin.value=.4;pin.dispatchEvent(new Event('input',{bubbles:true}))
  const l=get('innerEyeX');act('side:-1');const r=get('innerEyeX')
  act('side:0');act('tab:voice');act('sample:0')
  return {jaw,neck,side,nose,l,r}
 })
 assert.equal(report.l,.4);assert.equal(report.r,0);assert.equal(report.nose,.43)
 await page.waitForFunction(()=>+document.querySelector('#seek').value>0,null,{timeout:165000})
 let req=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/^https?:/.test(e.name)).length)
 assert.equal(req,0)
 assert.equal(errors.length,0)
 console.log('OFFLINE PASS',report,req)
 fs.writeFileSync(process.env.REPORT||'qa/release.json',JSON.stringify({...report,req,errors,audio:true},null,2))
},{offline:true,width:1170,height:760})

