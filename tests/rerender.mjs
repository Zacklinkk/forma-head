// Render each saved mesh, including skinning, features and expression, using
// one frozen yaw/pitch from the primary image for all variants in that row.
import fs from'node:fs'
import {run}from './driver.mjs'
import {baseline,model,getPhoto,solver,read}from'../engine/photo-lab.mjs'
import {rad}from'../src/rig.js'
const dir='qa/v75/recapture',site=process.env.SITE||'build/v75/web75M'
fs.mkdirSync(dir,{recursive:true})
const ins=process.env.APP_CASES||'build/v75/variantsK/'
const jobs=[],info={}
const output=process.env.LIST||'build/v75/check-renders.json'
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(380000)
 await p.waitForFunction(()=>window.formaReady)
 await p.evaluate(()=>lab.lock(false))
 console.log('loaded')
 for(const key of ['R1','R2','R3']){
   const ref=getPhoto(key)
   const fit=solver.fit(model,[ref],baseline,{start:'current',asymmetry:true})
   console.log('fitted',key)
   const cam=fit.post[0],yaw=cam[4]/rad,pitch=cam[5]/rad
   info[key]={yaw,pitch,originalW:ref.w,originalH:ref.h}
   for(const [m,file]of [['base',null],['single',key+'-single'],['fused',key+'-fused'],['edits',key]]){
     if(process.env.CASES&&!process.env.CASES.includes(key))continue
     let variant=file?read(ins+file+'.json'):null
     for(const kind of ['skin','clay']){
       const id=key+'-'+m+'-'+kind,path=dir+'/'+id+'.png'
       jobs.push({path,id,mask:false})
       if(fs.existsSync(path)&&!process.env.REPLACE)continue
       const data=await p.evaluate(async({variant,yaw,pitch,kind})=>{
         const l=lab,s=l.stage
         if(!variant){await l.press(null,'basis:3');if(l.get().flags.live)await l.press(null,'flag:live')}
         else await l.restore(variant)
         const st=l.get()
         if(kind==='clay')Object.assign(st.flags,{hair:false,specs:false,clay:true})
         st.flags.live=false;l.refresh();l.markDirty();l.render(performance.now(),true)
         const c=document.createElement('canvas');c.width=730;c.height=820
         s.resize(c.width,c.height,1)
         Object.assign(s.cam,{yaw:-yaw,pitch,zoom:1.13,panX:0,panY:-3})
         const v={...st.values,yaw:0,nod:0,roll:0,gazeX:0,gazeY:0}
         const a=l.motion.evaluate(0,v,null,0,false)
         s.draw(a,0)
         const g=c.getContext('2d');g.fillStyle='#e8edf2';g.fillRect(0,0,c.width,c.height)
         g.drawImage(s.canvas,0,0,c.width,c.height)
         return c.toDataURL('image/png')
       },{variant,yaw,pitch,kind})
       fs.writeFileSync(path,Buffer.from(data.split(',')[1],'base64'))
       if(errors.length)throw Error(errors[0])
       console.log(id,Math.round(yaw),Math.round(pitch))
     }
   }
 }
},{width:1100,height:840})
fs.writeFileSync(dir+'/orientations.json',JSON.stringify(info,null,2))
fs.writeFileSync(output,JSON.stringify(jobs))
