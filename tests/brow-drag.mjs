import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run}from'./driver.mjs'
const report=[]
const tag=process.env.OUT||'brow-workshop'
fs.mkdirSync('qa/'+tag,{recursive:true})
await run(process.env.SITE||'build/eyetest',async(page,ctx,errors)=>{
 page.setDefaultTimeout(160000)
 await page.waitForFunction(()=>window.formaReady,null,{timeout:160000})
 const draw=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 const key=k=>page.evaluate(k=>window.lab.press(null,k),k)
 const shot=async k=>{await draw();await page.screenshot({path:'qa/'+tag+'/'+k+'.png'})}
 const read=()=>page.evaluate(()=>{
  const s=window.lab.stage
  const c=window.lab.get().values
  const ij=[...s.brow.handles[0],...s.brow.handles[1]]
  return {p:ij,params:Object.fromEntries(Object.entries(c).filter(([k,v])=>k.startsWith('browK')&&v))}
 })
 const drag=async(k,x,y,s=1)=>{
   const selector='[data-point="'+k+'"][data-sign="'+s+'"]'
   const el=page.locator(selector)
   assert.ok(await el.isVisible(),k)
   const b=await el.boundingBox(),cx=b.x+b.width*.5,cy=b.y+b.height*.5
   const selected=await page.evaluate(([a,b])=>document.elementFromPoint(a,b)?.dataset?.point,[cx,cy])
   assert.equal(selected,k)
   await page.mouse.move(cx,cy);await page.mouse.down()
   await page.mouse.move(cx+x,cy+y,{steps:4});await page.mouse.up();await draw()
   let q=await el.boundingBox()
   const d=[q.x-b.x,q.y-b.y]
   console.log(k,d,[x,y]);report.push({k,d,want:[x,y]})
   return d
 }
 await page.evaluate(()=>{let L=window.lab;Object.assign(L.get().flags,{live:false,hair:false,specs:false});L.markDirty()})
 await key('page:8');await key('browEdit');await draw()
 await shot('before')
 const p=await read()
 const d=await drag('browK5X',19,-25)
 assert.ok(d[0]>11&&d[1]<-19)
 const after=await read()
 assert.ok(after.params.browK5X>.08&&after.params.browK5Y>.1)
 assert.ok(Math.abs(after.p[45]-p.p[45])>1.5)
 assert.ok(Math.abs(after.p[46]-p.p[46])>2.)
 await drag('browK5Up',0,-9)
 await shot('after')
 await key('undo');await draw()
 await key('undo');await draw()
 assert.deepEqual((await read()).p,p.p)
 await key('side:1')
 await drag('browK4X',-11,-13)
 const half=await read()
 assert.deepEqual(half.p.slice(0,54),p.p.slice(0,54))
 await key('browStyle:3');await shot('side')
 assert.deepEqual((await read()).p.slice(0,54),p.p.slice(0,54))
 await key('side:0')
 await key('page:1')
 await draw()
 const moved=await drag('innerEyeX',-7,-5);assert.ok(moved[0]<-5&&moved[1]<-3.3)
 const v=await page.evaluate(()=>window.lab.get().values)
 console.log('medial',v.innerEyeX,v.innerEyeY)
 assert.ok(v.innerEyeX<-.02&&v.innerEyeY>.02)
 await key('page:6');await key('throatZoom');await shot('throat')
 await key('swallow');await draw()
 assert.equal(errors.length,0)
 fs.writeFileSync('qa/'+tag+'/test.json',JSON.stringify(report,null,2))
},{width:1306,height:822})
