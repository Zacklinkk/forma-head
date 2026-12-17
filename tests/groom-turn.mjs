// Render a real-time sequence at fixed time steps even on a software GPU.
import fs from 'node:fs'
import {run} from './driver.mjs'
import assert from 'node:assert/strict'
const looks=[
 [6,-8,61,1.41,42,'头顶 · 发旋','从旋心向外展开','两鬓和后颈逐渐剪短'],
 [3,-32,6,1.19,8,'额头 · 耳上','前发抬起后横向梳开','短碎发沿着耳廓向后收'],
 [7,-36,0,1.13,6,'两鬓 · 下颌','耳上发束向外拱起','脸侧与后颈保留不同长度'],
 [10,152,1,.838,-37,'后脑 · 肩线','相邻发束的弯曲错开','发尾随肩背的形状散开'],
 [9,98,1,1.02,-31,'头顶 · 发圈','前额和颈后向发圈汇合','发圈以下的头发延迟回弹'],
 [11,-137,4,.877,-39,'颈后 · 发尾','顶部发束向后梳','发圈靠下，发尾自由摆动']
]
const dir='build/'+(process.env.TAKE||'hair-film')+'/',fps=24,span=88
const proof=process.argv.includes('proof')
fs.mkdirSync(dir,{recursive:true});fs.mkdirSync('qa/motionviews',{recursive:true})
const file=i=>dir+String(i).padStart(4,'0')+'.jpg'
const checks=process.env.KEYS?.split(',').map(Number)||[15,50]
if(!proof)fs.writeFileSync(dir+'look.json',JSON.stringify({looks,fps,span}))
await run(process.env.SITE||'build/view-turn',async p=>{
  p.setDefaultTimeout(340000)
  await p.waitForFunction(()=>window.formaReady)
  await p.evaluate(({fps,span})=>{
    const l=window.lab,s=l.stage
    l.lock(true);l.ui.tab='hair';l.ui.guides=1;l.ui.guideSplit=true
    const out=document.createElement('canvas'),gl=out.getContext('2d',{alpha:false})
    out.width=1280;out.height=800
    const bx=411,w=794,h=800
    const layer=document.createElement('canvas');layer.width=w;layer.height=h
    const face=layer.getContext('2d')
    const ramp=face.createLinearGradient(0,0,w,0)
    ramp.addColorStop(0,'#0000');ramp.addColorStop(.089,'#000');ramp.addColorStop(.91,'#000');ramp.addColorStop(1,'#0000')
    const bg=gl.createRadialGradient(763,277,20,694,374,933)
    bg.addColorStop(0,'#f6f9ff');bg.addColorStop(.61,'#e1e8f1');bg.addColorStop(1,'#cfdae8')
    const fg='#192740',blue='#3451db',gray='#546680',track='#ced9e9'
    const label=(t,x,y,size,col=fg,weight=500,align='left')=>{
      gl.font=weight+' '+size+'px "Noto Sans CJK SC",sans-serif'
      gl.textAlign=align;gl.textBaseline='middle';gl.fillStyle=col;gl.fillText(t,x,y)
    }
    function rect(x,y,w,h,col,r=0){gl.beginPath();gl.roundRect(x,y,w,h,r);gl.fillStyle=col;gl.fill()}
    let mo,v,title,subtitle,count,note1,note2,idx,clock=0,step=0
    window.prepare=async([index,total,item])=>{
      const [id,angle,pitch,zoom,panY,a,b,c]=item
      idx=index;title=l.hairStyles[id][0];subtitle=a;note1=b;note2=c
      await l.press(null,'basis:'+(id>=7?4:3))
      await l.press(null,'groom:'+id)
      Object.assign(l.get().flags,{live:false,specs:false})
      v=l.get().values
      await s.useHair(v.cutStyle);l.markDirty()
      l.ui.guides=1;l.ui.guideDensity=id===6?2:1;l.ui.guideSplit=true
      const old=s.renderer.render
      try{s.renderer.render=()=>{};l.lock(false);l.render(performance.now(),true)}
      finally{s.renderer.render=old;l.lock(true)}
      s.resize(w,h,1);Object.assign(s.cam,{yaw:-angle,pitch,zoom,panX:0,panY})
      s.hair.physics.reset()
      count=s.hair.data.head.guides;mo=new l.Motion(1203);mo.pulse=.21
      s.options.live=true;clock=0;step=0
    }
    const smooth=t=>Math.min(1,Math.max(0,t))**2*(3-2*Math.min(1,Math.max(0,t)))
    window.expose=(j)=>{
      while(step<j*2)s.hair.physics.solve(mo.evaluate(step++/(fps*2),v,null,0,false),1/(fps*2))
      const a=mo.evaluate(step++/(fps*2),v,null,0,false)
      const progress=j/(span-1)
      const cut=.52-.305*smooth((progress-.09)/.30)+.555*smooth((progress-.4)/.43)
      s.options.flowCut=cut
      s.draw(a,1/(2*fps))
      gl.fillStyle=bg;gl.fillRect(0,0,1280,h)
      face.clearRect(0,0,w,h);face.drawImage(s.canvas,0,0)
      face.globalCompositeOperation='destination-in';face.fillStyle=ramp;face.fillRect(0,0,w,h)
      face.globalCompositeOperation='source-over';gl.drawImage(layer,bx,0)
      const stroke=bx+cut*w
      const seam=gl.createLinearGradient(0,10,0,785)
      seam.addColorStop(0,'#ffffff00');seam.addColorStop(.14,'#fffffff3')
      seam.addColorStop(.84,'#fffffff0');seam.addColorStop(1,'#ffffff00')
      gl.fillStyle=seam;gl.fillRect(stroke-1,40,2,720)
      // Soft edge on the cropped plinth, distant from the hair.
      const fade=gl.createLinearGradient(0,686,0,782)
      fade.addColorStop(0,'#dbe4f000');fade.addColorStop(1,'#dbe4f0')
      gl.fillStyle=fade;gl.fillRect(0,686,1280,114)
      rect(64,62,6,25,blue,3);label('FORMA',83,74,23,fg,800)
      label('毛流检查',202,74,20,gray)
      label('0'+(idx+1)+'  /  06',63,192,22,blue,700)
      label(title,60,254,51,fg,750)
      label(subtitle,64,318,22,blue,650)
      label(note1,64,379,22,gray);label(note2,64,414,22,gray)
      rect(64,472,294,1,'#bdcadd')
      label('发束中心线',64,508,18,gray,550)
      label(count.toLocaleString('zh-CN')+' 条',356,508,19,fg,680,'right')
      label('头部转角',64,552,18,gray,550)
      label((a.yaw>.5?'+':'')+Math.round(a.yaw)+'°',356,552,19,fg,680,'right')
      rect(64,588,292,4,track,2);rect(209,583,2,14,gray)
      const x=210+a.yaw*5.17
      rect(x-7,583,14,14,blue,7)
      rect(65,672,11,11,'#008d96',6);label('发根',85,676,17,gray)
      rect(151,672,11,11,'#ee8b14',6);label('发梢',171,676,17,gray)
      label('黄点沿发束移动',64,712,17,gray)
      label('发丝',bx+95,52,18,gray,600,'center')
      label('引导线',bx+w-77,52,18,gray,600,'center')
      for(let k=0;k<6;k++){
        const px=64+193*k;rect(px,764,184,4,track,2)
        if(k<=idx)rect(px,764,k<idx?184:Math.max(2,184*progress),4,blue,2)
      }
      return {jpeg:out.toDataURL('image/jpeg',.955).split(',')[1],angle:a.yaw,count}
    }
  },{fps,span})
  for(let [idx,item] of looks.entries()){
    if(process.env.SELECT&&!process.env.SELECT.split(',').map(Number).includes(idx))continue
    const frames=proof?checks:Array.from({length:span},(_,n)=>n).filter(j=>!fs.existsSync(file(idx*span+j)))
    if(!frames.length)continue
    await p.evaluate(args=>window.prepare(args),[idx,looks.length,item])
    for(const j of frames){
      const r=await p.evaluate(i=>window.expose(i),j)
      const path=proof?'qa/motionviews/'+idx+'-'+j+'.jpg':file(idx*span+j)
      const img=Buffer.from(r.jpeg,'base64')
      assert.ok(img.length>28500)
      fs.writeFileSync(path+'.tmp',img);fs.renameSync(path+'.tmp',path)
      if(proof||j%12===0||j===span-1)console.log(idx,j,r.angle.toFixed(2),r.count,img.length,new Date().toISOString())
    }
  }
},{width:906,height:776})
