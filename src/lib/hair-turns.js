// Compare strokes on the current, bound 3D head with a separate design.
// The live comparison never feeds pixels back into the editable model.
// The separate demo entry below accepts a front-only image as a file.
import {asset} from '../rig.js'
import {download} from '../export.js'
import {Motion} from '../motion.js'
import {hairStyles,hairKeys} from './groom-styles.js'

const ids=[7,15,18,8,10,16,9,11,17]
const views=['正面','侧面','背面']
const modes=['原稿对照','叠加轮廓','仅看模型','滑动对比']
const W=512,H=640
const paint=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
const sheet=()=>{
 const c=document.createElement('canvas')
 c.width=W;c.height=H
 return c
}
// Only the library uses the number. The ordinary photo importer receives
// the same generic file as it would if dragged in from disk. In particular,
// this path never sets the starting rig, grooming controls or fit options.
export async function samplePortrait(hash){
 const key=/^#sample=(\d{1,2})$/.exec(hash)?.[1]
 if(!key||!ids.includes(+key))return null
 const image=(await references())[key]?.front
 if(!image)throw Error('未能载入示例正面图。可以直接拖入照片。')
 const bytes=Uint8Array.from(atob(image),s=>s.charCodeAt(0))
 return new File([bytes],'front.png',{type:'image/png'})
}
let reading
async function references(){
 if(!reading)reading=(async()=>{
   const input=await asset('plates.bin')
   const {version,plates}=await new Response(new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
   if(version!==1||ids.some(id=>plates[id]?.traces?.length!==3))throw Error('参考稿不完整')
   return plates
 })().catch(e=>{reading=null;throw e})
 return reading
}
function closest(c,defaults){
 let score=Infinity,chosen=ids[0]
 for(const id of ids){
   const style=hairStyles[id][1]
   if(c.cutStyle!==style.cutStyle)continue
   let d=0
   for(const k of hairKeys)if(k!=='bulk')d+=((c[k]??0)-(style[k]??defaults[k]??0))**2
   if(d<score){chosen=id;score=d}
 }
 return chosen
}

// Frame all three cameras at one scale so that editing a side, combing
// the fringe or changing the length is visible in the other two views.
function framing(s){
 const p=s.hair.body?.geometry?.attributes.position.array
 let cy=100,low=-136,r=90,z0=-182,z1=44
 if(p)for(let j=0;j<p.length-2;j+=21){
    r=Math.max(r,Math.abs(p[j]))
    cy=Math.max(cy,p[j+1]);low=Math.min(low,p[j+1])
    z0=Math.min(z0,p[j+2]);z1=Math.max(z1,p[j+2])
 }
 // Very long lengths can contain a handful of nearly transparent flyaways
 // well below the hem. Spend at most 5.5% of the 8% bottom margin on them.
 // A bounded histogram avoids a sort of the hundred thousand sampled tips.
 if(low<-438){
    const limit=Math.floor((cy-low)*.055)
    const count=new Uint32Array(limit+1)
    for(let j=1;j<p.length-1;j+=21){
       const h=Math.floor(p[j]-low)
       if(h<=limit)count[h]++
    }
    let q=0,left=Math.ceil(p.length/21000)
    while(q<limit&&(left-=count[q])>0)q++
    low+=Math.max(0,q-4)
 }
 const pivot=(z0+z1)*.5,center=(cy+low)*.5
 const span=Math.max(334,(cy-low)*1.16,(z1-z0)*1.19*H/W,r*2.34*H/W)
 const kind=s.hair.kind,tall=kind===3||kind===5,pony=kind===4
 // H is above the viewport's compact range in Stage.frame().
 const height=Math.max(tall?552:pony?475:405,(pony?366:tall?339:266)*H/W)
 const panY=center-(tall?-64:pony?1:-9)
 return {center,span,pivot,zoom:height/span,panY,sideX:pivot-(pony?-86:tall?-72:-48)}
}
function renderCard(s,A,q,i,quick){
 Object.assign(s.cam,{yaw:[0,-90,180][i],pitch:0,zoom:q.zoom,panX:i===1?q.sideX:0,panY:q.panY})
 s.draw(A,0,quick)
 const c=sheet(),g=c.getContext('2d')
 const bg=g.createRadialGradient(250,236,0,250,236,592)
 bg.addColorStop(0,'#f8fafc');bg.addColorStop(.6,'#e4e9f0');bg.addColorStop(1,'#c2ccd8')
 g.fillStyle=bg;g.fillRect(0,0,W,H);g.drawImage(s.canvas,0,0,W,H)
 return c
}
function designCard(g,image,id,i){
 const x=(id===9||id===17?[0,581,1276,1920]:[0,633,1276,1920]).map(u=>u*image.width/1920)
 const w=x[i+1]-x[i],h=image.height,scale=Math.min(W/w,H/h)
 g.fillStyle='#e2e7ef';g.fillRect(0,0,W,H)
 g.drawImage(image,x[i],0,w,h,(W-scale*w)/2,(H-scale*h)/2,scale*w,scale*h)
}
// Coordinates are the same head-space grid as engine/open/turns/match.py.
// The position is approximate when facial proportions differ from the base.
function plane(q,i){
 const unit=H/q.span
 return {unit,sx:.5*W-unit*(i===1?q.pivot+70:0),sy:.5*H+unit*q.center}
}
function aligned(image,frame,q,i){
 const {unit,sx,sy}=plane(q,i)
 const [x,y,s,lo,hi]=frame,L=unit/s
 const c=sheet(),g=c.getContext('2d')
 g.fillStyle='#e8edf2';g.fillRect(0,0,W,H)
 // Light hatching marks where the actual design ends. Extrapolating
 // hair below a cropped plate would invalidate the comparison.
 g.strokeStyle='#d4dce6';g.lineWidth=1.5
 g.beginPath()
 for(let k=-H;k<W;k+=14){g.moveTo(k,H);g.lineTo(k+H,0)}
 g.stroke()
 const w=image.naturalWidth,h=image.naturalHeight
 g.imageSmoothingQuality='high'
 g.drawImage(image,w*lo,0,w*(hi-lo),h,sx+(lo-x)*L,sy-y*L,(hi-lo)*L,h/w*L)
 return c
}
function wipe(card,photo,model,x){
 const g=card.getContext('2d')
 g.drawImage(model,0,0)
 if(x>0)g.drawImage(photo,0,0,x,H,0,0,x,H)
 if(x>0&&x<W){
    g.fillStyle='rgba(255,255,255,.86)';g.fillRect(x-3,0,6,H)
    g.fillStyle='#196d61';g.fillRect(x-1,0,2,H)
 }
}
function outline(g,paths,q,i){
 const {unit,sx,sy}=plane(q,i)
 g.beginPath()
 for(const path of paths){
   for(let j=0;j<path.length;j+=2){
     const x=sx+unit*path[j],y=sy+unit*path[j+1]
     if(j)g.lineTo(x,y);else g.moveTo(x,y)
   }
 }
 g.lineJoin=g.lineCap='round'
 g.strokeStyle='rgba(255,255,255,.77)';g.lineWidth=5;g.stroke()
 g.strokeStyle='#00877c';g.lineWidth=2.7;g.stroke()
}
function badge(g,text,top){
 g.save();g.font='600 21px system-ui,sans-serif'
 g.fillStyle='rgba(18,28,41,.74)'
 g.beginPath();g.roundRect(14,top+14,g.measureText(text).width+28,40,12);g.fill()
 g.fillStyle='white';g.fillText(text,28,top+42)
 g.restore()
}
function save(cards,title){
 const gap=18,out=sheet()
 out.width=3*W+4*gap;out.height=cards[0].height+125
 const g=out.getContext('2d')
 g.fillStyle='#f8f9fb';g.fillRect(0,0,out.width,out.height)
 g.fillStyle='#192536';g.font='600 26px system-ui,sans-serif'
 g.fillText('相形  Forma    /    '+title,gap,43)
 g.textAlign='center';g.font='550 21px system-ui,sans-serif'
 cards.forEach((c,i)=>{
   const x=gap+(W+gap)*i
   g.drawImage(c,x,65)
   g.fillText(views[i],x+W/2,out.height-23)
 })
 out.toBlob(b=>{if(b)download(b,'Forma-发型三视图.png')})
}
export async function hairTurns(dialog,s,c,brushes,combs,quick,defaults){
 const prev={cam:{...s.cam},mode:s.mode,options:{...s.options},fit:s.fitProfile}
 dialog.classList.add('lift-sheet','turn-sheet')
 dialog.setAttribute('aria-labelledby','turns-title')
 const first=closest(c,defaults)
 dialog.innerHTML='<div class="title"><h2 id="turns-title">三视图校对</h2><button type="button" data-dismiss class="plain">关闭</button></div>'+
   '<div class="turn-toolbar"><label>设计参考<select>'+ids.map(k=>'<option value="'+k+'">'+hairStyles[k][0]+'</option>').join('')+'</select></label>'+
   '<div class="segments">'+modes.map((t,i)=>'<button type="button" data-style-view="'+i+'">'+t+'</button>').join('')+'</div></div>'+
   '<div class="lift-frames">'+views.map((name,i)=>'<button type="button" data-turn="'+i+'" title="回到编辑器查看'+name+'" disabled><canvas></canvas><span>'+name+'</span></button>').join('')+'</div>'+
   '<label class="turn-slide" hidden><b>AI 设计稿</b><input type="range" min="0" max="100" value="50" aria-label="左侧设计稿占比"><b>当前模型</b></label>'+
   '<div class="lift-foot"><p role="status" aria-live="polite"></p><button type="button" class="secondary" data-save disabled>保存三视图</button></div>'
 const $=q=>dialog.querySelector(q)
 const ranges=[...dialog.querySelectorAll('[data-style-view]')]
 const entries=[...dialog.querySelectorAll('[data-turn]')]
 const cards=entries.map(b=>b.querySelector('canvas'))
 const label=$('[role=status]'),select=$('select'),button=$('[data-save]')
 const closed=new Promise(done=>dialog.addEventListener('close',()=>done(),{once:true}))
 select.value=String(first)
 const sources=[],plates=[],slider=$('.turn-slide input')
 function slide(){
   if(mode!==3||plates.length<3||slider.disabled)return
   const x=Math.round(W*Number(slider.value)/100)
   for(let i=0;i<3;i++)wipe(cards[i],plates[i],sources[i],x)
   slider.style.setProperty('--wipe-position',slider.value+'%')
   slider.setAttribute('aria-valuetext','设计稿 '+slider.value+'%，模型 '+(100-Number(slider.value))+'%')
 }
 slider.oninput=slide
 // All three wipe images share one fraction. A press without a drag
 // still navigates to the angle, just like the other preview modes.
 function bindView(b,i){
   const canvas=cards[i]
   let pointer=null,start=0,dragged=false
   b.onpointerdown=e=>{
     dragged=false
     if(mode!==3||slider.disabled||e.button!==0||!e.isPrimary||e.target!==canvas)return
     pointer=e.pointerId;start=e.clientX
     b.setPointerCapture(pointer)
   }
   b.onpointermove=e=>{
     if(pointer!==e.pointerId||mode!==3||slider.disabled)return
     if(!dragged&&Math.abs(e.clientX-start)<4)return
     dragged=true
     const box=canvas.getBoundingClientRect()
     slider.value=String(Math.round(100*(e.clientX-box.left)/box.width))
     slide()
   }
   b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{
     if(e.pointerId===pointer)pointer=null
   }
   b.onclick=e=>{
     if(!dragged||e.detail===0){selected=i;dialog.close()}
     dragged=false
   }
 }
 let mode=c.cutStyle>=2?0:2,active,book,selected,q,revision=0,title=''
 const ready=on=>{
   select.disabled=!on||!book||mode===2
   button.disabled=!on
   slider.disabled=!on||mode!==3
   ranges.forEach((b,i)=>b.disabled=!on||!book&&i!==2)
   entries.forEach(b=>b.disabled=!on)
 }
 const mark=()=>{
   dialog.classList.toggle('paired-turns',mode===0)
   dialog.classList.toggle('wipe-turns',mode===3)
   $('.turn-slide').hidden=mode!==3
   ranges.forEach((b,i)=>{
     b.classList.toggle('active',i===mode)
     b.setAttribute('aria-pressed',String(i===mode))
   })
 }
 async function show(){
    const stamp=++revision
    ready(false);mark()
    const key=+select.value,design=book?.[key]
    const image=new Image()
    if((mode===0||mode===3)&&design){
      image.src='data:image/webp;base64,'+design.src
      try{await image.decode()}catch{book=null;mode=2;mark()}
    }
    if(!dialog.open||stamp!==revision)return
    title=mode===2?'当前造型三视图':modes[mode]+'    ·    '+hairStyles[key][0]+'设计参考'
    for(const [i,card] of cards.entries()){
       card.width=W;card.height=mode===0?2*H+12:H
       const g=card.getContext('2d')
       if(mode===0){
         designCard(g,image,key,i)
         badge(g,'AI 设计稿',0)
         g.translate(0,H+12)
       }
       g.drawImage(sources[i],0,0)
       if(mode===0)badge(g,'当前模型',0)
       if(mode===1)outline(g,design.traces[i],q,i)
       if(mode===3)plates[i]=aligned(image,design.frames[i],q,i)
       entries[i].classList.add('loaded')
    }
    const tip=mode===0?'上排是 AI 设计稿，下排是当前模型。切换参考会保留你的造型。':
     mode===1?'青线表示设计稿轮廓。按参考头模近似对齐，头型不同会有偏移。':
     mode===3?'左右拖动画面或下方滑块，同步比较三个角度。斜纹区超出设计稿范围。':
     book?'已保留当前头型、发色与局部梳理。':'参考图未加载，已保留模型三视图。'
    label.textContent=tip+'点击画面回到对应角度。'
    ready(true)
    slide()
 }
 async function capture(){
    label.textContent='正在读取当前造型'
    ready(false);mark()
    try{
      book=await references().catch(()=>null)
      if(!dialog.open)return
      if(!book){mode=2;mark()}
      s.mode=0;s.fitProfile=false
      Object.assign(s.options,{flowView:0,flowCut:0,hair:true})
      s.bind(c,brushes,combs)
      s.hair.physics.reset()
      s.resize(W,H,1)
      q=framing(s)
      const A=new Motion(3).evaluate(0,{...c,yaw:0,nod:0,roll:0},null,0,false)
      for(let i=0;i<3;i++){
        label.textContent='正在绘制'+views[i]+'　'+(i+1)+' / 3'
        await paint()
        if(!dialog.open)return
        sources.push(renderCard(s,A,q,i,quick))
      }
      await show()
    }catch(e){
      label.textContent='绘制未完成，请关闭后重试。'
      console.error(e)
    }
 }
 try{
    $('[data-dismiss]').onclick=()=>dialog.close()
    button.onclick=()=>save(cards,title+(mode===3?'    /    左侧设计稿 '+slider.value+'%    右侧模型 '+(100-Number(slider.value))+'%':''))
    select.onchange=()=>{active=show()}
    ranges.forEach((b,i)=>b.onclick=()=>{mode=i;active=show()})
    entries.forEach(bindView)
    dialog.showModal()
    active=capture()
    await closed;await active
    return selected
 }finally{
    revision++
    Object.assign(s.cam,prev.cam);Object.assign(s.options,prev.options)
    s.mode=prev.mode;s.fitProfile=prev.fit
    s.hair.physics.reset()
    dialog.classList.remove('lift-sheet','turn-sheet','paired-turns','wipe-turns')
    dialog.removeAttribute('aria-labelledby');dialog.replaceChildren()
 }
}
