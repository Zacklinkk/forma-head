import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from './driver.mjs'
const archive=process.argv.includes('archive')
const offline=archive?'deliver/Forma-Lips.html':'deliver/Forma.html'
const original=JSON.parse(fs.readFileSync('source/artist/user.json','utf8')).settings
await run(offline,async(page,ctx,errors)=>{
 const cmd=k=>page.locator('[data-act="'+k+'"]').first(),field=k=>page.locator('#param-'+k)
 page.setDefaultTimeout(90000)
 await page.waitForFunction(()=>window.formaReady)
 if(!archive){await cmd('page:4').click();await cmd('basis:2').click()}
 await field('cornerLevel').waitFor()
 if((await cmd('flag:live').getAttribute('class')).includes('active'))await cmd('flag:live').click()
 async function saved(){
   const result=page.waitForEvent('download')
   await cmd('save').click()
   const dl=await result
   return JSON.parse(fs.readFileSync(await dl.path())).settings
 }
 await page.screenshot({path:archive?'qa/lip-revision.png':'qa/personal.png'})
 let revision=await saved()
 for(let [k,v]of Object.entries(original.values))if(archive)assert.equal(revision.values[k],v)
 assert(revision.values.cornerLevel<0)
 await cmd('basis:1').click()
 let copy=await saved()
 for(let [k,v]of Object.entries(original.values))assert.equal(copy.values[k],v)
 await field('cornerLevel').press('Home')
 await field('lipCurve').press('End')
 let edit=await saved()
 assert.equal(edit.values.cornerLevel,-1);assert.equal(edit.values.lipCurve,1)
 await cmd('lipStyle:0').click()
 assert(+(await field('cornerLevel').inputValue())<0)
 await page.locator('#choose').setInputFiles('source/artist/user.json')
 await page.waitForFunction(()=>document.getElementById('param-cornerLevel')?.value==='0')
 assert.equal(+(await field('lips').inputValue()),.91)
 console.log('original sliders',Object.keys(original.values).length,'edited',revision.values.cornerLevel,'errors',errors,'network',await page.evaluate(()=>performance.getEntriesByType('resource').filter(x=>/^https?:/.test(x.name)).length))
},{offline:true,width:1420,height:960})

