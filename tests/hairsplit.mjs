import {run}from'./driver.mjs'
import fs from 'node:fs'
import {strict as assert}from 'node:assert'
const file=process.argv[2]||'deliver/Forma.html'
const mobile=process.argv.includes('mobile')
const dest='qa/'+(process.env.SPLIT||'hairsplit')+(mobile?'mob':'')
fs.mkdirSync(dest,{recursive:true})
await run(file,async(page,context,err)=>{
 page.setDefaultTimeout(320000)
 await page.waitForFunction(()=>window.formaReady)
 const click=k=>page.locator('[data-act="'+k+'"]').first().evaluate(el=>el.click())
 const settle=async()=>{
  await page.waitForFunction(()=>!document.querySelector('#pinLabel').innerText.includes('正在梳理'))
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 }
 const shot=async name=>{
  await settle()
  const b=await page.screenshot({path:dest+'/'+name+'.png'})
  const measure=await page.evaluate(async s=>{
    let box=document.querySelector('#model').getBoundingClientRect()
    let img=new Image();img.src='data:image/png;base64,'+s;await img.decode()
    let c=document.createElement('canvas')
    c.width=box.width;c.height=box.height
    const ctx=c.getContext('2d');ctx.drawImage(img,-box.x,-box.y)
    let v=ctx.getImageData(0,0,c.width,c.height).data
    let at=Number.parseFloat(document.querySelector('#slice').style.left)/100,left=0,right=0
    for(let i=0;i<v.length;i+=4){
      if(v[i+1]<48||v[i]>v[i+1]-.28*255||v[i+2]<70||v[i+1]<v[i+2]-55)continue
      const x=(i/4%c.width)/c.width
      if(x<at-.016)left++
      else if(x>at+.016)right++
    }
    return {left,right,at,width:box.width,overflow:document.body.scrollWidth-innerWidth}
  },b.toString('base64'))
  console.log(name,measure);assert.ok(measure.overflow<=1)
  return measure
 }
 if((await page.locator('[data-act="flag:live"]').getAttribute('class')).includes('active'))await click('flag:live')
 await click('tab:hair');await click('groom:6');await settle()
 await click('checkWhorl');await click('hairView:2')
 const first=await shot('whorl')
 assert.ok(first.right>150&&first.right>first.left*3)
 const box=await page.locator('#model').boundingBox()
 const drag=page.locator('#slice button'),b=await drag.boundingBox()
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down()
 await page.mouse.move(box.x+box.width*.4,b.y+b.height/2,{steps:5});await page.mouse.up()
 const changed=await shot('shift')
 assert.ok(Math.abs(changed.at-.4)<.012)
 assert.ok(changed.right>first.right&&changed.left<100)
 await drag.press('ArrowRight');await settle()
 assert.ok(Math.abs(Number.parseFloat(await page.locator('#slice').evaluate(el=>el.style.left))-42.5)<.6)

 await click('checkHair:0');await click('hairView:2')
 await click('groom:3');await settle();await shot('sweep')
 await click('tab:shape');await settle()
 assert.equal(await drag.isVisible(),false)
 await click('tab:hair')
 await click('groom:9');await settle()
 await click('checkHair:2');await click('guideDensity:1');await settle()
 const pony=await shot('ponytail');assert.ok(pony.right>200)
 await page.waitForTimeout(3700)
 // A screenshot requested on the wall clock can arrive after an entire
 // turn on software WebGL. Compare the first and eighth presented frames.
 await page.evaluate(()=>{
   const el=document.querySelector('#model'),gl=el.getContext('webgl2')
   const save=gl.flush
   const cvs=document.createElement('canvas')
   cvs.width=el.width;cvs.height=el.height
   const ctx=cvs.getContext('2d',{willReadFrequently:true})
   let first,j=0
   gl.flush=function(){
     save.call(this)
     if(++j!==1&&j!==8)return
     ctx.fillStyle='#d8e0ec';ctx.fillRect(0,0,cvs.width,cvs.height);ctx.drawImage(el,0,0)
     const pixels=ctx.getImageData(0,0,cvs.width,cvs.height).data
     if(j===1){first=pixels;return}
     let left=0,right=0
     for(let i=0;i<first.length;i+=4){
       const delta=Math.abs(pixels[i]-first[i])+Math.abs(pixels[i+1]-first[i+1])+Math.abs(pixels[i+2]-first[i+2])
       if(delta<45)continue
       if((i/4)%cvs.width<cvs.width/2)left++
       else right++
     }
     gl.flush=save
     window.gestureFrame={left,right,j,png:cvs.toDataURL().split(',')[1]}
   }
   document.querySelector('[data-act=turn]').click()
 })
 await page.waitForFunction(()=>window.gestureFrame)
 const {png,...delta}=await page.evaluate(()=>window.gestureFrame)
 console.log('actual frame changes',delta)
 fs.writeFileSync(dest+'/turn.png',Buffer.from(png,'base64'))
 assert.ok(delta.left>300&&delta.right>300,'both views must move')
 await click('straight')
 await click('hairView:0');await settle()
 assert.equal(await drag.isVisible(),false)
 if(file.endsWith('.html'))assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>/^https?:/.test(r.name)).length),0)
 assert.deepEqual(err,[])
 console.log('PASS hair divider')
},{width:mobile?390:1080,height:mobile?844:738,offline:file.endsWith('.html')})
