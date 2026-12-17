// Capture the current mesh, wardrobe, brushes, local comb strokes and skin.
// Bind the three options directly on the renderer. Never mutate the editor
// model or its undo history while the chooser is open.
import {Vector3,Matrix4}from 'three'
import {liftLevels}from './groom-levels.js'
import {download}from '../export.js'
const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
const amount=v=>String(Math.round(100*v)).replace(/^-/,'−').replace(/^([1-9])/,'+$1')
function fitLargest(s){
 // Use one camera transform for all cards, including the exposed neck and
 // chin. Independent auto-fitting would mask the very change being compared.
 const P=s.hair.body.geometry.attributes.position.array
 const skin=s.meshes.skin.userData.rig.shape
 const c=s.camera,v=new Vector3(),M=new Matrix4()
 for(let n=0;n<4;n++){
   s.frame()
   M.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).multiply(s.m)
   let l=1e4,r=-1e4,h=-1e4,b=1e4
   const sample=(arr,step,under)=>{
     for(let j=0;j<arr.length-2;j+=step){
       if(arr[j+1]<under)continue
       v.fromArray(arr,j).applyMatrix4(M)
       l=Math.min(l,v.x);r=Math.max(r,v.x);h=Math.max(h,v.y);b=Math.min(b,v.y)
     }
   }
   sample(P,33,-620);sample(skin,24,-129)
   const scale=Math.min(1.75/(r-l),1.74/(h-b))
   const half=-v.set(0,-30,-80).applyMatrix4(c.matrixWorldInverse).z/c.projectionMatrix.elements[5]
   if(!Number.isFinite(half*scale)||scale<=0)break
   s.cam.panX+=(r+l)*.5*half*c.aspect
   s.cam.panY+=(h+b)*.5*half
   s.cam.zoom=Math.max(.43,Math.min(1.62,s.cam.zoom*scale))
   if(Math.abs(1-scale)<.007&&Math.abs(l+r)+Math.abs(b+h)<.014)break
 }
 s.frame()
}
function saveSheet(cards){
 const w=cards[0].width,h=cards[0].height,pad=18
 const out=document.createElement('canvas')
 out.width=3*w+4*pad;out.height=h+124
 const ctx=out.getContext('2d')
 ctx.fillStyle='#f9fafc';ctx.fillRect(0,0,out.width,out.height)
 ctx.fillStyle='#19223b';ctx.font='600 23px system-ui,sans-serif'
 ctx.fillText('Forma    /    蓬松度对照',pad,41)
 ctx.textAlign='center'
 cards.forEach((source,i)=>{
   const x=pad+(w+pad)*i
   ctx.drawImage(source,x,63)
   ctx.fillText(liftLevels[i].name+'    '+amount(liftLevels[i].bulk),x+w*.5,h+103)
 })
 out.toBlob(blob=>{if(blob)download(blob,'Forma-蓬松度对照.png')},'image/png')
}
export async function chooseLift(dialog,s,c,brushes,combs,A,quick){
 const prev={cam:{...s.cam},fit:s.fitProfile,mode:s.mode,options:{...s.options}}
 const views=[['当前角度',prev.cam.yaw,prev.cam.pitch],['正面',0,0],['侧面',-87,0],['背面',180,0],['俯视',0,66]]
 const markup=liftLevels.map(({key,bulk,name})=>
  '<button type="button" data-option="'+key+'" disabled><canvas></canvas><span>'+name+' <b>'+amount(bulk)+'</b></span></button>'
 ).join('')
 dialog.classList.add('lift-sheet')
 dialog.setAttribute('aria-labelledby','liftSheetTitle')
 dialog.innerHTML='<div class="title"><h2 id="liftSheetTitle">三档同看</h2><button type="button" class="plain" data-dismiss>关闭</button></div>'+
   '<div class="segments">'+views.map(([label],j)=>'<button type="button" data-view="'+j+'">'+label+'</button>').join('')+'</div>'+
   '<div class="lift-frames">'+markup+'</div>'+
   '<div class="lift-foot"><p role="status" aria-live="polite"></p><button type="button" class="secondary" data-save disabled>保存对照图</button></div>'
 const $=q=>dialog.querySelector(q)
 const options=[...dialog.querySelectorAll('[data-option]')]
 const angles=[...dialog.querySelectorAll('[data-view]')]
 const cards=options.map(b=>b.querySelector('canvas'))
 const info=$('[role="status"]'),save=$('[data-save]')
 const width=innerWidth<620?348:540,height=Math.round(width*1.118)
 const css=getComputedStyle(document.getElementById('view'))
 const closed=new Promise(done=>dialog.addEventListener('close',()=>done(),{once:true}))
 let selected,rendering
 const toggle=(active,success=false)=>{
    angles.forEach(b=>b.disabled=active)
    options.forEach(b=>b.disabled=active||!success)
    save.disabled=active||!success
 }
 async function draw(index){
   toggle(true)
   angles.forEach((b,i)=>{
     b.classList.toggle('active',index===i)
     b.setAttribute('aria-pressed',String(index===i))
   })
   for(let b of options)b.classList.remove('loaded')
   Object.assign(s.cam,{yaw:views[index][1],pitch:views[index][2],zoom:1,panX:0,panY:0})
   try{
     for(let [step,i]of [2,1,0].entries()){
       const {name,bulk}=liftLevels[i]
       info.textContent='正在渲染'+name+'档　'+(step+1)+' / 3'
       await paint()
       if(!dialog.open)return
       s.bind({...c,bulk},brushes,combs)
       Object.assign(s.options,{flowView:0,flowCut:0,hair:true,bulk})
       if(step===0)fitLargest(s)
       s.draw(A,0,quick)
       const card=cards[i]
       card.width=width;card.height=height
       const g=card.getContext('2d')
       const bg=g.createRadialGradient(.48*width,.39*height,0,.48*width,.39*height,.883*height)
       for(let [j,v]of [0,.44,1].entries())bg.addColorStop(v,css.getPropertyValue('--c'+(j+1)).trim())
       g.fillStyle=bg;g.fillRect(0,0,width,height);g.drawImage(s.canvas,0,0,width,height)
       options[i].classList.add('loaded')
     }
     info.textContent='当前蓬松度 '+amount(c.bulk||0)+'。点图应用，只改蓬松度，可撤销。'
     toggle(false,true)
   }catch(error){
     console.error(error)
     info.textContent='本次未能生成对照图，请关闭后重试。'
     toggle(false)
   }
 }
 try{
   $('[data-dismiss]').onclick=()=>dialog.close()
   save.onclick=()=>saveSheet(cards)
   options.forEach((b,i)=>b.onclick=()=>{selected=liftLevels[i].key;dialog.close()})
   angles.forEach((b,i)=>b.onclick=()=>{if(!b.disabled)rendering=draw(i)})
   dialog.showModal()
   s.mode=0;s.fitProfile=false
   s.resize(width,height,1)
   rendering=draw(0)
   await closed
   await rendering
   return selected
 }finally{
   Object.assign(s.cam,prev.cam)
   Object.assign(s.options,prev.options)
   s.mode=prev.mode;s.fitProfile=prev.fit
   s.bind(c,brushes,combs)
   s.hair.physics.reset()
   dialog.classList.remove('lift-sheet')
   dialog.removeAttribute('aria-labelledby')
   dialog.replaceChildren()
 }
}
