// Render the built-in practice views using only the studio rig, no portraits.
// node engine/public.mjs --qa && node tests/make-examples.mjs <output folder>
import {run} from './driver.mjs'
import fs from 'node:fs'
import {join} from 'node:path'
const folder=process.argv[2]||'qa/rendered'
fs.mkdirSync(folder,{recursive:true})
await run('qa/editor.html',async page=>{
  await page.waitForFunction(()=>window.formaReady&&window.lab,null,{timeout:120000})
  async function render(name,yaw,change=false){
    const img=await page.evaluate(async({name,yaw,change})=>{
      if(change)await lab.press(null,'basis:4')
      const s=lab.stage,a=lab.get()
      a.flags.live=false
      if(change){
        a.flags.specs=false
        Object.assign(a.values,{smile:.21,chinRound:.61,chinWidth:-.12,jawEdge:.26,bridge:.28,eyeSize:.28,slant:-.16,browThick:-.30,browDensity:-.21,alar:-.18,lashLength:-.22,mouthWidth:.12,lightAngle:-34})
        await s.useHair(a.values.cutStyle)
      }
      Object.assign(s.cam,{yaw,pitch:0,zoom:1.15,panY:8,panX:0})
      s.resize(822,928,1)
      lab.markDirty()
      lab.render(performance.now(),true)
      const c=document.createElement('canvas')
      c.width=s.canvas.width
      c.height=s.canvas.height
      const g=c.getContext('2d')
      g.fillStyle='#ebeff4'
      g.fillRect(0,0,c.width,c.height)
      g.drawImage(s.canvas,0,0)
      return c.toDataURL(name.endsWith('webp')?'image/webp':'image/jpeg',.95).split(',')[1]
    },{name,yaw,change})
    fs.writeFileSync(join(folder,name),Buffer.from(img,'base64'))
    console.log(name,yaw,img.length)
  }
  await render('portrait.webp',0)
  await render('example.jpg',0,true)
  await render('side-a.jpg',39)
  await render('side-b.jpg',-39)
},{width:1120,height:870,offline:true,hash:'#editor'})
