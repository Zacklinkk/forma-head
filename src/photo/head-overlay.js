import {onImage,rays}from './head-surface.js'
import {at}from './head-scan.js'
const pixelColor={skin:'#007975',edit:'#176afb',hidden:'#f29320'}
const isVisible=(im,p)=>p&&[2,3].includes(at(im,p[0],p[1]))
export const baseId=1000,browId=2000
const cache=new WeakMap()
function tint(map){
 if(cache.has(map))return cache.get(map)
 const canvas=document.createElement('canvas')
 canvas.width=map.w;canvas.height=map.h
 const c=canvas.getContext('2d'),data=c.createImageData(map.w,map.h)
 const W=map.w,items=map.classes,x=data.data
 for(let i=0;i<items.length;i++){
   const a=items[i]
   if(a!==1&&a!==5&&a!==4)continue
   const edge=items[i-1]!==a||items[i+1]!==a||items[i-W]!==a||items[i+W]!==a
   const j=i*4,isHair=a===1
   x[j]=isHair?132:126;x[j+1]=isHair?100:132;x[j+2]=isHair?247:150
   x[j+3]=isHair?(edge?198:83):edge?85:31
 }
 c.putImageData(data,0,0);cache.set(map,canvas)
 return canvas
}
export function showMask(ctx,image,screen){
 const m=image.parts
 if(!m)return
 const [x,y]=screen([0,0]),[a,b]=screen([image.w,image.h])
 ctx.drawImage(tint(m),x,y,a-x,b-y)
 if(image.excluded?.strokes.length){
   ctx.save();ctx.globalAlpha=.52;ctx.drawImage(image.excluded.overlay,x,y,a-x,b-y);ctx.restore()
 }
}
export function pointsFor(image,h,k){
 return image.headEdits?.[k]||h.obs[k]?.target||h.points[k]
}
export function description(image,h,j){
 const a=h.obs[j],name=a?.name||'头形'
 if(image.headEdits?.[j])return name+' · 已手调'
 return name+' · '+({hair:'头发遮挡',skin:'皮肤边缘',omit:'手动排除',obstacle:'有遮挡',crop:'画面外',unknown:'模型推估'}[a?.kind]||'推估')
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function paintHead({g,image,h,screen,hot,dot,lines,display,compact,drag}){
 const V=h.obs,L=h.L,sz=compact?2.8:3.65,small=compact?1:1.38
 const head=[]
 for(let j=0;j<rays;j++){
   const q=V[j],edit=image.headEdits?.[j]
   let p=pointsFor(image,h,j)
   if(drag?.id>=baseId&&drag.id<browId&&drag.moved&&!edit){
     const id=drag.id-baseId,w=Math.min(Math.abs(id-j),rays-Math.abs(id-j))
     if(w<=9){
       const d=image.headEdits[id]
       const bias=(d[0]-drag.pt[0])*L.dx[id]+(d[1]-drag.pt[1])*L.dy[id]
       const offset=bias*Math.exp(-.5*(w/3.4)**2)
       p=[p[0]+offset*L.dx[j],p[1]+offset*L.dy[j]]
     }
   }
   head.push({p,kind:edit?'edit':q.kind,live:q.fit})
 }
 // The measured skin contour may end at a visible ear. Trace down to the
 // detected jaw. Trace the interior forehead separately and only over skin.
 function stroke(path,color,pattern=[],weight=small,rim=true){
   if(path.length<2)return
   g.beginPath()
   for(let q of path)g.lineTo(...screen(q))
   g.setLineDash(pattern)
   if(rim){g.lineWidth=weight+1.75;g.strokeStyle=color===pixelColor.hidden?'#14182bb3':'#ffffffca';g.stroke()}
   g.strokeStyle=color;g.lineWidth=weight;g.stroke();g.setLineDash([])
 }
 g.save()
 // On a cropped photo an estimated line must stop at the photograph.
 // The viewport may have margins after auto-centering or pan / zoom.
 const [left,top]=screen([0,0]),[right,bottom]=screen([image.w,image.h])
 g.beginPath();g.rect(left,top,right-left,bottom-top);g.clip()
 g.lineCap='round';g.lineJoin='round'
 const scale=dist(screen([0,0]),screen([1,0]))*L.mag
 h.rendered=[]
 for(let side of [-1,1]){
   const idx=i=>(rays+side*i)%rays
   let end=0
   for(let t=0;t<67;t++)if(head[idx(t)].live)end=t
   if(end<8)continue
   const hidden=j=>head[j].kind!=='skin'&&head[j].kind!=='edit'
   let last='',part=[],hair=[]
   const flush=()=>{
    if(last==='skin')stroke(part,pixelColor.skin)
    else if(last==='edit')stroke(part,pixelColor.edit,[],small+.35)
    else stroke(part,pixelColor.hidden,compact?[3,2.5]:[5.3,3.2],small+.34)
   }
   const outline=[]
   for(let t=0;t<=end;t++){
     const k=idx(t),p=head[k].p,m=V[k]
     outline.push(h.points[k])
     if(t){
       let a=idx(t-1)
       const kind=head[k].kind==='edit'||head[a].kind==='edit'?'edit':hidden(k)||hidden(a)?'hidden':'skin'
       if(kind!==last){flush();part=[head[a].p];last=kind}
       part.push(p)
     }
     if(display.mask&&m.hair){
       if(hair.length&&dist(hair.at(-1),m.hair)>16*L.mag){stroke(hair,'#aa95ff',[],small,false);hair=[]}
       hair.push(m.hair)
     }else if(hair.length){stroke(hair,'#aa95ff',[],small,false);hair=[]}
   }
   flush();stroke(hair,'#aa95ff',[],small,false)
   const e=head[idx(end)].p
   // In three-quarter views the ear and the back of the neck separate
   // in projection. The occluding head edge cannot bridge through skin.
   if(!image.profile&&Math.abs(L.yaw)<19&&V[idx(end)].zone!=='back'&&head[idx(end)].kind!=='crop'){
     const ids=side<0?[127,234,93,132,58,172]:[356,454,323,361,288,397]
     let j=ids.reduce((k,i)=>dist(image.points[i],e)<dist(image.points[k],e)?i:k)
     if(dist(image.points[j],e)<32*L.mag)stroke([e,image.points[j]],'#eea23d',[3,3],small*.79,false)
   }
   if(lines)stroke(outline,'#263ff3',[],small*.96,false)
 }
 h.upper=[]
 if(!image.profile){
   let last=null,lastHandle=null
   const edited=image.foreheadEdits||{}
   for(const row of h.forehead){
     if(!row||row.far&&!row.edited){last=null;continue}
     const id=row.id,p=edited[id]||row.sample,visible=isVisible(image,p)
     if(last&&visible){
       const steps=Math.max(3,Math.ceil(dist(last,p)/Math.max(1,L.mag)))
       let path=[]
       for(let j=0;j<=steps;j++){
         const f=j/steps,q=[last[0]+f*(p[0]-last[0]),last[1]+f*(p[1]-last[1])]
         if(isVisible(image,q))path.push(q)
         else{stroke(path,'#18a294',[2,3],small*.79,false);path=[]}
       }
       stroke(path,'#18a294',[2,3],small*.79,false)
     }
     last=visible?p:null
     if(!edited[id]&&(![21,54,103,67,109,10,338,297,332,284,251].includes(id)||
       compact&&![54,67,10,297,284].includes(id)||lastHandle&&dist(lastHandle,screen(p))<(compact?12:20)))continue
     lastHandle=screen(p);h.upper.push(id)
     if(lines)dot(row.pred,2.15,'#263ff3','white',1)
     dot(p,hot===browId+id?5:compact?1.95:2.7,edited[id]?'#176afb':'#fff','#007975',1.2)
   }
 }
 let centres=[]
 for(let k of h.handles){
   const {p,kind}=head[k]
   if(!onImage(image,p[0],p[1]))continue
   const a=baseId+k,edit=kind==='edit',under=kind!=='skin'&&!edit
   const s=screen(p)
   if(!edit&&hot!==a&&centres.some(t=>dist(s,t)<(compact?13:16)))continue
   centres.push(s);h.rendered.push(k)
   if(lines&&V[k].target&&dist(h.points[k],p)*scale/L.mag>3){
     stroke([h.points[k],p],'#263ff3',[],.92,false)
     dot(h.points[k],2.2,'#263ff3','white',1)
   }
   dot(p,hot===a?6.5:edit?sz+1:sz,hot===a?'#ffdd77':under?'#ffac36':edit?'#2451ef':pixelColor.skin,
        hot===a?'#603f23':under?'#fff5e1':'white',1.35)
 }
 g.restore()
}
