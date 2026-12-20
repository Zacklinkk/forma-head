import {suggestProfile}from './profile.js'
import {detect,photoCanvas,segment}from './detect.js'
import {portrait}from './locate.js'
import {headPose}from './model.js'
import {extractVideoViews}from './video-views.js'

export const isVideoFile=f=>!!f&&(f.type?.startsWith('video/')||/\.(mp4|mov|webm|m4v)$/i.test(f.name||''))

async function* tiles(file,grid){
 const input=await photoCanvas(file)
 if(!grid){yield input;return}
 try{
  const w=Math.floor(input.width/2),h=Math.floor(input.height/2)
  for(let j=0;j<4;j++){
   const el=document.createElement('canvas')
   el.width=w;el.height=h
   el.getContext('2d',{willReadFrequently:true}).drawImage(input,j%2*w,Math.floor(j/2)*h,w,h,0,0,w,h)
   yield el
  }
 }finally{input.width=0}
}
// Select views by pose and clarity. Decode serially and retain only
// two obliques, a front view and a lateral profile. Supports 3-5s head-turn videos directly.
export async function sortViews(model,files,{grid=false,synthetic=false,hasFront=false,status,closed,select}){
 const vid=files.find(isVideoFile)
 if(vid&&files.length>1)throw Error('一次只读一段转头视频。多张照片请单独导入。')
 if(vid&&(synthetic||grid))throw Error('转头视频请从普通导入入口打开。')
 if(vid&&!synthetic&&!grid){
   return extractVideoViews(model,vid,{hasFront,status,closed})
 }
 const items=[null,null,null,null,null],scores=[Infinity,Infinity,Infinity,Infinity,Infinity]
 const total=files.length*(grid?4:1)
 let n=0
 const dispose=()=>{for(const item of items)if(item)item.image.width=0}
 try{
  for(const file of files){
   if(closed())break
   let started=n
   try{
    for await(let image of tiles(file,grid)){
     if(closed()){image.width=0;break}
     status(++n,total)
     await new Promise(resolve=>setTimeout(resolve,0))
     const origW=image.width,origH=image.height
     let d
     try{
      d=synthetic||grid?await detect(image):await portrait(image,select)
      if(d.image&&d.image!==image){image.width=0;image=d.image}
     }catch{
      // A pure ~80-90 deg profile misses two-eye frontal detection; detect silhouette profile for both real and synthetic sets!
      if(!items[3]){
       try{
        const p=await profileImage(image,synthetic)
        if(p){items[3]={...p,file:synthetic?null:file,iw:origW,ih:origH};continue}
       }catch{}
      }
      image.width=0;continue
     }
     const pose=headPose(model,d),yaw=Math.abs(pose.yaw)
     let slot=yaw<17&&synthetic?4:!synthetic&&yaw<=19?0:yaw>=18&&Math.abs(pose.rough)<=77?pose.yaw<0?1:2:-1
     if(slot<0){
      if(!items[3]&&Math.abs(pose.rough)>72){
       try{
        const p=await profileImage(image,synthetic)
        if(p){items[3]={...p,file:synthetic?null:file,iw:d.iw||origW,ih:d.ih||origH};continue}
       }catch{}
      }
      image.width=0;continue
     }
     const eye=Math.hypot(...d.points[468].slice(0,2).map((v,j)=>v-d.points[473][j]))
     const e=d.expression
     const score=Math.abs(yaw-(slot===0||slot===4?0:42))+.52*Math.abs(pose.pitch)
         +12*(e.jawOpen||0)+4*((e.eyeBlinkLeft||0)+(e.eyeBlinkRight||0))+Math.min(12,230/Math.max(1,eye))
     if(score>=scores[slot]){image.width=0;continue}
     if(items[slot])items[slot].image.width=0
     items[slot]={...d,image,iw:d.iw||origW,ih:d.ih||origH,file:synthetic?null:file,pose,synthetic,original:structuredClone(d.points)}
     scores[slot]=score
    }
   }catch{n=started+(grid?4:1)}
  }
  if(closed()){dispose();return null}
  if(!items[0]&&!hasFront)throw Error('这组图里缺少可用的正面照。请先放入一张正面人像。')
  if(!items.slice(0,4).some(Boolean))throw Error('没有找到合适的斜侧照或正侧照。请选择转头约 25° 到 90° 的单人照片或 3~5 秒转头视频。')
  return {front:items[0],sides:items.slice(1,3).filter(Boolean),profile:items[3],aux:items[4],total,dispose}
 }catch(e){dispose();throw e}
}

export async function profileImage(image,synthetic=false){
 if(!synthetic){
   let frontal
   try{frontal=await detect(image)}catch{}
   if(frontal?.mat&&Math.abs(Math.atan2(frontal.mat[8],frontal.mat[10]))<1.02)return null
 }
 const parts=await segment(image)
 const w=image.width,h=image.height,rgba=image.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data
 const p={w,h,image,parts,rgba,synthetic,profile:true}
 const r=suggestProfile(p)
 if(!r||r.ambiguous)return null
 return {...p,points:r.points,edits:{},suggested:true}
}
