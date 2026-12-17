import {run}from'./driver.mjs'
import {strict as assert} from'node:assert'
import fs from'node:fs'
const site=process.env.SITE||'build/v75/web75B'
const root='qa/v75/'+(process.env.TEST||'studioB')
const output=process.env.APP_CASES||'build/v75/mvB/packages'
const ids=process.argv.slice(2)
fs.mkdirSync(root,{recursive:true})
const shots={}
await run(site,async(p,c,errors)=>{
 p.setDefaultTimeout(370000)
 await p.waitForFunction(()=>window.formaReady)
 await p.evaluate(()=>window.lab.lock(false))
 for(const key of ids.length?ids:['R3','R1','R2']){
   const item=JSON.parse(fs.readFileSync(output+'/'+key+'.json'))
   if(process.env.WHITE){
     item.settings.flags.clay=true;item.settings.flags.hair=false;item.settings.flags.specs=false
   }
   const info=await p.evaluate(async file=>{
     const l=lab,s=l.stage
     await l.restore(file)
     let st=l.get()
     l.render(performance.now(),true)
     return {r:!!s.field.character,used:s.u.photoAmount.value,tex:s.u.photoSurface?.value?.image?.width,
      width:st.values.skullWidth,flags:st.flags,pose:st.values.smile}
   },item)
   console.log(key,JSON.stringify(info))
   assert.ok(info.tex>512);assert.ok(info.r)
   const views=(process.env.VIEWS||'0,-36,-87,150').split(',').map(Number)
   for(const angle of views){
     const img=await p.evaluate(({angle,key})=>{
       let l=lab,s=l.stage,w=660,h=760
       s.resize(w,h,1)
       Object.assign(s.cam,{yaw:-angle,pitch:0,zoom:1.40,panX:0,panY:-7})
       s.draw(l.motion.evaluate(0,l.safeShape(l.get().values),null,0,false),.016)
       const c=document.createElement('canvas')
       c.width=w;c.height=h
       const g=c.getContext('2d')
       g.fillStyle='#e8edf2';g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
       return c.toDataURL('image/png')
     },{angle,key})
     fs.writeFileSync(root+'/'+key+'-'+angle+'.png',Buffer.from(img.split(',')[1],'base64'))
   }
   if(process.env.EXPORT){
    await p.evaluate(()=>{
      let l=lab,s=l.stage
      Object.assign(s.cam,{yaw:0,pitch:0})
      s.draw(l.motion.evaluate(0,l.get().values,null,0,false),.016)
    })
    for(let [action,suffix]of [['model','.glb'],['project','-saved.json']]){
     const ev=p.waitForEvent('download')
     await p.evaluate(a=>lab.press(null,a),action)
     await (await ev).saveAs(output+'/'+key+suffix)
    }
    const saved=JSON.parse(fs.readFileSync(output+'/'+key+'-saved.json'))
    assert.ok(saved.atlas?.length>18000)
    assert.equal(saved.settings.character.nodes.length,item.settings.character.nodes.length)
   }
   shots[key]=info
   if(errors.length)throw Error(errors[0])
 }
 fs.writeFileSync(root+'/test.json',JSON.stringify(shots,null,1))
},{width:1320,height:888,offline:site.endsWith('.html')})

