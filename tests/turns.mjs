import {run} from './driver.mjs'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const src=process.argv[2]||'qa/turns/analysis/Forma-Hair.html'
const dir=process.argv[3]||'qa/turns/album'
fs.mkdirSync(dir,{recursive:true})
await run(src,async(page,ctx,errors)=>{
 const act=async (group,j)=>page.locator('#'+group+' button').nth(j).click()
 const ready=async()=>page.evaluate(async()=>{
   const images=[...document.querySelectorAll('nav img,article img')]
   await Promise.all(images.map(e=>e.decode()))
   if(images.some(e=>!e.naturalWidth))throw Error('Blank plate')
   return {w:document.documentElement.scrollWidth,cap:innerWidth,heading:document.title,
    start:document.querySelector('#go').getAttribute('href'),num:images.length}
 })
 const ids=[7,15,18,8,10,16,9,11,17]
 const kit=fs.readFileSync('kit/groom.js','utf8')
 const packed=JSON.parse(kit.slice('Object.assign(globalThis.FORMA_ASSETS,'.length,-3))
 const {plates}=JSON.parse(gunzipSync(Buffer.from(packed['plates.bin'],'base64')))
 const modes=await page.locator('#switch button').count()
 let matched=0
 if(process.argv[5]==='applied')assert.equal(modes,6)
 assert([5,6].includes(modes))
 const snap=async name=>page.screenshot({path:dir+'/'+name+'.png',fullPage:true})
 for(let j=0;j<9;j++){
  await act('cuts',j)
  for(let k=0;k<modes;k++){
   await act('switch',k)
   const state=await ready()
   assert.equal(state.start,'./Forma.html#'+(k>=4?'sample=':'cut=')+ids[j])
   assert.equal(state.num,k===4?11:k===0||k===5?13:15)
   if(k!==5)assert(await page.locator('#strand').isHidden())
   if(k===5){
     const panel=page.locator('#strand')
     if(await panel.isVisible()){
       matched++
       const rows=await panel.locator('tbody tr').evaluateAll(nodes=>nodes.map(r=>[...r.cells].map(c=>c.textContent)))
       assert(rows.length>0&&rows.length<=6&&rows.every(r=>r[0]&&r[0]!=='undefined'&&Number.isFinite(+r[1])&&Number.isFinite(+r[2])))
       const sources=await panel.locator('img').evaluateAll(async imgs=>{
         await Promise.all(imgs.map(el=>el.decode()))
         return imgs.map(el=>el.src)
       })
       assert.equal(sources.length,2)
       if(rows.some(([,a,b])=>a!==b))assert.notEqual(sources[0],sources[1])
       await panel.locator('button').first().click()
       assert.equal(await page.locator('#full').getAttribute('src'),sources[0])
       await page.locator('#close').click()
     }
     const loaded=await page.locator('#result img').evaluateAll(all=>new Set(all.map(i=>i.src)).size)
     assert.equal(loaded,3)
     assert.match(await page.locator('#actual').innerText(),/自动拟合/)
   }
   assert.equal(state.w,state.cap)
   if(k===4){
     const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#save')])
     const bytes=fs.readFileSync(await dl.path())
     assert.equal(dl.suggestedFilename(),'front.png')
     assert.equal(bytes.readUInt32BE(16),[9,17].includes(ids[j])?582:627)
     assert(bytes.equals(Buffer.from(plates[ids[j]].front,'base64')),'Mismatch in photo input '+ids[j])
     await dl.delete()
   }
   if((j===0&&k===0)||(j===5&&k!==0)||(j===8&&k===2))await snap('plate-'+j+'-'+k)
  }
 }
 if(process.argv[5]==='applied')assert(matched>=5,'Insufficient examples with matched hair controls')
 console.log('Compared the photo UI settings for',matched,'applied models')
 await act('switch',0)
 await page.locator('#measure summary').click()
 await page.waitForSelector('#areas canvas')
 for(let j=0;j<9;j++){
    await act('cuts',j)
    for(const v of ['previous','recent']){
       await page.locator('#'+v).click()
       const areas=await page.locator('#areas canvas').evaluateAll(cs=>cs.map(c=>Number(c.dataset.score)))
       assert.equal(areas.length,3)
       assert(areas.every(s=>s>0&&s<=1))
       if(j===5&&v==='recent')await page.locator('#measure').screenshot({path:dir+'/areas.png'})
    }
 }
 await page.locator('#measure summary').click()
 await page.locator('#view').click()
 assert(await page.locator('#modal').isVisible())
 await page.keyboard.press('Escape')
 const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#save')])
 assert.deepEqual(fs.readFileSync(await dl.path()),fs.readFileSync(process.argv[4]||'qa/turns/ideal/17.png'))
 await page.keyboard.press('ArrowRight')
 assert.equal((await ready()).start,'./Forma.html#cut=7')
 for(const [width,height] of [[1024,768],[390,844],[320,590]]){
    await page.setViewportSize({width,height})
    await page.locator('#measure summary').click()
    await page.waitForSelector('#areas canvas')
    assert((await ready()).w<=width+1)
    await page.locator('#measure summary').click()
    for(let j of [4,8])for(let k of (modes===6?[0,2,4,5]:[0,2,4])){
      await act('cuts',j);await act('switch',k)
      const state=await ready()
      if(width===390&&j===8)await snap('mobile-'+k)
      assert(state.w<=width+1,'overflow '+width+' => '+state.w)
    }
 }
 console.log('9 cuts × '+modes+' modes, 54 outline plots, file and hashes, 3 viewport widths, PNG download, 9 front-panel inputs, zoom, keyboard OK')
},{width:1500,height:916,offline:true})
