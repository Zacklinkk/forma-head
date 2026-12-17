import {run}from './driver.mjs'
import fs from'node:fs'
import assert from'node:assert/strict'
const site=process.argv[2]||'build/dev74',mob=process.argv.includes('mob'),offline=site.endsWith('.html')
const dir='qa/'+(process.env.FOLDER||'outline74')+(mob?'mob':'')
fs.mkdirSync(dir,{recursive:true})
const report={}
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(170000)
 await p.waitForFunction(()=>window.formaReady)
 const go=k=>p.locator('[data-photo="'+k+'"]').click()
 const wait=async()=>{
   await p.waitForFunction(()=>!document.querySelector('.ph-busy'))
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
   if(await p.isVisible('#ph-error'))throw Error(await p.innerText('#ph-error'))
 }
 async function shot(key){
   await wait()
   const info=report[key]=await p.evaluate(()=>{
    const el=document.querySelector('#ph-src'),get=id=>document.querySelector('#'+id)
    const rect=el.getBoundingClientRect(),pr=el.probe?.()
    return {
      tags:{...get('ph-head').dataset},top:pr?.head?.handles.find(g=>g[0]===0),marks:pr?.head?.handles.length,
      rect:[rect.x,rect.y,rect.width,rect.height],
      values:document.querySelectorAll('.ph-values>div').length,info:get('ph-headSummary').textContent,
      overflow:[...document.querySelectorAll('.ph-cell,.ph-options,.ph-hud,.ph-caption,#ph-points,.ph-views,.ph-windows,#ph-control,.ph-legend')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className||e.id)
    }
   })
   await p.screenshot({path:dir+'/'+key+'.png'})
   console.log(key,JSON.stringify(info))
   assert.deepEqual(info.overflow,[])
   return info
 }
 if(!await p.isVisible('#photoWorkspace'))await p.locator('[data-act=fitPhoto]').first().evaluate(el=>el.click())
 const choose=async f=>{
  await p.setInputFiles('#ph-file',f)
  await p.waitForFunction(()=>!document.querySelector('#ph-stats').hidden||!document.querySelector('#ph-error').hidden)
  await wait()
 }
 await choose(process.env.INPUT||'source/head/reference.jpg')
 const a=await shot('first')
 assert.ok(+a.tags.samples>75)
 assert.ok(+a.tags.hair>25||process.env.INPUT)
 if(process.env.QUICK)return
 await go('mask');await go('bare')
 await p.locator('#ph-evidence summary').click()
 await shot('bare')
 await go('lines')
 await shot('lines')
 if(process.env.NOEDIT)return
 await go('lines');await go('mask')
 const [x,y,w,h]=a.rect
 const point=a.top||[0,w*.494,h*(mob?.222:.158)]
 const X=x+point[1],Y=y+point[2]
 await p.mouse.move(X,Y);await p.mouse.down()
 await p.mouse.move(X,Y+(mob?10:19),{steps:6})
 await p.mouse.up()
 const ed=await shot('edit')
 assert.equal(ed.tags.edit,'1')
 if(process.env.VERIFY){
   await go('verify');const again=await shot('verified')
   assert.equal(again.tags.edit,'1')
   await go('lines')
   const overlay=await shot('checkedLines')
   assert.equal(overlay.tags.edit,'1')
   assert.ok((await p.locator('#ph-tip .ph-blue').innerText()).includes('渲染标点'))
   await go('lines')
 }
 await go('clearHead')
 const restored=await shot('after')
 assert.equal(restored.tags.edit,'0')
 if(process.env.OMIT){
   await go('omit')
   const quick=await p.evaluate(()=>{
    const s=document.querySelector('#ph-src').probe?.()
    if(!s?.head)return
    return s.head.handles.filter(([id])=>s.head.obs[id]?.kind==='skin').sort(([i],[j])=>Math.abs(i-45)-Math.abs(j-45))[0]
   })
   const u=x+(quick?.[1]??w*.845),v=y+(quick?.[2]??h*.49)
   await p.mouse.move(u,v-8);await p.mouse.down()
   await p.mouse.move(u,v+16,{steps:5});await p.mouse.up()
   const mark=await shot('omit')
   assert.ok(+mark.tags.omit>=1&&+mark.tags.skin<+restored.tags.skin)
   await go('omitUndo');const prev=await shot('undoOmission')
   assert.deepEqual(prev.tags,restored.tags);assert.equal(prev.tags.omit,'0')
   assert.equal(prev.values,restored.values)
   assert.deepEqual(prev.top,restored.top)
   await go('omit');await go('mask')
 }
 if(process.env.SAVE){
   const dl=p.waitForEvent('download')
   await go('download')
   const glb=await dl
   await glb.saveAs(dir+'/head.glb')
   const data=fs.readFileSync(dir+'/head.glb')
   assert.equal(data.readUInt32LE(0),0x46546c67)
   const meta=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString())
   report.names=meta.nodes.map(n=>n.name)
   assert.ok(report.names.includes('Parted groom')&&report.names.includes('Titanium rim'))
   console.log('EXPORT',data.length,report.names.slice(-20))
   await wait()
   await shot('export')
   await go('apply')
   await p.waitForFunction(()=>!document.querySelector('#photoWorkspace'))
   await p.waitForFunction(()=>!document.querySelector('#loading')||document.querySelector('#loading').hidden)
   await p.screenshot({path:dir+'/applied.png'})
 }
 report.req=await p.evaluate(()=>performance.getEntriesByType('resource').filter(v=>/^https?:/.test(v.name)).length)
 if(offline)assert.equal(report.req,0)
 assert.deepEqual(errors,[])
 fs.writeFileSync(dir+'/result.json',JSON.stringify(report,null,2))
},{width:mob?390:1400,height:mob?844:910,offline})
