import {run} from './driver.mjs'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
const dir='qa/'+(process.env.OUT||'preview')+'/'
fs.mkdirSync(dir,{recursive:true})
const ids=(process.env.IDS||'6,8,3,9').split(',').map(Number)
const result={}
await run(process.env.SITE||'build/view-editor',async(page,ctx,errors)=>{
 page.setDefaultTimeout(225000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(()=>{
   const l=lab
   l.get().flags.live=false;l.lock(true);l.tab('hair')
 })
 for(let id of ids){
   const outcome=await page.evaluate(async id=>{
    const l=lab,s=l.stage
    await l.press(null,'basis:'+(id>6?4:3))
    await l.press(null,'groom:'+id);await s.useHair(l.get().values.cutStyle)
    l.get().flags.specs=false;l.markDirty()
    const render=s.renderer.render
    try{s.renderer.render=()=>{};l.lock(false);l.render(performance.now(),true)}
    finally{s.renderer.render=render;l.lock(true)}
    let w=460,h=520
    s.resize(w,h,1);Object.assign(s.cam,{yaw:id===6?-70:44,pitch:0,zoom:id>=8?.943:1.11,panX:0,panY:id>=8?-15:-5})
    const A={yaw:5.,nod:1.5},body=s.hair.body,orig=body.geometry,eyes=JSON.stringify(l.get())
    const out=[]
    const cv=document.createElement('canvas');cv.width=w;cv.height=h
    const g=cv.getContext('2d',{willReadFrequently:true})
    for(const fast of [0,1,0]){
      const act='hairDetail:'+fast,btn=document.querySelector('[data-act="'+act+'"]')
      if(!btn)throw Error('No '+act)
      await l.press(btn,act)
      if(+l.ui.quickHair!==fast)throw Error('toggle')
      // Fix the state of the spring solver to compare exactly one pose.
      s.hair.physics.reset()
      const t=performance.now()
      s.draw(A,0,l.ui.quickHair)
      g.clearRect(0,0,w,h);g.drawImage(s.canvas,0,0)
      const a=g.getImageData(0,0,w,h).data
      const ms=Math.round(performance.now()-t)
      let area=0
      for(let i=3;i<a.length;i+=4)area+=a[i]/255
      g.globalCompositeOperation='destination-over';g.fillStyle='#e2e8f0';g.fillRect(0,0,w,h)
      g.globalCompositeOperation='source-over'
      const info=s.renderer.info.render
      if(body.geometry!==orig||eyes!==JSON.stringify(l.get()))throw Error('Preview changed model')
      out.push({fast,ms,area:Math.round(area),triangles:info.triangles,indices:orig.index.count,shot:cv.toDataURL('image/png').split(',')[1]})
    }
    return out
   },id)
   const [a,b,c]=outcome
   console.log(id,outcome.map(x=>[x.triangles,x.area,x.ms]),a.shot===c.shot)
   for(const [j,v]of outcome.entries()){
     if(j<2)fs.writeFileSync(dir+id+'-'+j+'.png',Buffer.from(v.shot,'base64'))
   }
   assert.equal(a.indices,b.indices)
   assert.equal(a.triangles,c.triangles)
   assert.ok(b.triangles<a.triangles*.68)
   assert.ok(b.area>.88*a.area&&b.area<1.04*a.area)
   assert.ok(a.shot===c.shot,'restoration')
   result[id]=outcome.map(({shot,...x})=>x)
   fs.writeFileSync(dir+'report.json',JSON.stringify(result,null,2))
 }
 assert.deepEqual(errors,[])
},{width:1300,height:820})
