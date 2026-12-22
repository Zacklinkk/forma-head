// Render the presentation layer in Chromium, then stream frames directly to libx264.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'
import {completeClip} from './clip-cache.mjs'
const [label='moving',out='Forma-Motion']=process.argv.slice(2)
assert([label,out].every(x=>/^[a-zA-Z0-9_-]+$/.test(x)))
const folder='qa/turns/'+label
const rows=[[7,15,18],[8,10,16],[9,11,17]]
const text=[
 ['短发与锁骨发','过耳短发','空气短卷','锁骨外翘'],
 ['长发与波浪','过肩长发','法式波浪','层次大波浪'],
 ['马尾','高马尾','低束马尾','薄刘海马尾']]
const notes=[
 '留意耳后收束、发根的弧度和肩线上的发梢',
 '留意脸侧的层次、卷发的转弯和前后两层的摆幅',
 '留意发圈的位置，以及转头停止后发尾的回摆']
const W=1920,H=1080,K=200
const groups=rows.map((r,k)=>r.map((id,u)=>{
  assert.equal(hairStyles[id][0],text[k][u+1])
  return {id,title:text[k][u+1],subtitle:text[k][0],note:notes[k]}
}))
const order=Array.from({length:K},(_,i)=>i)
for(const id of rows.flat())assert(completeClip(folder+'/'+id,id,584,748,order),'Incomplete or stale cut '+id)
let writer,finished
{
 writer=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','png','-framerate','24','-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-threads','6','-pix_fmt','yuv420p','-preset','slow','-crf','15.5','-g','48','-force_key_frames','expr:eq(mod(n,200),0)','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-metadata','title=相形 Forma · 发型动态观察','qa/turns/'+out+'.partial.mp4'],{stdio:['pipe','inherit','inherit']})
 finished=once(writer,'close')
}
const start=Date.now()
try{
 await run('engine/open/turns/design-hashes.json',async(page)=>{
  await page.setContent('<meta charset="utf-8"><canvas width="1920" height="1080"></canvas>')
  await page.evaluate(async({groups,W,H,K})=>{
   const c=document.querySelector('canvas')
   const g=c.getContext('2d',{alpha:false})
   g.imageSmoothingQuality='high'
   await document.fonts.ready
   const line=(a,b,x,y,color,th=1)=>{
    g.lineWidth=th;g.strokeStyle=color;g.beginPath();g.moveTo(a,b);g.lineTo(x,y);g.stroke()
   }
   const txt=(s,x,y,w=26,color='#172d36',weight=400,align='left',face='"Noto Sans CJK SC",sans-serif')=>{
    g.font=weight+' '+w+'px '+face
    g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y)
   }
   const jade='#126857',ink='#102b32',muted='#51676b',thin='#bfcecd',mono='Arial, sans-serif'
   const round=(x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.closePath()}
   function top(ch){
     g.fillStyle='#f5f7f6';g.fillRect(0,0,W,H)
     txt('Forma',59,100,69,ink,700,'left',mono)
     line(302,48,302,106,'#cad5d4',2)
     txt('发型动态观察',338,95,40,ink,600)
     txt('0'+(ch+1),1859,101,68,jade,600,'right',mono)
     txt(groups[ch][0].subtitle,1736,91,34,ink,500,'right')
     line(1772,55,1772,101,thin,2)
   }
   const read=async src=>{const img=new Image();img.src=src;await img.decode();return img}
   const gap=608,xf=k=>60+gap*k,yt=149
   window.compose=async({ch,frame,jpg})=>{
     const pics=await Promise.all(jpg.map(read))
     top(ch)
     for(let col=0;col<3;col++){
       const x=xf(col),h=748,w=584,y=yt
       const m=groups[ch][col]
       g.fillStyle='#ffffff';round(x,y,w,h+80,24);g.fill()
       g.save();round(x,y,w,h+80,24);g.clip()
       g.drawImage(pics[col],x,y,w,h)
       g.restore()
       txt(String(ch*3+col+1).padStart(2,'0'),x+28,y+h+50,26,jade,600,'left',mono)
       line(x+82,y+h+25,x+82,y+h+55,thin,2)
       txt(m.title,x+108,y+h+51,30,ink,500)
     }
     const tag=['转头','侧面','背面']
     const w=[.0,.395,.72,1.0],u=(frame+1)/K
     let active=u<w[1]?0:u<w[2]?1:2
     const x0=60,width=608-24
     for(let i=0;i<3;i++){
       const x=x0+i*191
       const label=tag[i]
       g.fillStyle=i===active?jade:'#cbd9d7';round(x,1030,12,12,6);g.fill()
       txt(label,x+26,1044,24,i===active?jade:muted,i===active?600:400)
       if(i<2)line(x+96,1036,x+155,1036,thin,2)
     }
     txt(groups[ch][0].note,668,1044,24,muted,400)
     txt('WEBGL',1770,1044,20,muted,500,'right',mono)
     txt('实渲',1856,1044,22,muted,400,'right')
     g.fillStyle='#d8e3e2';g.fillRect(0,1072,W,8)
     g.fillStyle=jade;g.fillRect(0,1072,Math.floor((ch+u)/3*W),8)
     return c.toDataURL('image/png').split(',')[1]
   }
  },{groups,W,H,K})
  for(let ch=0;ch<3;ch++){
    {
    }
    const frames=Array.from({length:K},(_,i)=>i)
    for(const i of frames){
      const jpg=rows[ch].map((id,j)=>{
        const f=folder+'/'+id+'/'+String(i).padStart(3,'0')+'.jpg'
        return 'data:image/jpeg;base64,'+fs.readFileSync(f).toString('base64')
      })
      const frame=Buffer.from(await page.evaluate(o=>window.compose(o),{ch,frame:i,jpg}),'base64')
      if([11,34,67,118,171,199].includes(i))fs.writeFileSync('qa/turns/'+out+'-'+ch+'-'+i+'.png',frame)
      if(!writer.stdin.write(frame))await once(writer.stdin,'drain')
      if(i%25===0||i===199)console.log(ch,i,((Date.now()-start)/1000).toFixed(1))
    }
  }
 },{width:W,height:H,offline:true})
}finally{
 if(writer){writer.stdin.end();const [rc]=await finished;assert.equal(rc,0)}
}
fs.renameSync('qa/turns/'+out+'.partial.mp4','qa/turns/'+out+'.mp4')
