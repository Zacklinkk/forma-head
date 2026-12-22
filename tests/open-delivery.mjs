// Run against a fully extracted release, outside the source checkout.
// Both actions navigate from the real gallery through local file: URLs.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {run} from './driver.mjs'
import {restoreAvatar} from './restore-avatar.mjs'

const folder=path.resolve(process.argv[2]||'deliver')
const editor=fs.realpathSync(path.join(folder,'Forma.html'))
const gallery=path.join(folder,'Forma-Hair.html')
const timeout=240000
await run(gallery,async(page,ctx,errors)=>{
 const external=[]
 ctx.on('request',r=>{if(/^https?:/.test(r.url()))external.push(new URL(r.url()).hostname)})
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
 const go=async(hash)=>{
   const [target]=await Promise.all([ctx.waitForEvent('page',{timeout}),page.locator('#go').click()])
   target.setDefaultTimeout(timeout)
   await target.waitForURL(u=>u.protocol==='file:'&&u.hash==='#'+hash,{timeout})
   assert.equal(fs.realpathSync(fileURLToPath(target.url())),editor)
   await target.waitForFunction(()=>window.formaReady)
   assert.equal(await target.evaluate(()=>Boolean(window.lab||window.calibrate||window.FORMA_INCOMPLETE)),false)
   return target
 }
 const choose=async title=>page.locator('#cuts button').filter({hasText:title}).click()
 await choose('薄刘海马尾')
 const preset=await go('cut=17')
 const card=preset.locator('[data-act="groom:17"]').first()
 await card.waitFor()
 assert.match(await card.getAttribute('class'),/\bactive\b/)
 assert.equal(await preset.locator('[data-photo=front]').count(),0)
 await preset.close()
 await choose('锁骨外翘')
 await page.locator('#switch button').filter({hasText:'照片拟合'}).click()
 const photo=await go('sample=18')
 await photo.waitForFunction(()=>!document.querySelector('.ph-busy')&&(
     document.querySelector('#ph-timing')?.dataset.ms&&document.querySelector('[data-photo=apply]:enabled')||
     document.querySelector('#ph-error:not([hidden])')))
 if(await photo.locator('#ph-error').isVisible())throw Error(await photo.locator('#ph-error').innerText())
 const option=sel=>photo.locator(sel+' option:checked').textContent()
 assert.match(await option('#ph-style'),/自动.*锁骨外翘/)
 assert.match(await option('#ph-gender'),/自动.*女性/)
 await photo.locator('[data-photo=apply]').first().click()
 await photo.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
 const [dl]=await Promise.all([photo.waitForEvent('download'),
    photo.evaluate(()=>document.querySelector('[data-act=save]').click())])
 const profile=JSON.parse(fs.readFileSync(await dl.path()))
 const {settings:{values:v,character}}=profile
 assert.equal(v.feminine,1)
 assert.equal(v.photoFeminine,0)
 assert(character.nodes.length>0)
 await dl.delete()
 await restoreAvatar(photo,profile)
 await photo.close()
 assert.deepEqual(external,[])
 assert.deepEqual(errors,[])
 console.log('Offline from gallery → preset and gallery → auto-fit → apply → save → reopen OK')
},{width:1440,height:928,offline:true})
