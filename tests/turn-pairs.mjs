import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from './driver.mjs'

const [file='qa/turns/Forma-Headshape.html',dir='qa/turns/shape-report']=process.argv.slice(2)
fs.mkdirSync(dir,{recursive:true})
await run(file,async(page,ctx,errors)=>{
 const act=(id,k)=>page.locator('#'+id+' button').nth(k).click()
 const capture=async name=>page.screenshot({path:dir+'/'+name+'.png',fullPage:true})
 const check=async()=>{
   const result=await page.evaluate(async()=>{
     await Promise.all([...document.images].map(q=>q.decode()))
     const lines=[...document.querySelectorAll('[data-line]')]
     const seen=lines.filter(p=>getComputedStyle(p).display!=='none')
     const invalid=lines.filter(p=>p.getTotalLength()<130||p.getBBox().x<0||p.getBBox().y<0||
       p.getBBox().x+p.getBBox().width>380||p.getBBox().y+p.getBBox().height>220)
     return [document.documentElement.scrollWidth<=innerWidth+1,invalid.length,
       seen.length,new Set([...document.images].slice(-2).map(i=>i.src)).size,
       document.querySelector('.notes').textContent,document.querySelector('#cards').innerText]
   })
   assert.deepEqual(result.slice(0,4),[true,0,6,2])
   assert.doesNotMatch(result[4]+result[5],/NaN|undefined|null/)
   const correct=await page.evaluate(()=>{
      const selected=[...document.querySelectorAll('#cuts button')].findIndex(b=>b.getAttribute('aria-pressed')==='true')
      const group=[...document.querySelectorAll('#switch button')].findIndex(b=>b.getAttribute('aria-pressed')==='true')
      const members=rows.filter(r=>r.id===cuts[selected]&&pairs[group].includes(r.key))
      return members.length===2&&members.every((m,j)=>typeof m.base==='boolean'&&
         document.querySelectorAll('#cards .proof')[j].innerText.includes(m.evidence.used?'发际线 '+m.evidence.inner:'未使用头发外缘')&&
         document.querySelectorAll('#cards article')[j].innerText.includes('基底有差异')===!m.base)
   })
   assert(correct)
   const panel=await page.locator('#switch button[aria-pressed=true]').textContent()
   if(panel==='只改蓬松度')assert.match(await page.locator('#advice').innerText(),/发顶.*两侧.*三档同看/)
 }
 for(let j=0;j<9;j++){
   await act('cuts',j)
   for(let k=0;k<6;k++){
     await act('switch',k)
     await check()
     if(j===0){
        const link=page.locator('.original').last()
        const [dl]=await Promise.all([page.waitForEvent('download'),link.click()])
        assert.equal(dl.suggestedFilename(),'portrait.jpg')
        const src=await link.locator('img').getAttribute('src')
        assert.deepEqual(fs.readFileSync(await dl.path()),Buffer.from(src.split(',')[1],'base64'))
        await dl.delete()
     }
     if(j===4||j===7)await capture('pair-'+j+'-'+k)
   }
 }
 await page.keyboard.press('ArrowRight')
 assert.equal(await page.locator('#cuts button').first().getAttribute('aria-pressed'),'true')
 for(const key of ['ref','off','on']){
   const box=page.locator('[data-key="'+key+'"]')
   await box.uncheck()
   assert.equal(await page.locator('[data-line]:visible').count(),4)
   await box.check()
 }
 await page.locator('summary').click()
 for(const [width,height] of [[1024,920],[768,950],[390,831],[320,610]]){
   await page.setViewportSize({width,height})
   for(const j of [4,5,8]){
     await act('cuts',j)
     await act('switch',1)
     await check()
   }
   if(width===390)await capture('narrow')
 }
 assert.equal(errors.length,0)
 console.log('9 styles × 6 paired tests, 108 images, curve bounds, keyboard, layer visibility and narrow layouts passed')
},{width:1456,height:904,offline:true})
