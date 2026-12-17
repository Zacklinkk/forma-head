import {run}from'./driver.mjs'
import fs from'node:fs'
import assert from'node:assert/strict'
const site=process.argv[2]||'build/dev74c',files=process.argv.slice(3)
const out='qa/'+(process.env.FOLDER||'retarget')
fs.mkdirSync(out,{recursive:true})
const report=[]
if(!files.length)files.push('source/head/reference.jpg')
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(210000)
 await p.waitForFunction(()=>window.formaReady)
 if(!await p.isVisible('#photoWorkspace'))await p.locator('[data-act=fitPhoto]').first().evaluate(el=>el.click())
 const act=k=>p.locator('[data-photo="'+k+'"]').first().evaluate(el=>el.click())
 const idle=async()=>{
  await p.waitForFunction(()=>!document.querySelector('.ph-busy')&&(!document.getElementById('ph-head').hidden||!document.getElementById('ph-error').hidden))
  if(await p.isVisible('#ph-error'))throw Error(await p.innerText('#ph-error'))
 }
 const toggle=async(i,val)=>p.evaluate(([i,val])=>{const el=document.querySelector('.ph-reg[data-id="'+i+'"]');if(el.checked!==val)el.click()},[i,val])
 for(let [i,f]of files.entries()){
   if(i)await act('clear')
   console.log('Reference',i,f)
   await p.setInputFiles('#ph-file',f)
   await idle()
   await toggle(4,!process.env.REST);await idle()
   for(const mod of (process.env.MODES||'on').split(',')){
     await toggle(5,mod!=='off')
     await idle()
     const t=Date.now()
     await act('verify');await idle()
     const r=await p.evaluate(()=>({readings:Array.from(document.querySelectorAll('.ph-verification tbody tr')).map(tr=>Array.from(tr.cells).map(td=>td.textContent)),
       sample:document.querySelector('.ph-verification .ph-tip')?.textContent,passes:+document.querySelector('.ph-verification')?.dataset.passes,head:{...document.querySelector('#ph-head').dataset}}))
     assert.equal(r.readings.length,5)
     console.log(mod,Date.now()-t,JSON.stringify(r))
     report.push({f,mod,...r})
     fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2))
     if(process.env.SHOTS)await p.screenshot({path:out+'/'+i+'-'+mod+'.png'})
   }
 }
 assert.deepEqual(errors,[])
},{width:1366,height:886,offline:site.endsWith('.html')})

