// A gap in the shirt below the neckline exposes a detached island of
// skin. Compare real framebuffers with and without the head and neck.
// This complements the sampled hair/shoulder contact measurements.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run} from './driver.mjs'
const views=[[0,0],[90,0],[135,11],[180,0],[180,-13],[-135,19]]
const samples=[
 ['neutral',4,{}],
 ['turn',4,{yaw:34,nod:11,roll:-7,neckWidth:.43,neckLength:-.22,neckDepth:.29}],
 ['tilt',4,{yaw:-28,nod:-14,roll:9,neckWidth:-.36,neckLength:.24,nape:-.23}],
 ['short',3,{yaw:12,nod:-6,neckWidth:.22,neckLength:-.14}]
]
const out='qa/shoulder'
fs.mkdirSync(out,{recursive:true})
const results=[]
await run('qa/editor.html',async(page,ctx,errors)=>{
 page.setDefaultTimeout(180000)
 await page.waitForFunction(()=>window.formaReady)
 for(const [id,basis,pose] of samples){
  await page.evaluate(async({basis,pose})=>{
    const l=window.lab,s=l.stage
    await l.press(null,'basis:'+basis)
    l.lock(true)
    const a=l.get()
    Object.assign(a.flags,{live:false,specs:false,hair:false})
    Object.assign(a.values,pose)
    a.shirtColor=3
    await s.setMode(0)
    s.fitProfile=false
    s.resize(788,664,1)
    l.markDirty();l.lock(false);l.render(performance.now(),true);l.lock(true)
  },{basis,pose})
  for(const [angle,pitch]of views){
    const name=[id,angle,pitch].join('_')
    const {webp,...r}=await page.evaluate(({angle,pitch})=>{
     const l=window.lab,s=l.stage,v=l.get().values
     const w=s.width,h=s.height,c=document.createElement('canvas')
     c.width=w;c.height=h
     const g=c.getContext('2d',{willReadFrequently:true})
     const frame=()=>{
       g.fillStyle='#dae1ea';g.fillRect(0,0,w,h)
       g.drawImage(s.canvas,0,0)
       return g.getImageData(0,0,w,h).data
     }
     Object.assign(s.cam,{yaw:-angle,pitch,panX:-46*Math.sin(angle*Math.PI/180),
        panY:-76,zoom:405/466})
     const A=new l.Motion().evaluate(0,v,null,0,false)
     s.draw(A,.0167)
     const pixels=frame(),webp=c.toDataURL('image/webp',.93)
     s.group.visible=false
     try{s.renderer.render(s.scene,s.camera)}finally{s.group.visible=true}
     const cloth=frame()
     const diff=new Uint8Array(w*h),queue=new Uint32Array(w*h)
     for(let i=0;i<diff.length;i++){
       const j=i*4
       if(Math.abs(pixels[j]-cloth[j])+Math.abs(pixels[j+1]-cloth[j+1])+
          Math.abs(pixels[j+2]-cloth[j+2])>48)diff[i]=1
     }
     const pieces=[]
     for(let i=0;i<diff.length;i++)if(diff[i]){
       queue[0]=i;diff[i]=0
       let lo=h,hi=0,n=1
       for(let k=0;k<n;k++){
         const q=queue[k],x=q%w,y=(q-x)/w
         lo=Math.min(lo,y);hi=Math.max(hi,y)
         for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
           const at=q+w*v+u
           if(x+u>=0&&x+u<w&&diff[at]){diff[at]=0;queue[n++]=at}
         }
       }
       if(n>2)pieces.push({n,lo,hi})
     }
     pieces.sort((a,b)=>b.n-a.n)
     return{webp,primary:pieces[0],islands:pieces.slice(1).filter(r=>r.hi>h*.45)}
    },{angle,pitch})
    assert(!errors.length,errors[0])
    fs.writeFileSync(out+'/'+name+'.webp',Buffer.from(webp.split(',')[1],'base64'))
    results.push({name,...r})
  }
 }
},{width:1152,height:856,offline:true,hash:'#editor'})
fs.writeFileSync(out+'/checks.json',JSON.stringify(results,null,2))
for(const {name,primary,islands}of results){
 assert(primary&&primary.n>16000,'Missing skin in '+name)
 assert(!islands.some(piece=>piece.n>12),name+' has detached skin '+JSON.stringify(islands))
}
console.log('No detached skin patch over 12 pixels in',results.length,'shoulder views')
