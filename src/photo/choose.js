// Keep the full image in memory only while choosing a crop. Coordinates are
// in source pixels so the same box works at any device pixel ratio.
export function chooseFace(input,boxes){
 return new Promise(resolve=>{
  const dlg=document.createElement('dialog')
  dlg.className='ph-pick-face'
  dlg.setAttribute('aria-labelledby','ph-choose-title')
  dlg.innerHTML=`<div class="ph-pick-bar"><b id="ph-choose-title">选取面部</b><span>原图仅在本机处理</span></div>
   <p>点选一个面部框，或从额头到下巴拖出新框。系统会自动留出头顶和双耳的位置。</p>
   <div class="ph-pick-stage"><canvas aria-label="在照片上框选目标面部"></canvas></div>
   <div class="ph-pick-steps" role="group" aria-label="切换面部"></div>
   <div class="ph-pick-bar"><span aria-live="polite"></span><button type="button" data-stop>取消</button><button class="primary" type="button" data-use>使用选区</button></div>`
  const canvas=dlg.querySelector('canvas'),g=canvas.getContext('2d'),steps=dlg.querySelector('.ph-pick-steps')
  const apply=dlg.querySelector('[data-use]'),label=dlg.querySelector('.ph-pick-bar:last-child span')
  const w=canvas.width=input.width,h=canvas.height=input.height
  let current=boxes[0],start=null,done=false
  const buttons=boxes.map((b,i)=>{
    const btn=document.createElement('button')
    btn.type='button';btn.textContent=String(i+1);btn.setAttribute('aria-label','面部 '+(i+1))
    btn.onclick=()=>{current=b;draw()}
    steps.append(btn);return btn
  })
  function draw(){
    if(!dlg.open)return
    let u=w/Math.max(canvas.getBoundingClientRect().width,1)
    g.drawImage(input,0,0)
    const drawBox=(b,i)=>{
      g.lineWidth=2.1*u
      const x=Math.round(b.x),y=Math.round(b.y)
      g.shadowColor='#182129b5';g.shadowBlur=u*3
      g.strokeStyle=g.fillStyle=b===current?'#61f3c1':'#ffffff'
      g.strokeRect(x,y,b.w,b.h)
      if(i!=null){
       g.fillRect(x,y,20*u,19*u);g.shadowBlur=0;g.fillStyle='#17263b'
       g.font='600 '+(u*12)+'px system-ui';g.textAlign='center';g.textBaseline='middle'
       g.fillText(String(i+1),x+10*u,y+9.5*u)
      }
      g.shadowBlur=0
    }
    boxes.forEach((b,i)=>{buttons[i].setAttribute('aria-pressed',b===current?'true':'false');if(b!==current)drawBox(b,i)})
    const index=boxes.indexOf(current)
    if(current)drawBox(current,index<0?null:index)
    label.textContent=current?(index<0?'自定义区域':'已选面部 '+(index+1)):'请拖动选取面部'
    apply.disabled=!current||current.w<20
  }
  const point=e=>{
    const t=canvas.getBoundingClientRect()
    return [Math.max(0,Math.min(w,(e.clientX-t.left)*w/t.width)),Math.max(0,Math.min(h,(e.clientY-t.top)*h/t.height))]
  }
  canvas.onpointerdown=e=>{
    if(start||!e.isPrimary||e.button!==0)return
    canvas.setPointerCapture(e.pointerId);start=point(e)
    current=boxes.filter(b=>b.x<=start[0]&&b.y<=start[1]&&start[0]<b.x+b.w&&start[1]<b.y+b.h).sort((a,b)=>a.w-b.w)[0]
    draw()
  }
  canvas.onpointermove=e=>{
    if(!start||!canvas.hasPointerCapture(e.pointerId))return
    const [x,y]=point(e),u=Math.abs(x-start[0]),v=Math.abs(y-start[1])
    if(Math.max(u,v)<Math.max(12,canvas.width*.016))return
    current={x:Math.min(x,start[0]),y:Math.min(y,start[1]),w:u,h:v}
    if(Math.min(u,v)<8)current=null
    draw()
  }
  canvas.onlostpointercapture=()=>{start=null}
  const finish=choice=>{
    if(done)return
    done=true;observer.disconnect();dlg.close();dlg.remove();canvas.width=0
    resolve(choice)
  }
  const observer=new ResizeObserver(draw)
  dlg.querySelector('[data-stop]').onclick=()=>finish(null)
  dlg.oncancel=e=>{e.preventDefault();finish(null)}
  apply.onclick=()=>{if(current)finish(current)}
  document.body.append(dlg);dlg.showModal()
  observer.observe(canvas);draw()
 })
}
