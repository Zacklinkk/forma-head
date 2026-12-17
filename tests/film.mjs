// Deterministic video pass of the production renderer. The text and meters are
// vector overlays. Audio is muxed sample-for-sample from the same tracks afterwards.
import {run} from './driver.mjs'
import fs from 'node:fs'
const test=process.argv.includes('test')
const path=test?'qa/filmtest3/':'build/film/'
fs.mkdirSync(path,{recursive:true})
const fps=24,duration=24,total=fps*duration
const schedule=[
 ['hello',.32,'自然交谈','眼睑、眉毛和面颊随语气变化。'],
 ['profile',6.09,'侧面轮廓','观察下颌缘和颏下的过渡。'],
 ['smile',11.10,'表情与肌肉','颧部抬起时，嘴角和面颊一起动。'],
 ['sounds',17.29,'唇形与发音','比较闭唇、展唇和圆唇。']
]
let profile=JSON.parse(fs.readFileSync('deliver/Qwen-profile.json'));delete profile.buffer
fs.writeFileSync('build/profile.mp3',Buffer.from(profile.audio.split(',')[1],'base64'));delete profile.audio
const config={fps,total,schedule,profile}
fs.writeFileSync('build/film.json',JSON.stringify({fps,duration,total,schedule}))
const landmarks=(process.env.KEYFRAMES||'14,42,120,175,215,289,309,331,354,386,455,514,529,567').split(',').map(Number).sort((a,b)=>a-b)
const list=(test?landmarks:Array.from({length:total},(_,i)=>i)).filter(i=>!fs.existsSync(path+String(i).padStart(4,'0')+'.jpg'))
if(list.length)await run('build/filmweb',async(page,ctx,errors)=>{
 page.setDefaultTimeout(180000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(async({fps,total,schedule,profile})=>{
  const lab=window.lab,S=lab.stage
  lab.lock(true)
  await lab.press(null,'basis:3')
  lab.get().flags.live=false;lab.lock(false);lab.render(0,true);lab.lock(true)
  await S.internals()
  const state=lab.get(),c={...state.values,vitality:.91,blinkRate:.94},m=new lab.Motion(17539)
  const width=1440,height=900,w=892,H=height
  S.resize(w,H,1)
  const print=document.createElement('canvas');print.width=width;print.height=height
  const g=print.getContext('2d',{alpha:false})
  const ink='#15223a',accent='#354de3',muted='#60708a',weak='#dfe5f0'
  const text=(v,x,y,size=22,color=ink,weight=400,align='left')=>{
   g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.font=weight+' '+size+'px "Noto Sans CJK SC",Arial,sans-serif';g.fillText(String(v),x,y)
  }
  const fill=(x,y,w,h,color,r=0)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=color;g.fill()}
  const clamp=x=>Math.max(0,Math.min(x,1))
  const ease=(a,b,t)=>{let x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
  const bg=g.createRadialGradient(.46*w,.326*H,0,.49*w,.36*H,.81*H)
  bg.addColorStop(0,'#f6f8fb');bg.addColorStop(.52,'#dfe5ed');bg.addColorStop(1,'#bec9d9')
  const tracks=schedule.map(([k])=>k==='profile'?profile:lab.demos.find(d=>d.id===k))
  const tw=433,x=w+57
  let previous=-1
  window.makeFrame=frame=>{
   let t=frame/fps,chapter=t<5.70?0:t<10.79?1:t<16.90?2:3
   const [key,start,title,caption]=schedule[chapter],d=tracks[chapter],head=t-start
   let A
   // Iterate intervening substeps on resume to preserve the exact hair spring.
   for(let prev=previous+1;prev<=frame;prev++){
    const h=prev/fps,id=h<5.70?0:h<10.79?1:h<16.90?2:3
    const v=tracks[id],sec=h-schedule[id][1]
    A=m.evaluate(h,c,sec>=0&&sec<v.duration?v:null,sec,true)
    A.yaw+=11*ease(.6,3.8,h)+14*ease(4.55,6.27,h)-32*ease(8.3,11.66,h)+12*ease(14.69,17.13,h)-5*ease(17.6,19.4,h)
    A.nod+=1.31*ease(4.8,6.8,h)-2.02*ease(9.34,11.2,h)+.72*ease(14.,16.4,h)
    A.smile+=.37*ease(22.15,23.6,h)
    if(prev<frame)S.hair.update(A,1/fps,S.options)
   }
   previous=frame
   let orbit=5+14*ease(.15,4.51,t)+45*ease(4.53,7.58,t)-25*ease(8.06,11.65,t)-45*ease(12.44,16.61,t)+6*ease(19.7,22.6,t)
   let close=ease(16.58,18.53,t)*(1.-ease(22.07,23.9,t))
   let z=1.123+.096*ease(1.3,4.71,t)-.164*ease(4.75,7.14,t)+.11*ease(8.7,11.8,t)+1.35*close
   Object.assign(S.cam,{yaw:-orbit,pitch:1.93-4.7*ease(4.31,7.9,t)+2.8*ease(9.,12.,t),zoom:z,panX:3+6.*ease(4.5,6.55,t)-8*ease(8.4,12.36,t),panY:-2-34*close})
   const slice=ease(11.21,13.27,t)*(1.-ease(14.5,16.7,t))
   S.mode=slice>.0001?3:0
   S.options.cut=1.-.654*slice
   S.options.span=.193
   S.options.pads=false
   S.draw(A,1/fps)
   g.fillStyle='#fafbfe';g.fillRect(0,0,width,height)
   g.fillStyle=bg;g.fillRect(0,0,w,height);g.drawImage(S.canvas,0,0)
   fill(w,0,1,height,'#dce1ea')
   if(slice>.05){
    for(let p of [S.options.cut,S.options.cut+S.options.span])if(p<.998)fill(w*p,0,1.8,H,'rgba(255,255,255,.76)')
   }
   // The stage threshold and highlights are read from the actual rig pose.
   const titleX=x+51
   g.strokeStyle=accent;g.lineWidth=2.1
   for(let j=0;j<4;j++){
    g.beginPath();g.ellipse(x+17+j*2.45,66,15-j*2.35,18,-.42,0,Math.PI*2);g.stroke()
   }
   text('Forma',titleX,66,30,ink,680)
   text('相形',titleX+119,67,23,muted,500)
   text('0'+(chapter+1)+'  /  04',x+tw,67,20,muted,550,'right')
   for(let j=0;j<4;j++)fill(x+111*j,120,100,5,j<=chapter?accent:weak,3)
   text(title,x,215,48,ink,700)
   text(caption,x,277,21,muted,450)
   fill(x,335,tw,1,weak)
   text('千问男声   /   Andre',x,378,20,accent,600)
   let current=d.cues.findIndex(e=>e.start<=head+.02&&e.end>head)
   const breaks=[[13],[11],[12,18],[12]][chapter]
   let u=0,y=chapter===2?424:443
   for(let i=0;i<d.text.length;i++){
     const char=d.text[i].replace(',','，'),tint=d.cues[current]?.index===i
     if(breaks.includes(i)){u=0;y+=chapter===2?43:51}
     if(tint)fill(x+30*u-2,y-19,33,40,'#e2e8ff',6)
     text(char,x+30*u,y,28,tint?accent:ink,tint?700:500)
     u++
   }
   const all=d.contour||[]
   for(let i=0;i<79;i++){
    const f=i/78,r=all[Math.min(all.length-1,Math.floor(f*all.length))]?.[0]||0
    let a=3+38*r
    fill(x+i*5.5,566-a/2,3.5,a,head>=f*d.duration?accent:'#c0cde3',2)
   }
   fill(x,625,tw,1,weak)
   const spans=chapter===2?[['颧部及嘴角',Math.max(0,A.smile+.26)],['抬眉',A.raise],['眨眼',Math.max(A.blinkL,A.blinkR)]]:chapter===3?[['展唇',A.wide],['圆唇',A.round],['双唇闭合驱动',A.press]]:[['下颌张开',A.jaw],['唇线抬高',A.speechRise],['眨眼',Math.max(A.blinkL,A.blinkR)]]
   for(let [j,[lab,val]]of spans.entries()){
    let y=678+j*49
    text(lab,x,y,18,muted,500)
    fill(x+145,y-3.5,225,7,'#e5eaf3',4)
    if(val>.001)fill(x+145,y-3.5,Math.max(.3,225*clamp(val)),7,accent,4)
    text(Math.round(100*val)+'%',x+tw,y,18,ink,500,'right')
   }
   text('模型驱动权重  ·  供造型与动作观察',x,852,16,'#76859b')
   fill(0,H-4,width*(frame+1)/total,4,accent)
   return print.toDataURL('image/jpeg',.961)
  }
 },config)
 for(let i of list){
  let name=path+String(i).padStart(4,'0')+'.jpg'
  let f=await page.evaluate(i=>window.makeFrame(i),i)
  fs.writeFileSync(name+'.part',Buffer.from(f.split(',')[1],'base64'));fs.renameSync(name+'.part',name)
  if(i%8===0||test)console.log(i,new Date().toISOString())
  if(errors.length)throw Error(errors[0])
 }
},{width:1140,height:700})
