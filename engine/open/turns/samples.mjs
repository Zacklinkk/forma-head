// Follow the same links as the gallery with networking disabled.
// No editor hooks, pre-applied presets, manual labels or guide data.
// The reference views are not opened until after the model is applied.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {run} from '../../../tests/driver.mjs'

const [file='deliver/Forma.html',name='applied',list='7,15,18,8,10,16,9,11,17']=process.argv.slice(2)
assert(/^[\w-]+$/.test(name))
const directory=path.join('qa/turns/analysis',name)
fs.mkdirSync(directory,{recursive:true})
const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex')
// Record the comparison on the public photo canvas, before applying.
// Use the real form controls and leave all face and camera values alone.
async function comparison(page,dest){
 const proof=await page.evaluate(async()=>{
   const panel=document.querySelector('#ph-lock-fit')
   const canvas=document.querySelector('#ph-model')
   const rows=()=>Array.from(panel.querySelectorAll('tbody tr'),el=>({
     key:el.dataset.lock,name:el.cells[0].textContent,initial:+el.cells[1].textContent,current:+el.cells[2].textContent
   }))
   if(panel.hidden||!rows().length)return null
   const inputs=[...panel.querySelectorAll('label:not([hidden]) input')]
   if(!inputs.length||inputs.some(el=>!el.checked))throw Error('Unexpected default state')
   const frame=async()=>{
      for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
      if(!canvas.dataset.frame||!canvas.width||!canvas.height)throw Error('Empty frame')
      return canvas.toDataURL('image/webp',.96)
   }
   const values=rows(),after=await frame()
   for(const input of inputs)input.click()
   const before=await frame()
   if(rows().some(x=>x.current!==x.initial))throw Error('Controls did not reset')
   for(const input of inputs)input.click()
   const restored=await frame()
   if(JSON.stringify(rows())!==JSON.stringify(values))throw Error('Different restored settings')
   return {values,before,after,restored}
 })
 if(!proof)return []
 const {before,after,restored,values}=proof
 assert(values.length<=6&&values.every(x=>Number.isFinite(x.initial)&&Number.isFinite(x.current)))
 for(const [j,image]of [before,after].entries()){
   const raw=Buffer.from(image.split(',')[1],'base64')
   assert(raw.length>4096)
   fs.writeFileSync(dest+'-locks-'+j+'.webp',raw)
 }
 console.log('Volume comparison',values.map(v=>v.key+'='+v.current).join(' '),
    before===after?'unchanged':'changed',after===restored?'replayed':'redrawn')
 return values
}
for(const key of list.split(',')){
 assert(/^(7|8|9|10|11|15|16|17|18)$/.test(key))
 const dest=path.join(directory,key)
 const info=dest+'.json',angles=[0,90,180]
 const existing=fs.existsSync(info)&&JSON.parse(fs.readFileSync(info))
 if(existing?.hash===hash&&existing.locks&&
    (!existing.locks.length||[0,1].every(j=>fs.existsSync(dest+'-locks-'+j+'.webp')))&&
    angles.every(a=>fs.existsSync(dest+'-'+a+'.webp')))continue
 console.log('Starting',key)
 await run(file,async(page,ctx,errors)=>{
   page.setDefaultTimeout(270000)
   const external=[]
   page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(new URL(r.url()).hostname)})
   await page.waitForFunction(()=>window.formaReady)
   assert(!await page.evaluate(()=>window.lab||window.calibrate||window.FORMA_INCOMPLETE))
   await page.waitForFunction(()=>!document.querySelector('.ph-busy')&&(
     document.querySelector('#ph-timing')?.dataset.ms&&document.querySelector('[data-photo=apply]:enabled')||
     document.querySelector('#ph-error:not([hidden])')))
   if(await page.locator('#ph-error').isVisible())throw Error(await page.locator('#ph-error').innerText())
   const text=sel=>page.locator(sel).first().textContent()
   const base=await text('#ph-gender option:checked')
   const detected=await text('#ph-style option:checked')
   assert.match(base,/自动/)
   assert.match(detected,/自动/)
   const auxiliary=await text('#ph-gnm-state')
   const act=k=>page.evaluate(k=>{
     const el=document.querySelector('[data-act="'+k+'"]')
     if(!el||el.disabled)throw Error('Missing action '+k)
     el.click()
   },k)
   console.log('Detected',key,base,detected,auxiliary)
   const locks=await comparison(page,dest)
   await page.locator('[data-photo=apply]').first().click()
   await page.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
   const [dl]=await Promise.all([page.waitForEvent('download'),act('save')])
   const {settings:{values:v,character}}=JSON.parse(fs.readFileSync(await dl.path()))
   await dl.delete()
   assert.equal(v.feminine,base.includes('女性')?1:0)
   assert.equal(v.photoFeminine,0)
   assert(character.nodes.length>0)
   assert([v.browThick,v.browLight,v.cutStyle].every(Number.isFinite))
   await act('tab:hair')
   await page.waitForSelector('[data-act=checkTurns]')
   await act('checkTurns')
   await page.waitForSelector('dialog.turn-sheet [data-save]:enabled')
   await page.locator('dialog.turn-sheet [data-style-view="2"]').click()
   await page.waitForSelector('dialog.turn-sheet [data-save]:enabled')
   const views=await page.locator('dialog.turn-sheet [data-turn] canvas').evaluateAll(items=>
     items.map(c=>[c.width,c.height,c.toDataURL('image/webp',.95)]))
   assert.equal(views.length,3)
   assert.equal(new Set(views.map(v=>v[2])).size,3)
   for(const [i,[w,h,url]] of views.entries()){
      assert.equal(w,512);assert.equal(h,640)
      assert.match(url,/^data:image\/webp;base64,/)
      const raw=Buffer.from(url.split(',')[1],'base64')
      assert(raw.length>8000)
      fs.writeFileSync(dest+'-'+angles[i]+'.webp',raw)
   }
   assert.equal(errors.length,0);assert.deepEqual(external,[])
   for(const {key:k,current}of locks)assert(Math.abs(v[k]-current)<.00051,'Did not apply '+k)
   const result={hash,base,detected,auxiliary,locks,feminine:v.feminine,browThick:v.browThick,browLight:v.browLight}
   fs.writeFileSync(info,JSON.stringify(result,null,2)+'\n')
   console.log('Applied',key,base,detected,views.map(q=>q[2].length))
 },{offline:true,hash:'#sample='+key,width:1420,height:908})
}
