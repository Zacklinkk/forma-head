import {mountLook}from './color.js'
import {hairKeys,colors}from '../control.js'
import{Motion}from '../motion.js'
import{safeShape}from '../limits.js'
import{clamp,smooth}from '../rig.js'

// Use the live high-resolution forward rig for the preview. Reuse its WebGL
// objects and restore camera, visibility and rendering mode on dialog exit.
export function preview(s,el,state,angleLabel){
 const cam={...s.cam},opts={...s.options},mode=s.mode
 const context=el.getContext('2d'),motion=new Motion()
 let yaw=0,pitch=0,zoom=1,drag=null,frame=0,prev=null,value=state.values
 let prevWarp=null,prevCombs=null,live=true,tilt=null,settings=state,unchanged=true,paused=false,rendered=''
 const hairTint=s.hair.mat.uniforms.hairTint.value.clone()
 const savedLightDir=s.u.lightDir.value.clone()
 const savedUniforms=Object.fromEntries(['gain','warmth','exposure','gloss','flush'].map(k=>[k,s.u[k].value]))
 function style(c,set,neutralLight=false){
   mountLook(s,set.look,c.photoColor)
   s.u.monochrome.value=c.monochrome||0
   Object.assign(s.options,set.flags,{flowView:0})
   for(let k of hairKeys)s.options[k]=c[k]
   if(Array.isArray(set.hairTint)&&set.hairTint.length===3){
     s.hair.mat.uniforms.hairTint.value.set(...set.hairTint)
   }else{
     const color=colors.hairColor[set.hairColor]||colors.hairColor[0]
     s.hair.mat.uniforms.hairTint.value.set(...color.slice(1).match(/../g).map(q=>parseInt(q,16)/255))
   }
   if(neutralLight){
     const la=-25*Math.PI/180,lh=29*Math.PI/180
     s.u.lightDir.value.set(Math.sin(la)*Math.cos(lh),Math.sin(lh),Math.cos(la)*Math.cos(lh))
     s.u.gain.value=1;s.u.warmth.value=.025;s.u.exposure.value=1.012;s.u.gloss.value=.88;s.u.flush.value=.58
   }else{
     const la=(c.lightAngle??-25)*Math.PI/180,lh=(c.lightHeight??29)*Math.PI/180
     s.u.lightDir.value.set(Math.sin(la)*Math.cos(lh),Math.sin(lh),Math.cos(la)*Math.cos(lh))
     for(const k of ['gain','warmth','exposure','gloss','flush'])if(Number.isFinite(c[k]))s.u[k].value=c[k]
   }
 }
 const visible={specs:state.flags.specs,hair:state.flags.hair}
 let bald=false
 s.setMode(0)
 function draw(exporting=false){
  frame=0
  if(!live||paused)return
  const w=el.clientWidth,h=el.clientHeight
  if(!w||!h)return
  if(unchanged&&!s.hasFrame){
    const hero=globalThis.FORMA_ASSETS?.['portrait.webp']
    if(!el.style.backgroundImage)el.style.backgroundImage=hero?'url("data:image/webp;base64,'+hero+'")':'url(./assets/portrait.webp)'
    el.style.backgroundSize='contain';el.style.backgroundPosition='center';el.style.backgroundRepeat='no-repeat'
    return
  }
  el.style.backgroundImage=''
  if(unchanged){
    el.width=w;el.height=h
    const f=Math.max(w/s.canvas.width,h/s.canvas.height)
    context.drawImage(s.canvas,(w-f*s.canvas.width)/2,(h-f*s.canvas.height)/2,f*s.canvas.width,f*s.canvas.height)
    return
  }
  const hidden=bald&&exporting!==true
  const next=JSON.stringify([w,h,value,yaw,pitch,zoom,visible,hidden,settings.character,settings.look,settings.hairColor,settings.combs,s.hair.kind])
  if(next===rendered)return
  rendered=next
  const d=Math.min(2.35,Math.max(s.lite?1:1.45,devicePixelRatio),Math.sqrt(1250000/(w*h)))
  if(w!==s.width||h!==s.height||!el.width||s.canvas.width!==el.width)s.resize(w,h,d)
  const kind=!hidden&&visible.hair?s.hair.kind:0
  const tall=kind===3||kind===5,pony=kind===4
  const compact=smooth(630,338,h)
  const factor=Math.max((tall?552:pony?475:405)+31*compact,(pony?366:tall?339:266)*h/w)
  const shift=tall?24:pony?38:0,angle=yaw*Math.PI/180
  const z=zoom*factor/(Math.max(327,231*h/w)+.235*(63.7+shift*Math.cos(angle)))
  Object.assign(s.cam,{yaw:-yaw,pitch,zoom:z,panX:shift*Math.sin(angle),panY:(tall?52:pony?-13:-3)-2*compact})
  style(value,settings)
  Object.assign(s.options,hidden?{hair:false,specs:false}:visible)
  if(prevWarp!==settings.character||prevCombs!==settings.combs||prev!==value&&JSON.stringify(prev)!==JSON.stringify(value)){
   s.bind(safeShape(settings.character?{...value,character:settings.character}:value),state.brushes,settings.combs)
   prevWarp=settings.character;prevCombs=settings.combs
   prev=value
   tilt=motion.evaluate(0,{...value,yaw:0,roll:0,nod:0,gazeX:0,gazeY:0},null,0,false)
  }
  s.draw(tilt,0)
  if(el.width!==s.canvas.width||el.height!==s.canvas.height){el.width=s.canvas.width;el.height=s.canvas.height}
  else context.clearRect(0,0,el.width,el.height)
  context.drawImage(s.canvas,0,0)
  el.dataset.frame=Math.round(performance.now())
  angleLabel.textContent=Math.round(yaw)+'°'
 }
 const schedule=()=>{if(!frame&&live)frame=requestAnimationFrame(draw)}
 // Neutral pose at the calibration FOV. The long-hair presets normally shift
 // the orbit center, so compensate in camera-local X, Y and Z before measuring.
 function capture(c,angle=0,original=false,tiltAngle=0){
   if(!live)return
   const stored={...s.cam},vis={specs:s.options.specs,hair:s.options.hair}
   const set=original?state:settings
   const kind=set.flags.hair?s.hair.kind:0,extra=(kind===3||kind===5)?24:kind===4?38:0
   const r=angle*Math.PI/180,h=405/1.13+2*Math.tan(Math.PI*6.7/180)*extra*Math.cos(r)
   const out=document.createElement('canvas')
   out.width=730;out.height=820
   try{
    style(c,set,true)
    s.resize(out.width,out.height,1)
    Object.assign(s.cam,{zoom:((kind===3||kind===5)?552:kind===4?475:405)/h,yaw:-angle,pitch:tiltAngle,
     panX:extra*Math.sin(r),panY:(kind===3||kind===5)?52:kind===4?-13:-3})
    const regular={...c,yaw:0,nod:0,roll:0,gazeX:0,gazeY:0}
    const pose=motion.evaluate(0,regular,null,0,false)
    if(prevWarp!==set.character||prevCombs!==set.combs||JSON.stringify(prev)!==JSON.stringify(c))s.bind(safeShape(set.character?{...c,character:set.character}:c),state.brushes,set.combs)
    prevWarp=set.character;prevCombs=set.combs
    s.draw(pose,0)
    const ctx=out.getContext('2d',{willReadFrequently:true})
    const bg=ctx.createRadialGradient(350,279,0,365,303,681)
    bg.addColorStop(0,'#f3f6fa');bg.addColorStop(.44,'#dbe1e9');bg.addColorStop(1,'#bdc7d7')
    ctx.fillStyle=bg;ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(s.canvas,0,0)
    return out
   }finally{
    Object.assign(s.cam,stored);Object.assign(s.options,vis)
    rendered='';prev=c;tilt=motion.evaluate(0,{...c,yaw:0,nod:0,roll:0,gazeX:0,gazeY:0},null,0,false)
   }
 }
 function look(k=0){yaw=k;pitch=0;zoom=1;schedule()}
 function resize(factor){unchanged=false;zoom=clamp(zoom*factor,.59,2.5);schedule()}
 el.onwheel=e=>{e.preventDefault();resize(Math.exp(-clamp(e.deltaY,-190,190)*.0024))}
 el.onpointerdown=e=>{
  if(e.button!==0)return
  drag=[e.clientX,e.clientY,yaw,pitch];el.setPointerCapture(e.pointerId)
 }
 el.onpointermove=e=>{
  if(!drag)return
  unchanged=false;yaw=drag[2]+(e.clientX-drag[0])*.49
  pitch=clamp(drag[3]+(e.clientY-drag[1])*.37,-59,59);schedule()
 }
 el.onpointerup=el.onpointercancel=()=>drag=null
 el.ondblclick=()=>look(0)
 return {
  set(set,active){settings=set;value=set.values;if(active)unchanged=false;schedule()},
  invalidate(){rendered='';prev=null},
  present(){unchanged=false;rendered='';schedule()},
  pause(on){paused=on;if(!on)schedule()},
  bare(v){bald=v;unchanged=false;rendered='';schedule()},
  flush(){cancelAnimationFrame(frame);frame=0;unchanged=false;draw(true)},
  schedule,look,resize,visible,capture,
  dispose(){live=false;cancelAnimationFrame(frame);s.hair.mat.uniforms.hairTint.value.copy(hairTint);s.u.lightDir.value.copy(savedLightDir);for(const [k,v]of Object.entries(savedUniforms))s.u[k].value=v;Object.assign(s.cam,cam);Object.assign(s.options,opts);s.setMode(mode);s.resize()}
 }
}
