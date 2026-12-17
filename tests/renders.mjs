// Off-screen inspection in the same browser renderer and coordinate system as the public page.
import {run} from './driver.mjs'
import fs from 'node:fs'
const folder='qa/'+(process.env.OUT||'checks')
fs.mkdirSync(folder,{recursive:true})
const width=+process.env.W||740,height=+process.env.H||720
const rows=JSON.parse(process.env.CASES||'[]')
await run(process.env.SITE||'site/dist',async(page,ctx,errors)=>{
 await page.waitForFunction(()=>window.formaReady,null,{timeout:180000})
 await page.evaluate(()=>window.lab.lock(true))
 let saved
 for(let row of rows){
  let [name,data]=row
  const r=await page.evaluate(async({w,h,data})=>{
    let l=window.lab,s=l.stage
    l.ui.guideDensity=data.density??1;l.ui.guides=data.guides||0;l.ui.tab=data.guides?'hair':'shape'
    if((window.lastBase??-10)!==(data.base??3)){
     await l.press(null,'basis:'+(data.base??3));l.lock(true)
     window.lastBase=data.base??3
     window.bases=structuredClone(l.get())
    }
    let {values:v,flags:g}=l.get()
    l.get().shirtColor=data.shirtColor??window.bases.shirtColor;Object.assign(v,window.bases.values,data.v||{});Object.assign(g,window.bases.flags,{live:false},data.flags||{})
    if(Number.isInteger(data.groom)){
     const pr=l.hairStyles[data.groom][1]
     for(let k of new Set([...(l.hairKeys||[]),'spring','hairShine','hairFit','fiberDensity','sideVolume','crownVolume','backVolume','cutStyle','wave',...l.hairStyles.flatMap(o=>Object.keys(o[1]))]))v[k]=pr[k]??l.defaultControls[k]
     Object.assign(v,data.v||{})
    }
    await Promise.all([s.setMode(data.mode||0),s.useHair(v.cutStyle)])
    if(s.width!==w||s.height!==h||s.renderer.getPixelRatio()!==1)s.resize(w,h,1)
    let {angle=0,pitch=0,zoom=1.12,panX=0,panY=0}=data
    Object.assign(s.cam,{yaw:-angle,pitch,zoom,panY,panX})
    let sig=JSON.stringify([data.base,data.groom,data.v||{},data.flags||{},data.guides||0,data.density??1])
    let t=data.t||0
    if(window.sig!==sig||data.mode!==window.cm){
     window.sig=sig;window.cm=data.mode;l.markDirty()
     // Only the final draw with the requested pose needs a framebuffer.
     const render=s.renderer.render
     try{s.renderer.render=()=>{};l.lock(false);l.render(performance.now(),true)}
     finally{s.renderer.render=render;l.lock(true)}
    }
    let D=l.demos.find(d=>d.id===data.id)
    const A=new l.Motion().evaluate(t,v,D,t,false)
    Object.assign(A,data.A||{})
    s.draw(A,.0167)
    const c=document.createElement('canvas'),g2=c.getContext('2d')
    c.width=w;c.height=h
    let bg=g2.createRadialGradient(.48*w,.34*h,0,.50*w,.37*h,.83*h)
    bg.addColorStop(0,'#f3f6fa');bg.addColorStop(.44,'#dbe1e9');bg.addColorStop(1,'#bdc7d7')
    g2.fillStyle=bg;g2.fillRect(0,0,w,h);g2.drawImage(s.canvas,0,0)
    return {url:data.webp?c.toDataURL('image/webp',.944):c.toDataURL(),A}
  },{w:data.w||width,h:data.h||height,data})
  if(errors.length)throw Error(errors[0])
  fs.writeFileSync(folder+'/'+name+(data.webp?'.webp':'.png'),Buffer.from(r.url.split(',')[1],'base64'))
  console.log(name,Math.round(100*r.A.jaw),Math.round(r.A.part*100))
 }
},{width:1268,height:800})

