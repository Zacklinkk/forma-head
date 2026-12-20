// The same detector sees a full frame and overlapping windows at a
// smaller working distance. Merge repeat responses in source coordinates.
import {locate,detect}from'./detect.js'
const bound=(x,a,b)=>Math.max(a,Math.min(b,x))
function overlap(a,b){
 const x=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))
 const y=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
 return x*y/Math.min(a.w*a.h,b.w*b.h)
}
export async function findFaces(input){
 const w=input.width,h=input.height,side=Math.min(w,h)
 const out=[]
 const tile=document.createElement('canvas')
 tile.width=tile.height=248
 const g=tile.getContext('2d',{willReadFrequently:true})
 const add=async(left,top,r)=>{
   g.drawImage(input,left,top,r,r,0,0,tile.width,tile.height)
   const ratio=r/tile.width
   for(const b of await locate(tile)){
     const u=(b.x+b.w/2)/tile.width,v=(b.y+b.h/2)/tile.height
     if(u<.06||u>.94||v<.06||v>.94)continue
     out.push({x:left+b.x*ratio,y:top+b.y*ratio,w:b.w*ratio,h:b.h*ratio,score:b.score})
   }
 }
 try{
   out.push(...await locate(input))
   for(const size of [.65,.385]){
     const d=side*size
     if(d<76)continue
     const n=Math.min(6,Math.ceil((w-d)/(.62*d))),m=Math.min(7,Math.ceil((h-d)/(.62*d)))
     for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
       await add((w-d)*i/n,(h-d)*j/m,d)
     }
     if(out.some(b=>b.score>.83)&&out.every(b=>b.w>side*.22))break
   }
 }finally{tile.width=0}
 const picks=[]
 for(const b of out.sort((a,b)=>b.score-a.score)){
   if(b.score<.53||b.w<27||picks.some(p=>overlap(p,b)>.36))continue
   picks.push(b)
 }
 return picks.slice(0,15)
}
export function boxFor(width,height,b,scale=1.87){
 const size=Math.min(Math.min(width,height),Math.max(72,Math.round(Math.max(b.w,b.h)*scale)))
 const x=bound(Math.round(b.x+b.w*.5-size*.5),0,width-size)
 const y=bound(Math.round(b.y+b.h*.5-size*.577),0,height-size)
 return [x,y,size,size]
}
export function cropImage(input,box,maxSize=1280){
 const [x,y,w,h]=box
 const rim=document.createElement('canvas')
 const n=Math.min(2.6,Math.max(1,420/w),maxSize/w)
 rim.width=Math.round(n*w);rim.height=Math.round(n*h)
 rim.getContext('2d',{willReadFrequently:true}).drawImage(input,x,y,w,h,0,0,rim.width,rim.height)
 return rim
}
export async function focus(input,b){
 const box=boxFor(input.width,input.height,b)
 const image=cropImage(input,box)
 try{
   const d=await detect(image,true)
   const [cx,cy]=d.points[1]
   if(Math.abs(cx/image.width-.5)>.3||Math.abs(cy/image.height-.58)>.33)throw Error('未能对准所选面部，请重新选框。')
   return {...d,image,roi:box,iw:input.width,ih:input.height}
 }catch(e){image.width=0;throw e}
}

// Confidence, angular size and the optical centre are all observable
// before user selection. No benchmark box enters this ranking.
export function rankedFaces(input,list){
 const w=input.width,h=input.height
 function merit(b){
   const r=b.w/Math.min(w,h),d=Math.hypot((b.x+b.w*.5)/w-.5,(b.y+b.h*.5)/h-.46)
   return 2.65*b.score+1.02*Math.log(Math.min(.64,r)) - 1.95*d
 }
 const usable=list.filter(b=>b.score>=.665)
 return (usable.length?usable:list).sort((a,b)=>merit(b)-merit(a))
}
export async function portrait(input,select=null,force=false){
 let obs,reason
 try{obs=await detect(input)}catch(e){reason=e}
 const w=input.width,h=input.height
 const large=obs&&Math.hypot(...obs.points[468].slice(0,2).map((x,i)=>x-obs.points[473][i]))>Math.min(w,h)*.197
 if(!force&&large)return {...obs,image:input,iw:w,ih:h,candidates:1}
 const boxes=rankedFaces(input,await findFaces(input).catch(()=>[]))
 const choose=force||boxes.length>1||(!boxes.length&&!obs)||(!obs&&reason?.message.includes('多张'))
 if(select&&choose){
   const choice=await select(input,boxes)
   if(!choice)throw Error('已取消选取，未替换当前照片。')
   const result=await focus(input,choice)
   return {...result,candidates:boxes.length,picked:true}
 }
 if(!force&&obs&&!boxes.length)return {...obs,image:input,iw:w,ih:h,candidates:1}
 if(!force&&obs&&boxes.length===1&&boxes[0].w>.32*Math.min(w,h))return {...obs,image:input,iw:w,ih:h,candidates:1}
 for(const b of boxes.slice(0,4)){
   try{return {...await focus(input,b),candidates:boxes.length}}
   catch{ /* an unconfirmed face is not a valid landmark observation */ }
 }
 if(obs)return {...obs,image:input,iw:w,ih:h,candidates:boxes.length}
 throw reason||Error('未找到足够的面部标点，请手动框选。')
}
