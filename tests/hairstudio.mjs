import {run} from './driver.mjs'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
const file=process.argv[2]||'deliver/Forma.html'
const small=process.argv.includes('mobile')
const out='qa/'+(process.env.TAG||'studio')+(small?'-mobile':'')
fs.mkdirSync(out,{recursive:true})
const totals=JSON.parse(fs.readFileSync('qa/auditFinal.json'))
const report={}
await run(file,async(page,ctx,errors)=>{
 page.setDefaultTimeout(180000)
 await page.waitForFunction(()=>window.formaReady)
 const act=k=>page.locator('[data-act="'+k+'"]').first().evaluate(el=>el.click())
 const wait=async()=>{
   await page.waitForFunction(()=>!document.getElementById('pinLabel').textContent.includes('正在梳理'))
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 }
 const shot=async name=>{await wait();await page.screenshot({path:out+'/'+name+'.png'})}
 const adjust=async (k,x)=>{
   const slider=page.locator('#param-'+k)
   assert.equal(await slider.count(),1,k)
   await slider.evaluate((el,x)=>{el.value=x;for(const s of ['input','change'])el.dispatchEvent(new Event(s,{bubbles:true}))},x)
   assert.ok(Math.abs(Number(await slider.inputValue())-x)<.012,k)
 }
 const count=async id=>{
   await wait()
   await page.waitForFunction(()=>document.querySelector('#guideCount')?.innerText.includes('/'))
   const pair=(await page.innerText('#guideCount')).replaceAll(',','').split('/').map(Number)
   assert.ok(pair[0]>5&&pair[1]>=pair[0],id+' guides '+pair)
   return pair
 }
 if((await page.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await act('flag:live')
 await act('tab:hair');await act('guides:1')
 const expected=Object.values(totals).map(a=>a.count)
 for(const id of (small?[6,10,11,0]:[6,1,0,4,3,5,2,7,8,10,9,11])){
   await act('groom:'+id);await wait()
   await act('guides:1')
   const a=report[id]={}
   a.guides=await count(id);assert.equal(a.guides[1],expected[id],id+' total')
   console.log(totals[id].name,a.guides)
   if(id===6){
     await act('hairDetail:1');await wait()
     assert.equal(await page.getAttribute('[data-act="hairDetail:1"]','aria-pressed'),'true')
     a.detail='quick'
     await act('checkWhorl');a.dense=await count(id)
     await adjust('whorlX',.46);await adjust('whorlZ',-.35);await adjust('whorlTwist',-.84)
     await shot('whorl');await act('guideDensity:0');a.sparse=await count(id)
     assert.ok(a.sparse[0]<a.guides[0]&&a.dense[0]>a.guides[0])
     await act('guideDensity:1');await act('checkHair:1')
   }

   if([0,1,6,7,8,9,10,11].includes(id)){
     a.regions=[]
     for(let r=2;r<=(id===9||id===11?5:4);r++){
       await act('guides:'+r)
       a.regions.push(await count(id))
     }
     if([9,11].includes(id))await shot('tail'+id)
     await act('guides:1')
   }
   if(id===0){await adjust('combAcross',.62);await adjust('combBack',-.67);await adjust('combRise',.4);await act('checkHair:3');await shot('drape');await act('checkHair:0')}
   if(id===10){await adjust('templeArc',-.28);await adjust('partLow',.56);a.sideLocks=true;await adjust('frameAngle',.23);await adjust('waveSpace',-.12);await act('checkHair:2');await shot('back')}
 }
 await act('guides:0')
 await act('checkHair:0')
 await act('combMode:1')
 await adjust('combStrength',.48)
 await act('combExit')
 await act('hairDetail:0');await wait()
 assert.equal(await page.getAttribute('[data-act="hairDetail:0"]','aria-pressed'),'true')
 await shot('done')
 const requests=await page.evaluate(()=>performance.getEntriesByType('resource').filter(a=>/^https?:/.test(a.name)).length)
 assert.equal(requests,0);assert.deepEqual(errors,[])
 fs.writeFileSync(out+'/result.json',JSON.stringify(report,null,2))
 console.log('PASS',Object.keys(report).length,'presets')
},{width:small?392:1420,height:small?844:900,offline:true})
