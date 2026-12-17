// A true touchStart / touchMove / touchEnd exercise. Public artifacts have no
// probe, so replay the pixel locations recorded on the matched QA build.
import {run}from './driver.mjs'
import fs from'node:fs'
import assert from'node:assert/strict'
const site=process.env.SITE||'build/v75/web75N',prod=process.env.PUBLIC==='1'
const dir='qa/v75/'+(process.env.TEST||(prod?'pointRelease':'pointProof'))
fs.mkdirSync(dir,{recursive:true})
const coordFile=process.env.COORDS||'qa/v75/pointProof/inputs.json'
const coords=prod?JSON.parse(fs.readFileSync(coordFile)):{}
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(380000)
 await p.waitForFunction(()=>window.formaReady)
 const pick=k=>p.locator('[data-photo="'+k+'"]').first().click()
 const ready=async()=>{
   await p.waitForFunction(()=>!document.querySelector('.ph-busy'))
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   assert.equal(await p.locator('#ph-error').evaluate(el=>el.hidden?'':el.textContent),'')
   assert.deepEqual(errors,[])
 }
 const pic=async name=>{await p.screenshot({path:dir+'/'+name+'.png'});console.log(name)}
 if(!await p.locator('#ph-src').count())await p.evaluate(()=>document.querySelector('[data-act="fitPhoto"]').click())
 const next=p.waitForEvent('filechooser')
 await pick('front');await(await next).setFiles('qa/v75/inputs/R2.jpeg')
 const meta=p.locator('#ph-participating')
 await meta.waitFor({state:'attached'});await ready()
 const used=async()=>+(await meta.getAttribute('data-active'))
 const full=await used();assert.ok(full>400)
 const option=p.locator('#ph-rimOnly')
 await option.check();await ready()
 const thin=await used();assert.equal(thin,139)
 await pic('option')
 await p.locator('#ph-check summary').click()
 const cb=p.locator('#ph-src')
 const cdp=await ctx.newCDPSession(p)
 async function gesture(group,id,touch,dy=17){
   await pick('local:'+group);await ready()
   const box=await cb.boundingBox()
   const tag=(touch?'mobile':'desktop')+group
   if(!prod){
      const a=await cb.evaluate(el=>el.probe().points)
      const mark=id?a.find(z=>z[0]===id):a.find(t=>t[1]>15&&t[2]>45&&t[1]<box.width-15&&t[2]<box.height-60)
      assert.ok(mark,JSON.stringify(a));coords[tag]=[box.x+mark[1],box.y+mark[2],mark[0]]
   }
   const [x,y,j]=coords[tag]
   assert.ok(x>box.x&&y>box.y&&x<box.x+box.width&&y<box.y+box.height,JSON.stringify({box,x,y}))
   console.log('input',tag,j,x,y)
   if(touch){
     await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
     const input=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:0,x,y,radiusX:2,radiusY:2,force:.85}]})
     await input('touchStart',y);await input('touchMove',y+dy*.5);await input('touchMove',y+dy);await input('touchEnd')
     await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false})
   }else{
     await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+dy,{steps:4});await p.mouse.up()
   }
   await ready()
   assert.match(await p.locator('[data-photo="local:'+group+'"]').textContent(),/已调 1/)
   if(!prod){
     const edits=await cb.evaluate(el=>el.probe().points.filter(x=>x[3]).map(x=>x[0]))
     assert.deepEqual(edits,[j])
   }
   if(group===8)assert.doesNotMatch(await p.locator('[data-photo="local:7"]').textContent(),/已调/)
   if(group===9){assert.equal(await used(),thin+1);assert.equal(await meta.getAttribute('data-extra'),'1')}
   await pic(tag)
   if(!prod)fs.writeFileSync(coordFile,JSON.stringify(coords,null,2))
   await pick('localClear');await ready()
   assert.equal(await used(),thin)
   assert.doesNotMatch(await p.locator('#ph-check').textContent(),/已调 /)
 }
 await gesture(8,14,false,23)
 await gesture(9,null,false)
 await pick('local:-1')
 await p.setViewportSize({width:390,height:844})
 await ready()
 await gesture(8,14,true,15)
 await gesture(9,null,true,12)
 await pick('local:-1')
 await option.uncheck();await ready()
 assert.equal(await used(),full)
 await pic('mobile')
 await pick('apply');await p.waitForFunction(()=>!document.querySelector('#photoWorkspace[open]'))
 fs.writeFileSync(dir+'/success.json',JSON.stringify({prod,thin,full,errors,coords},null,2))
 console.log('verified',prod,thin,full)
},{width:1440,height:928,offline:site.endsWith('.html')})
