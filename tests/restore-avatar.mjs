// Reopen a real saved profile with no fitting session in memory. This
// exercises the public file picker, including validation of the warp.
import fs from 'node:fs'
import assert from 'node:assert/strict'
export async function restoreAvatar(page,profile){
 const base=page.url().split('#')[0]
 await page.goto('about:blank')
 await page.goto(base+'#editor')
 await page.waitForFunction(()=>window.formaReady)
 assert.equal(await page.locator('[data-photo=front]').count(),0)
 const save=async()=>{
   const [download]=await Promise.all([page.waitForEvent('download'),
        page.evaluate(()=>document.querySelector('[data-act=save]').click())])
   const data=JSON.parse(fs.readFileSync(await download.path()))
   await download.delete()
   return data.settings
 }
 const clean=await save()
 assert.notDeepEqual(clean.character,profile.settings.character)
 await page.locator('#choose').setInputFiles({
    name:'头部参数 重载.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(profile))
 })
 await page.waitForFunction(()=>document.querySelector('#toast').textContent==='已载入形态与渲染参数')
 const restored=await save()
 const want=profile.settings,keys=Object.keys(want.values)
 assert.deepEqual(restored.character,want.character)
 const missed=keys.filter(k=>!Number.isFinite(restored.values[k])||
        Math.abs(restored.values[k]-want.values[k])>1e-7)
 assert.deepEqual(missed,[],'Changed controls after reload: '+missed.join(', '))
 for(const k of ['feminine','photoFeminine','chinWidth','browThick','browLight','cutStyle','earReveal','sideTuck','fringeDrop','frontEdge','cornerEdge','bulk']){
   assert(Number.isFinite(want.values[k]),k)
   assert.equal(restored.values[k],want.values[k],k)
 }
 console.log('Fresh tab restored',keys.length,'controls and',want.character.nodes.length,'deformation nodes')
}
