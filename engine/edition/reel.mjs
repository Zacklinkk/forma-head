// Offline, deterministic frame stepping of the production WebGL rig.
// Each take has a real camera arc and the same head movement. All samples
// displayed here are read from the displacement texture sent to the GPU.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from '../../tests/driver.mjs'
import {hairStyles} from '../../src/lib/groom-styles.js'
const takes=[
 [8,7,54,.994,-14,2,'发根抬高，长层分到肩前和肩后'],
 [7,-31,-68,1.14,-3,3,'耳上弧线撑开，后颈逐渐收短'],
 [9,68,114,1.032,-14,3,'发根与发圈固定，马尾向外抛落'],
 [10,-13,-49,.99,-14,4,'波峰错开，短层贴近颧部'],
 [11,-99,-148,.994,-17,6,'枕部留出余量，在颈后收束'],
 [15,14,58,1.127,-4,5,'两鬓松开，发梢向脸侧弯回'],
 [18,-44,-8,1.054,-9,1,'锁骨附近的发尾向外翻开'],
 [16,138,188,.984,-16,5,'从背面看外层的波浪和落点'],
 [17,32,96,.994,-16,2,'薄刘海和发圈下方分别回弹']
]
const fps=24,span=88,w=1280,h=800
const meta={takes:takes.map(t=>[...t,hairStyles[t[0]][0]]),fps,span,w,h}
const proof=process.argv.includes('proof')
const root=process.env.TAKE||'build/v76/reel'
const dir=proof?(process.env.TAKE||'build/v76/reel-test'):root
const file=k=>dir+'/'+String(k).padStart(4,'0')+'.jpg'
const sample=(process.env.KEYS||'0,25,51,87').split(',').map(Number)
fs.mkdirSync(dir,{recursive:true})
if(!fs.existsSync(dir+'/take.json'))fs.writeFileSync(dir+'/take.json',JSON.stringify(meta))
else assert.deepEqual(JSON.parse(fs.readFileSync(dir+'/take.json')),meta)
const jobs=(process.env.SELECT||'0,1,2,3,4,5,6,7,8').split(',').map(Number)
await run(process.env.SITE||'build/v76/salon-web',async(p,c,errors)=>{
 p.setDefaultTimeout(270000)
 await p.waitForFunction(()=>window.formaReady||document.querySelector('#loading')?.textContent.includes('三维视图未能启动'))
 const renderer=await p.evaluate(()=>{
   if(!window.lab)return null
   const gl=window.lab.stage.renderer.getContext()
   const ext=gl.getExtension('WEBGL_debug_renderer_info')
   return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL'
 })
 console.log('renderer',renderer)
 assert(renderer&&(!process.env.FORMA_EGL||!renderer.includes('SwiftShader')))
 await p.evaluate(async ({takes,fps,span,w,h})=>{
   await document.fonts.ready
   const L=window.lab,s=L.stage
   L.lock(true);L.ui.tab='hair';L.ui.guides=0;L.ui.guideSplit=false
   const canvas=(W,H)=>{const e=document.createElement('canvas');e.width=W;e.height=H;return e}
   const out=canvas(w,h),g=out.getContext('2d',{alpha:false})
   const fw=882,fh=h,dx=w-fw
   const view=canvas(fw,fh),fg=view.getContext('2d')
   const mask=fg.createLinearGradient(0,0,fw,0)
   mask.addColorStop(0,'#0000');mask.addColorStop(.11,'#000')
   const bottom=fg.createLinearGradient(0,665,0,800)
   bottom.addColorStop(0,'#000');bottom.addColorStop(.35,'#000d');bottom.addColorStop(.78,'#0000')
   const bg=g.createRadialGradient(853,306,60,820,427,968)
   bg.addColorStop(0,'#fafbff');bg.addColorStop(.54,'#e2e8f1');bg.addColorStop(1,'#d4deeb')
   const ink='#19243b',quiet='#4c5e77',key='#344ddd',teal='#08796f'
   const draw=(str,x,y,r,color=ink,bold=500,align='left')=>{
     g.textBaseline='middle';g.textAlign=align;g.fillStyle=color
     g.font=bold+' '+r+'px "Noto Sans CJK SC",sans-serif';g.fillText(str,x,y)
   }
   const rect=(x,y,w,h,f,r=3)=>{g.fillStyle=f;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
   let n,id,cfg,mot,step=0,controls,groups,p,fft=3*fps,dt=1/fft
   window.prepare=async index=>{
     n=index;cfg=takes[n];id=cfg[0]
     await L.press(null,'basis:4');await L.press(null,'groom:'+id)
     Object.assign(L.get().flags,{live:false,specs:false,hair:true})
     L.ui.guides=0;L.ui.guideSplit=false;L.ui.quickHair=false
     controls=L.get().values;await s.useHair(controls.cutStyle);L.markDirty()
     const render=s.renderer.render
     try{s.renderer.render=()=>{};L.lock(false);L.render(performance.now(),true)}
     finally{s.renderer.render=render;L.lock(true)}
     s.resize(fw,fh,1)
     s.fitProfile=false
     Object.assign(s.cam,{pitch:cfg[5],zoom:cfg[3],panX:0,panY:cfg[4]})
     p=s.hair.physics;p.reset()
     s.options.live=true;step=0
     mot=new L.Motion(8614+n);mot.pulse=.19;mot.nextBlink=1.36+.065*n
     groups=Array.from({length:controls.cutStyle>=4?4:3},()=>[])
     for(let j=0;j<p.groupN;j++){
       const o=18*j,x=p.pos[o],y=p.pos[o+1],z=p.pos[o+2]
       if(!x&&!y&&!z)continue
       const zone=p.zone[j]
       const group=zone===3?3:z< -113?2:Math.abs(x)>54&&y<70?1:0
       groups[group].push(4*(j*6+(zone===4?3:5)))
     }
     return groups.map(a=>a.length)
   }
   const clamp=x=>Math.max(0,Math.min(x,1))
   const ease=x=>clamp(x)**2*(3-2*clamp(x))
   const digits=n=>String(n).padStart(2,'0')
   const tick=()=>mot.evaluate(step++*dt,controls,null,0,true)
   window.frame=j=>{
     while(step<j*3)p.solve(tick(),dt)
     const A=tick(),t=j/(span-1)
     s.cam.yaw=-(cfg[1]+(cfg[2]-cfg[1])*ease(t))
     s.draw(A,dt)
     const delta=groups.map(indices=>{
       let a=indices.map(k=>Math.hypot(p.pixels[k],p.pixels[k+1],p.pixels[k+2])*(s.options.spring??1))
       return a.sort((a,b)=>a-b)[Math.floor(.9*(a.length-1))]
     })
     g.fillStyle=bg;g.fillRect(0,0,w,h)
     fg.clearRect(0,0,fw,fh);fg.drawImage(s.canvas,0,0,fw,fh)
     fg.globalCompositeOperation='destination-in';fg.fillStyle=mask;fg.fillRect(0,0,fw,fh)
     fg.fillStyle=bottom;fg.fillRect(0,0,fw,fh)
     fg.globalCompositeOperation='source-over';g.drawImage(view,dx,0)
     rect(57,59,6,26,key);draw('FORMA',79,71,25,ink,800);draw('发型工作室',210,73,19,quiet)
     draw(digits(n+1)+'   /   09',56,174,24,key,650)
     draw(cfg[7],51,241,53,ink,650);draw(cfg[6],55,311,21,quiet)
     rect(56,366,322,1,'#b5c2d3',0)
     draw('发束惯性位移',56,405,20,ink,600);draw('mm',378,403,17,quiet,600,'right')
     const names=['前额与头顶','两鬓','后脑','马尾']
     delta.forEach((amount,i)=>{
       let y=460+i*46
       let color=i===3?teal:key
       draw(names[i],56,y,18,quiet)
       rect(168,y-3,144,6,'#c3cfe0');rect(168,y-3,Math.min(144,amount*7.2),6,color)
       draw(amount.toFixed(1),378,y-1,20,ink,600,'right')
     })
     draw('按发束分区取第 90 百分位',56,666,17,quiet)
     draw('不含头部整体转动和衣物接触修正',56,697,17,quiet)
     for(let k=0;k<takes.length;k++){
       const x=56+130.5*k
       rect(x,751,122,5,'#bac7da')
       if(k<=n)rect(x,751,k<n?122:Math.max(1,122*t),5,key)
     }
     return {jpg:out.toDataURL('image/jpeg',.967).split(',')[1],data:{j,yaw:A.yaw,camera:s.cam.yaw,delta,blink:A.blinkL}}
   }
 },meta)
 for(const n of jobs){
   const entry=dir+'/log-'+n+'.json'
   let stats=fs.existsSync(entry)?JSON.parse(fs.readFileSync(entry)):Array(span).fill(null)
   const frames=(proof?sample:Array.from({length:span},(_,j)=>j)).filter(j=>proof||!fs.existsSync(file(n*span+j))||!stats[j])
   if(!frames.length)continue
   const sizes=await p.evaluate(i=>window.prepare(i),n)
   console.log('groups',n,sizes.join(','))
   assert(sizes.every(x=>x>0))
   for(const j of frames){
     const {jpg,data}=await p.evaluate(i=>window.frame(i),j)
     const bytes=Buffer.from(jpg,'base64')
     const dst=file(n*span+j)
     assert(bytes.length>31500&&data.delta.every(Number.isFinite))
     assert.equal(errors.length,0)
     fs.writeFileSync(dst+'.tmp',bytes);fs.renameSync(dst+'.tmp',dst)
     stats[j]=data
     fs.writeFileSync(entry+'.tmp',JSON.stringify(stats));fs.renameSync(entry+'.tmp',entry)
     if(proof||j%12===0||j===span-1)console.log(n,j,data.delta.map(x=>x.toFixed(1)).join('/'),new Date().toISOString())
   }
 }
},{width:1100,height:839,reducedMotion:'reduce'})
