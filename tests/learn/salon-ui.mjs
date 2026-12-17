// Browser-level smoke tests. Operate real controls, never mutate stage data.
import {run}from '../driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {hairStyles}from '../../src/lib/groom-styles.js'
const site=process.argv[2]||'build/v76/desk',offline=site.endsWith('.html')
const mobile=process.argv.includes('mob')
const deep=process.argv.includes('deep'),hash=process.env.HASH??(offline?'':'#female')
const root=(process.env.OUT||'qa/v76/salonUI')+(mobile?'-mobile':'')
fs.mkdirSync(root,{recursive:true})
await run(site,async(p,c,errors)=>{
 p.setDefaultTimeout(240000)
 const act=k=>p.locator('[data-act="'+k+'"]').first()
 const click=async k=>{await act(k).click();await tick()}
 const tick=async()=>{
   await p.waitForFunction(()=>!window.lab?.stage.waitHair)
   await p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true)))))
   if(errors.length)throw Error(errors[0])
 }
 const dump=async name=>{
   await tick()
   await p.screenshot({path:root+'/'+name+'.png',animations:'disabled',timeout:180000})
   console.log(name,await p.evaluate(()=>[document.querySelector('.cuts .active')?.textContent,document.querySelectorAll('.cuts img').length,document.body.scrollWidth,innerWidth,window.lab?.stage.hair.kind,window.lab?.get().values.bulk]))
 }
 await p.waitForFunction(()=>window.formaReady||document.querySelector("#loading")?.textContent.includes("三维视图未能启动"))
 if(!await p.evaluate(()=>!!window.formaReady))throw Error("3D initialization failed")
 await tick()
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('.cuts img')).every(x=>x.complete))
 await dump('start')
 const cut=hash.startsWith('#cut=')?Number(hash.slice(5)):hash==='#sidepart'?12:8
 const women=(hairStyles[cut][1].cutStyle||0)>=2
 assert.equal(await p.locator('.cuts img').count(),hairStyles.filter(([,q])=>((q.cutStyle||0)>=2)===women).length)
 assert(await p.evaluate(()=>Array.from(document.querySelectorAll('.cuts img')).every(x=>x.naturalWidth>0)))
 assert.equal(await act('groom:'+cut).getAttribute('aria-pressed'),'true')
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 if(mobile)assert(await p.evaluate(()=>{
   const x=document.querySelector('.cuts .active').getBoundingClientRect()
   const row=document.querySelector('.cuts').getBoundingClientRect()
   return x.left>=row.left-2&&x.right<=row.right+2
 }),'selected cut outside strip')
 const results=[]
 if(deep&&hash!=='#sidepart'){
   const adjust=async(k,x)=>{
     const q=p.locator('[data-param="'+k+'"]')
     assert.equal(await q.count(),1)
     await q.scrollIntoViewIfNeeded()
     await q.evaluate((r,x)=>{
       r.value=x;r.dispatchEvent(new Event('input',{bubbles:true}))
       r.dispatchEvent(new Event('change',{bubbles:true}))
     },String(x))
     await tick()
     assert.equal(+(await q.inputValue()),x)
     const pos=await p.evaluate(()=>{
       const g=window.lab?.stage?.hair?.body?.geometry
       if(!g)return null
       const A=g.attributes.position.array
       let a=0,b=0,c=0
       for(let i=0;i<A.length;i+=3){
        a=Math.max(a,A[i+1])
        if(A[i+1]>-38)b=Math.max(b,Math.abs(A[i]))
        c=Math.min(c,A[i+2])
       }
       return [a,b,c]
     })
     results.push({k,x,pos})
   }
   await adjust('bulk',-.64);await dump('tight')
   await adjust('bulk',.76);await dump('airy')
   await click('undo');await dump('undo')
   if(results[0].pos){
      assert(results[1].pos[0]>results[0].pos[0]+7)
      assert(results[1].pos[1]>results[0].pos[1]+4)
   }
   await click('cutGroup:3');assert.equal(await p.locator('.cuts button').count(),3)
   await click('groom:17');await click('checkHair:1')
   await dump('pony')
   await click('cutGroup:1');await click('groom:12');await click('checkHair:0')
   await dump('parted')
   await click('cutGroup:0');assert.equal(await p.locator('.cuts button').count(),hairStyles.length)
   await click('groom:16');await dump('waves')
   await click('checkHair:2');await dump('rear')
   await click('hairView:2');await dump('split')
 }
 fs.writeFileSync(root+'/status.json',JSON.stringify({results,offline,mobile,hash,deep,errors},null,1))
},{width:mobile?390:1412,height:mobile?851:926,offline,hash,reducedMotion:'reduce'})
