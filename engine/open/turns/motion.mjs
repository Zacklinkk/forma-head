// Motion proof of the live, local WebGL groom. Nothing from concept art is in the render path.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from '../../../tests/driver.mjs'
import {frameFile,version,fingerprint,completeClip} from './clip-cache.mjs'
const [label='moving',list='7,15,18,8,10,16,9,11,17',stride='1']=process.argv.slice(2)
if(!/^[a-zA-Z0-9_-]+$/.test(label)||!/^\d+(,\d+)*$/.test(list))throw Error('Invalid label or cut list')
assert(list.split(',').every(x=>[7,15,18,8,10,16,9,11,17].includes(+x)))
assert(Number.isInteger(+stride)&&+stride>=1&&+stride<=24)
const W=584,H=748,frameLimit=200
const root='qa/turns/'+label
fs.mkdirSync(root,{recursive:true})
const start=performance.now()
await run('qa/editor.html',async(page,ctx,errors)=>{
 page.setDefaultTimeout(240000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(()=>lab.lock(true))
 for(const id of list.split(',').map(Number)){
  const folder=root+'/'+id
  fs.mkdirSync(folder,{recursive:true})
  const expected=Array.from({length:Math.ceil(+frameLimit/stride)},(_,k)=>k*stride)
  if(completeClip(folder,id,W,H,expected))continue
  await page.evaluate(async({id,W,H})=>{
   const l=window.lab,s=l.stage
   l.ui.guideDensity=1;l.ui.guides=0;l.ui.tab='shape'
   if(!window.base){
    await l.press(null,'basis:4')
    l.lock(true);window.base=structuredClone(l.get())
   }
   const a=l.get(),v=a.values,base=window.base
   Object.assign(a.flags,base.flags,{live:false,hair:true,specs:false})
   Object.assign(v,base.values)
   const pr=l.hairStyles[id][1]
   for(let k of new Set([...(l.hairKeys||[]),'spring','hairShine','hairFit','fiberDensity','sideVolume','crownVolume','backVolume','cutStyle','wave',...l.hairStyles.flatMap(o=>Object.keys(o[1]))]))v[k]=pr[k]??l.defaultControls[k]
   await Promise.all([s.setMode(0),s.useHair(v.cutStyle)])
   if(s.width!==W||s.height!==H||s.renderer.getPixelRatio()!==1)s.resize(W,H,1)
   s.fitProfile=false
   Object.assign(s.cam,{yaw:0,pitch:0,zoom:1,panY:0,panX:0})
   l.markDirty()
   const render=s.renderer.render
   try{s.renderer.render=()=>{};l.lock(false);l.render(performance.now(),true)}
   finally{s.renderer.render=render;l.lock(true)}
   const style=s.hair.kind,tall=style===3||style===5,pony=style===4
   const compact=Math.max(0,Math.min(1,(630-H)/292)),k=compact*compact*(3.-2*compact)
   const cy=(tall?-64:pony?1:-9)+k*2,cz=pony?-86:tall?-72:-48
   const height=Math.max((tall?552:pony?475:405)+31*k,(pony?366:tall?339:266)/(W/H))
   const group=[7,15,18,8,10,16,9,11,17].indexOf(id)
   const span=[370,370,398,472,464,596,473,471,470][group],center=[-26,-26,-47,-78,-72,-124,-67,-67,-67][group]
   const pivot=pony?-107:style===5?-100:style===3?-78:-71
   const c=document.createElement('canvas');c.width=W;c.height=H
   const g=c.getContext('2d',{alpha:false})
   let bg=g.createRadialGradient(.47*W,.32*H,0,.49*W,.37*H,.89*H)
   bg.addColorStop(0,'#fbfcfd');bg.addColorStop(.51,'#e1e7ed');bg.addColorStop(1,'#bfcbd5')
   const m=new l.Motion(7907+id*137)
   m.pulse=.24
   m.nextBlink=.85+(group%3)*.34
   s.hair.physics.reset()
   const fps=24
   let next=0
   const smooth=(a,b,t)=>{const x=Math.min(1,Math.max(0,(t-a)/(b-a)));return x*x*(3-2*x)}
   window.spinSample=(idx)=>{
    let A,angle
    const real=s.renderer.render
    for(;next<=idx;next++){
      const t=next/fps
      const orbit=smooth(3.04,5.21,t)+smooth(5.45,7.99,t)
      angle=90*orbit
      const a=angle*Math.PI/180
      Object.assign(s.cam,{yaw:-angle,pitch:2.25*Math.sin(.7*a),zoom:height/span,panY:center-cy,panX:Math.sin(a)*(pivot-cz)})
      A=m.evaluate(t,{...v,vitality:.6,smile:.07+.15*smooth(.15,.86,t)*(1-smooth(2.64,3.31,t))},null,0,true)
      A.yaw+=-7*smooth(4.68,5.4,t)+21*smooth(6.37,7.06,t)-14*smooth(7.11,7.93,t)
      A.nod+=1.5*Math.sin(1.28*t)+2.7*smooth(4.51,5.43,t)-2.7*smooth(5.68,6.6,t)
      if(next<idx){s.hair.physics.solve(A,next?1/fps:0);continue}
      try{s.draw(A,next?1/fps:0)}
      finally{s.renderer.render=real}
    }
    g.fillStyle=bg;g.fillRect(0,0,W,H);g.drawImage(s.canvas,0,0,W,H)
    const tex=s.hair.physics.pixels
    let maximum=0
    for(let i=0;i<tex.length;i+=4)maximum=Math.max(maximum,Math.hypot(tex[i],tex[i+1],tex[i+2]))
    const ph=s.hair.physics,zones=[0,0,0,0,0]
    let follicle=0,elastic=0
    for(let i=0;i<ph.groupN;i++){
       const k=i*24
       const dist=t=>Math.hypot(tex[t],tex[t+1],tex[t+2])
       follicle=Math.max(follicle,dist(k))
       if(ph.zone[i]===4)elastic=Math.max(elastic,dist(k+20))
       zones[ph.zone[i]]=Math.max(zones[ph.zone[i]],dist(k+(ph.zone[i]===4?12:20)))
    }
    const metadata=[idx,A.yaw,A.nod,A.blinkL,angle,maximum,...zones,follicle,elastic].map(t=>+t.toFixed(5))
    return {metadata,url:c.toDataURL('image/jpeg',.98)}
   }
  },{id,W,H})
  const rows=[],hashes=[]
  for(const i of expected){
    const r=await page.evaluate(i=>window.spinSample(i),i)
    assert(r.metadata.every(Number.isFinite))
    if(errors.length)throw Error(errors[0])
    const bytes=Buffer.from(r.url.split(',')[1],'base64')
    assert(bytes.length>7200&&bytes[0]===255)
    fs.writeFileSync(frameFile(folder,i),bytes)
    hashes.push(fingerprint(bytes))
    rows.push(r.metadata)
    if(i%12===0||i<4||i===expected.at(-1))console.log(id,...r.metadata,((performance.now()-start)*.001).toFixed(1))
  }
  if(expected.length>=12)assert(Math.max(...rows.map(x=>x[5]))>.01)
  fs.writeFileSync(folder+'/clip.partial',JSON.stringify({version,id,W,H,hashes,frames:rows}))
  fs.renameSync(folder+'/clip.partial',folder+'/clip.json')
 }
},{width:1152,height:808,offline:true,hash:'#editor'})
