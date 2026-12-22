// The comparison must use actual user geometry, keep history intact,
// and never import reference pixels into the rendered or saved model.
import {run} from './driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {hairStyles} from '../src/lib/groom-styles.js'

const packed=JSON.parse(fs.readFileSync('kit/groom.js','utf8').slice('Object.assign(globalThis.FORMA_ASSETS,'.length,-3))
const library=JSON.parse(gunzipSync(Buffer.from(packed['plates.bin'],'base64')))
const hashes=JSON.parse(fs.readFileSync('engine/open/turns/design-hashes.json'))
assert.deepEqual(Object.keys(library.plates),Object.keys(hashes))
for(const [key,p] of Object.entries(library.plates)){
   assert.equal(p.source,hashes[key])
   const input=Buffer.from(p.front,'base64')
   assert.equal(input.toString('ascii',1,4),'PNG')
   assert.equal(input.readUInt32BE(16),[9,17].includes(+key)?582:627)
   const thumb=Buffer.from(p.src,'base64')
   assert.equal(thumb.toString('utf8',8,12),'WEBP')
   assert.equal(p.traces.length,3)
   assert.equal(p.frames.length,3)
   for(const [x,y,s,lo,hi] of p.frames){
      assert(x>lo&&x<hi&&s>0&&s<.01&&y>0&&y<1&&lo>=0&&hi<=1)
   }
   for(const face of p.traces){
     assert(face.length>0)
     for(const path of face){
       assert(path.length>=4&&path.length%2===0)
       assert(path.every(t=>Number.isFinite(t)&&Math.abs(t)<400))
     }
   }
}
const [file='Forma.html',str='16',folder='qa/live-turns']=process.argv.slice(2)
const id=+str
fs.mkdirSync(folder,{recursive:true})
await run(file,async(page,ctx,errors)=>{
 page.setDefaultTimeout(180000)
 await page.waitForFunction(()=>window.formaReady)
 const output=name=>folder+'/'+id+'-'+name+'.png'
 const el=k=>page.locator('[data-act="'+k+'"]').first()
 async function settings(){
    const [dl]=await Promise.all([page.waitForEvent('download'),
      page.evaluate(()=>document.querySelector('[data-act=save]').click())])
    const copy=JSON.parse(fs.readFileSync(await dl.path())).settings
    await dl.delete()
    return copy
 }
 const dialog=page.locator('dialog.turn-sheet')
 const ready=async()=>page.waitForFunction(()=>!!document.querySelector('dialog.turn-sheet [data-save]:enabled'))
 const stable=async()=>dialog.evaluate(d=>d.scrollWidth-d.clientWidth<3)
 const state=await settings()
 await el('checkTurns').click()
 await ready()
 assert(await stable())
 const selected=dialog.locator('select')
 assert.equal(+await selected.inputValue(),id)
 const option=i=>dialog.locator('[data-style-view="'+i+'"]')
 const capture=async(name)=>{
    await page.waitForTimeout(180)
    await page.screenshot({path:output(name)})
 }
 const bits=()=>dialog.locator('canvas').evaluateAll(canvases=>canvases.map(c=>{
    const h=c.height-640,d=c.getContext('2d').getImageData(0,h,512,640).data
    let ink=0,check=0
    for(let k=0;k<d.length;k+=4){
       if(d[k]<134&&d[k+1]<134&&d[k+2]<134)ink++
       check=Math.imul(check^d[k]^d[k+1]<<8^d[k+2]<<16,16777619)
    }
    return {ink,check,height:c.height}
 }))
 assert.equal((await bits()).filter(b=>b.ink>8200&&b.height===1292).length,3)
 await capture('paired')
 await option(2).click();await ready()
 const clean=await bits()
 if(id===16){
   const hem=await dialog.locator('canvas').first().evaluate(c=>{
      const d=c.getContext('2d').getImageData(0,c.height-12,c.width,12).data
      let fabric=0,tips=0
      for(let k=0;k<d.length;k+=4){
         if(Math.min(d[k],d[k+1],d[k+2])>233)fabric++
         if(Math.max(d[k],d[k+1],d[k+2])<115)tips++
      }
      return {fabric,tips}
   })
   console.log('Long view at bottom edge',hem)
   assert(hem.fabric>500&&hem.tips<5,'Long hair must end over fabric within this frame')
 }
 assert.equal(new Set(clean.map(b=>b.check)).size,3)
 assert(await selected.isDisabled())
 await option(1).click();await ready()
 const outline=await bits()
 assert(outline.every((b,i)=>b.check!==clean[i].check))
 await capture('contour')
 await option(3).click();await ready()
 const slider=dialog.locator('input[type=range]')
 const move=async v=>slider.evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},v)
 await move(0)
 assert.deepEqual(await bits(),clean)
 await move(100)
 const aligned=await bits()
 assert(aligned.every((b,i)=>b.ink>6000&&b.check!==clean[i].check))
 await move(50)
 assert((await bits()).every((b,i)=>b.check!==clean[i].check&&b.check!==aligned[i].check))
 await capture('wipe')
 const halfway=await bits()
 for(const [i,to] of [[1,.27],[2,.84],[0,.50]]){
   const box=await dialog.locator('[data-turn="'+i+'"] canvas').boundingBox()
   await page.mouse.move(box.x+box.width*.44,box.y+box.height*.45)
   await page.mouse.down()
   await page.mouse.move(box.x+box.width*to,box.y+box.height*.45,{steps:6})
   await page.mouse.up()
   assert(await dialog.isVisible())
   assert(Math.abs(Number(await slider.inputValue())-100*to)<=1)
   if(i)assert((await bits()).every((b,k)=>b.check!==halfway[k].check))
 }
 await move(50)
 await slider.focus();await page.keyboard.press('ArrowRight')
 assert.equal(await slider.inputValue(),'51')
 await page.keyboard.press('ArrowLeft')
 assert.deepEqual(await bits(),halfway)
 await option(1).click();await ready()
 const other=id===7?16:7
 await selected.selectOption(String(other))
 await ready()
 const changed=await bits()
 assert(changed.every((b,i)=>b.check!==outline[i].check))
 await option(2).click();await ready()
 assert.deepEqual(await bits(),clean)
 await option(0).click();await ready()
 await selected.selectOption(String(id));await ready()
 const [picture]=await Promise.all([page.waitForEvent('download'),dialog.locator('[data-save]').click()])
 const bytes=fs.readFileSync(await picture.path())
 assert.equal(picture.suggestedFilename(),'Forma-发型三视图.png')
 assert.equal(bytes.readUInt32BE(16),1608)
 assert.equal(bytes.readUInt32BE(20),1417)
 fs.writeFileSync(output('export'),bytes)
 await picture.delete()
 await page.setViewportSize({width:390,height:800})
 assert(await stable())
 await capture('mobile')
 await option(3).click();await ready()
 assert(await stable())
 await move(71)
 await capture('narrow')
 await page.keyboard.press('Escape')
 await dialog.waitFor({state:'detached'})
 await page.setViewportSize({width:1460,height:946})
 assert.deepEqual(await settings(),state)
 await el('lift:high').click()
 const edited=await settings()
 assert.notEqual(edited.values.bulk,state.values.bulk)
 await el('checkTurns').click();await ready()
 await option(2).click();await ready()
 assert((await bits()).every((b,i)=>b.check!==clean[i].check))
 await dialog.locator('[data-turn="1"]').click()
 await dialog.waitFor({state:'detached'})
 assert.deepEqual(await settings(),edited)
 await el('checkTurns').click()
 await dialog.locator('[data-dismiss]').click()
 await dialog.waitFor({state:'detached'})
 assert.deepEqual(await settings(),edited)
 assert.equal(errors.length,0)
 console.log('Live hair comparison',hairStyles[id][0],clean,'restored after resize, switch, export, angle and cancel')
},{offline:true,hash:'#cut='+id,width:1460,height:946})
