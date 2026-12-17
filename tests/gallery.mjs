import {run}from'./driver.mjs'
import assert from 'node:assert/strict'
import fs from'node:fs'
const file=process.argv[2]||'deliver/Forma-毛流与多视角.html'
const output='qa/gallery-test/'
fs.mkdirSync(output,{recursive:true})
await run(file, async (p,ctx,errors)=>{
 p.setDefaultTimeout(130000)
 const check=async name=>{
  await p.waitForFunction(()=>Array.from(document.images).every(x=>x.closest('figure')?.offsetParent===null||x.naturalWidth>0))
  const w=await p.evaluate(()=>document.body.scrollWidth-innerWidth)
  assert.ok(w<2,'Horizontal overflow '+w)
  await p.screenshot({path:output+name+'.png',fullPage:true})
 }
 const click=key=>p.locator(key).click()
 await check('home')
 await click('#lengths')
 assert.equal(await p.locator('.m-row').count(),4)
 assert.equal(await p.locator('.m-row strong').nth(1).innerText(),'7.83')
 await check('length')
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('#measures').isVisible(),false)
 assert.equal(await p.locator('[data-card]').count(),12)
 await click('[data-card="7"]');await click('[data-dir="2"]')
 assert.equal(await p.getAttribute('#other','data-current'),'flow7-side')
 await click('[data-layout="flow"]');await p.keyboard.press('ArrowRight')
 assert.equal(await p.getAttribute('#main','data-current'),'flow7-oblique')
 await click('[data-layout="compare"]')
 await p.selectOption('#basePick','2');await p.selectOption('#otherPick','3')
 await click('[data-dir="5"]')
 assert.equal(await p.getAttribute('#main','data-current'),'flow2-crown')
 assert.equal(await p.getAttribute('#other','data-current'),'flow3-crown')
 await check('pairflow')
 await click('#lengths')
 assert.equal(await p.locator('.m-row').count(),8)
 await check('length-pair')
 await click('#close-report')
 await click('[data-kind="hair"]');await click('[data-dir="0"]')
 await check('pairhair')
 await click('[data-mode=turn]');await click('[data-card="12"]')
 assert.equal(await p.getAttribute('#main','data-current'),'180')
 await check('turn')
 await click('#play');await p.waitForFunction(()=>document.querySelector('#main').dataset.current!=='180')
 await click('#play')
 await click('[data-mode=ref]');await click('[data-card="3"]');await check('estimate')
 await p.setViewportSize({width:390,height:850})
 await check('mobile-estimate')
 await click('[data-mode=hair]');await click('[data-layout="pair"]')
 await click('[data-card="11"]');await check('mobile')
 await click('[data-layout="compare"]')
 await p.selectOption('#otherPick','8');await p.selectOption('#basePick','10')
 await click('[data-dir="4"]');await check('mobilepair')
 assert.equal(await p.getAttribute('#other','data-current'),'hair8-back')
 await click('#lengths')
 assert.ok(await p.locator('#measures').evaluate(el=>el.scrollWidth-el.clientWidth<3))
 await check('mobile-length')
 await click('#close-report')
 await click('[data-kind="flow"]')
 assert.equal(await p.getAttribute('#main','data-current'),'flow10-back')
 const count=await p.evaluate(async()=>{
  for(const src of Object.values(BOOK.shots)){
    const img=new Image();img.src=src;await img.decode();if(img.naturalWidth<600)throw Error('Image dimension')
  }
  return Object.keys(BOOK.shots).length
 })
 assert.equal(count,181)
 console.log('Gallery checked offline',count,'assets',errors.length,'errors')
},{width:1460,height:920,offline:true})

