// Exercise the actual UI without lab controls, switching between estimates
// and the untouched preset before applying the result. Use the shipped example.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from './driver.mjs'
const [file='Forma.html',legacy]=process.argv.slice(2)
const out=legacy?'qa/forelock-78':'qa/fringe'
fs.mkdirSync(out,{recursive:true})
await run(file,async(page,ctx,errors)=>{
 page.setDefaultTimeout(160000)
 await page.waitForFunction(()=>window.formaReady)
 const click=key=>page.locator('[data-photo="'+key+'"]').first().click()
 const loc=s=>page.locator(s)
 const closeTo=(a,b)=>assert(Math.abs(a-b)<.00051,[a,b].join(' / '))
 const rowData=()=>loc('#ph-lock-values tr').evaluateAll(rs=>Object.fromEntries(
   rs.map(t=>[t.dataset.lock,[+t.cells[1].textContent,+t.cells[2].textContent]])))
 const wait=()=>page.waitForFunction(()=>!document.querySelector('.ph-busy'))
 if(legacy){
   const chooser=page.waitForEvent('filechooser')
   await click('front')
   await (await chooser).setFiles(legacy)
 }else await click('example')
 await page.waitForFunction(()=>document.querySelector('#ph-timing')?.dataset.ms||!document.querySelector('#ph-error')?.hidden)
 await wait()
 assert(!(await loc('#ph-error').isVisible()))
 const box=loc('#ph-lock-fit')
 const keys=['frontEdge','cornerEdge','fringeDrop','earReveal','sideTuck','bulk']
 assert.match(await loc('#ph-style option:checked').textContent(),/自动.*过肩长发/)
 assert(await box.isVisible())
 await box.locator('summary').click()
 const result=await rowData()
 console.log('Automatic settings',result)
 assert.deepEqual(Object.keys(result),keys)
 if(legacy){
   // The original 7.8 example has a lower sweep and covers both ears.
   assert(result.frontEdge[1]<-.20||result.fringeDrop[1]>.18)
   assert(result.earReveal[1]<.22)
   assert(result.bulk[1]>.28)
 }else{
   // The current, newly rendered example already wears the neutral cut.
   assert(Math.abs(result.bulk[1])<=.19)
   for(const k of keys.slice(0,3))assert(Math.abs(result[k][1]-result[k][0])<.38,k)
 }
 const snap=async id=>{
    await box.evaluate(d=>d.scrollIntoView({block:'center',behavior:'instant'}))
    await page.waitForTimeout(830)
    await page.screenshot({path:out+'/'+id+'.png'})
    assert(await box.evaluate(d=>d.clientWidth+1>=d.scrollWidth))
 }
 await snap('automatic')
 const low=loc('#ph-forelock-fit'),ear=loc('#ph-ear-fit'),loft=loc('#ph-loft-fit')
 await low.uncheck()
 const a=await rowData()
 for(const [j,k] of keys.entries())closeTo(a[k][1],result[k][j>=3?1:0])
 await ear.uncheck()
 const single=await rowData()
 for(const k of keys)closeTo(single[k][1],result[k][k==='bulk'?1:0])
 await loft.uncheck()
 const b=await rowData()
 for(const k of keys)closeTo(b[k][1],result[k][0])
 await snap('preset')
 await low.check()
 const c=await rowData()
 for(const [j,k] of keys.entries())closeTo(c[k][1],result[k][j<3?1:0])
 await ear.check()
 const pair=await rowData()
 for(const k of keys)closeTo(pair[k][1],result[k][k==='bulk'?0:1])
 await loft.check()
 assert.deepEqual(await rowData(),result)
 await loc('#ph-style').selectOption('8')
 await wait()
 assert(await box.isHidden())
 await loc('#ph-style').selectOption('-1')
 await wait()
 assert(await box.isVisible())
 assert.deepEqual(await rowData(),result)
 await page.setViewportSize({width:412,height:883})
 await snap('narrow')
 await page.setViewportSize({width:1560,height:976})
 await click('apply')
 await page.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
 await page.evaluate(()=>document.querySelector('[data-act="tab:hair"]').click())
 await page.waitForSelector('#param-fringeDrop',{state:'attached'})
 const [saved]=await Promise.all([page.waitForEvent('download'),
   page.evaluate(()=>document.querySelector('[data-act=save]').click())])
 const {settings:{values}}=JSON.parse(fs.readFileSync(await saved.path()))
 for(const k of keys){
   closeTo(+await loc('#param-'+k).inputValue(),result[k][1])
   closeTo(values[k],result[k][1])
 }
 assert.deepEqual(errors,[])
 console.log('Compared three groups independently, checked manual style and verified all six values after apply')
},{width:1560,height:976,offline:true})
