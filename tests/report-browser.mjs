import {run}from './driver.mjs'
import fs from'node:fs'
import {strict as assert}from'node:assert'
const folder='qa/v75/'+(process.env.SET||'report')
const out={}
fs.mkdirSync(folder,{recursive:true})
const file=process.env.STUDY||'build/v75/验证报告.html'
await run(file,async(p,ctx,errors)=>{
 p.setDefaultTimeout(50000)
 const check=async key=>{
   const q=await p.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].filter(x=>x.src).map(x=>x.decode()))
    return {bad:/NaN|undefined|null|\bInfinity\b/.test(document.body.innerText),
      width:innerWidth,content:document.documentElement.scrollWidth,height:document.body.scrollHeight,
      clipped:[...document.querySelectorAll('main section,header>.div,figure,.panel,.faces,.segment,.metric,.hline,#people,.footrow,#condition,.stats')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(x=>x.className||x.id||x.nodeName),
      cuts:[...document.querySelectorAll('.table')].filter(x=>x.scrollWidth>x.clientWidth+4).map(x=>x.innerText.slice(0,12)),
      face:[...document.querySelectorAll('#faces img')].map(t=>[t.naturalWidth,t.naturalHeight])}
   })
   out[key]=q;console.log(key,q.width,q.content,q.clipped,q.cuts)
   assert.ok(q.width>=q.content);assert.equal(q.bad,false);assert.equal(q.face.length,3)
   assert.deepEqual(q.clipped,[])
   assert.ok(q.face.every(x=>x[0]===660&&x[1]===760))
   assert.ok(!errors.length)
 }
 const shot=async(name,anchor='')=>{
   if(anchor)await p.locator('#'+anchor).evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}))
   await check(name);await p.screenshot({path:folder+'/'+name+'.png'})
 }
 await p.addStyleTag({content:'html{scroll-behavior:auto!important}'})
 await shot('desktop')
 for(let id of ['R1','R2','R3']){
   await p.click('#case [data-key="'+id+'"]')
   assert.equal(await p.locator('#open').getAttribute('href'),'多视图实验室.html#'+id)
   for(let key of ['skin','clay']){
    await p.click('#mode [data-key="'+key+'"]')
    for(let angle of ['0','-36','-87']){
     await p.click('#angle [data-key="'+angle+'"]')
     await check(id+key+angle)
    }
   }
 }
 await p.click('#sideLab summary')
 for(const e of ['generic','chin','half','upper']){
    await p.click('#sideModes [data-key="'+e+'"]')
    assert.equal(await p.locator('#sectionLine circle').count(),10)
 }
 assert.ok((await p.locator('#zMarks').innerText()).includes('+2.29'))
 await shot('section','sideLab')
 await p.check('#sideZoom');await shot('enlarged','sideLab')
 await p.click('#sideLab summary')
 await p.click('#redetect summary')
 for(let id of ['R1','R2','R3']){
   await p.click('#reCase [data-key="'+id+'"]')
   for(let k of ['clay','skin']){
     await p.click('#reMode [data-key="'+k+'"]')
     for(let q of ['base','edits','single','fused']){
       await p.click('#variant [data-key="'+q+'"]')
       assert.equal(await p.locator('#map path').count(),4)
       assert.equal(await p.locator('#byZone .selected').count(),6)
       assert.ok((await p.textContent('#where')).startsWith(id))
       assert.equal(await p.locator('#mode [aria-pressed=true]').getAttribute('data-key'),k)
     }
   }
   if(id==='R3')await shot('trace','redetect')
 }
 await p.click('#reference');assert.equal(await p.locator('#map .r').isVisible(),false)
 await p.click('#reference');assert.equal(await p.locator('#map .r').isVisible(),true)
 await p.click('#redetect summary')
 await p.locator('#faces button').first().click()
 assert.equal(await p.locator('dialog[open]').count(),1);await p.keyboard.press('Escape')
 for(let k of ['Q7','P4','D6','T8','J3']){
   await p.click('#people [data-key="'+k+'"]')
   await p.click('#mask [data-key="1"]')
   for(let m of ['single','synth','renderScalp','generatedAsPhoto']){
     await p.selectOption('#condition',m)
     assert.ok((await p.textContent('#readout')).includes(k))
     assert.equal(await p.locator('#contours polyline').count(),4)
   }
 }
 await p.click('#mask [data-key="0"]');await p.click('[data-choice=single]')
 await shot('contours','head')
 for(let a of ['eye','nose','brow','jaw','mouth','core'])await p.click('#area [data-key="'+a+'"]')
 await shot('diagnostics','diagnosis')
 for(const q of ['brow','jaw','nose','eye','core','mouth'])await p.click('#parts [data-key="'+q+'"]')
 await p.click('#sampling summary')
 assert.ok((await p.textContent('#sampleText')).includes('303 / 379'))
 await shot('sampling','sampling')
 await p.click('#sampling summary')

 if(process.env.COMPLETE||process.env.DEPTH){
   const depth=async tag=>{
    await shot(tag,'depthGroup')
    assert.ok(await p.locator('#depthFigures rect').count()>1000)
   }
   await depth('depth');await shot('effects','effects')
   for(const method of ['seed','rim','rimThree','known','volume','three']){
     await p.selectOption('#depthCase',method)
     for(const key of ['abs','delta','signed'])await p.click('#depthStyle [data-key="'+key+'"]')
   }
   await depth('signed')
   await p.click('#depthStyle [data-key=delta]')
   await depth('delta')
   await p.click('#postures summary')
   await shot('paired','postures')
   await p.click('#postures summary')
 }
 if(process.env.COMPLETE){
    assert.ok((await p.locator('#native').innerText()).includes('90'))
    assert.ok((await p.locator('#synthetics').innerText()).includes('880'))
    await shot('external','outside')
    await shot('tips','protocol')
 }
 await p.click('#mode [data-key=skin]')
 await p.click('#angle [data-key="0"]')
 for(const width of [968,820,768,428,390,360,320]){
   await p.setViewportSize({width,height:844})
   await shot('m'+width,'top')
   if((process.env.COMPLETE||process.env.DEPTH)&&width<=390){
     await shot('depth'+width,'depthGroup')
     await p.click('#sideLab summary');await shot('side'+width,'sideLab');await p.click('#sideLab summary')
     if(width===320)await shot('effects320','effects')
     if(width===390){await p.click('#postures summary');await shot('paired390','postures');await p.click('#postures summary')}
   }
   if(width<=390){await p.click('#redetect summary');await shot('trace'+width,'redetect');await p.click('#redetect summary')}
   if(width===390){await shot('mobile-shapes','head');await shot('mobile-diag','diagnosis');await shot('mobile-pins','sampling')}
 }
 fs.writeFileSync(folder+'/checks.json',JSON.stringify(out,null,2))
},{width:1410,height:940,offline:true})

