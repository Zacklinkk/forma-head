// Class IDs of the bundled multi-class selfie segmenter. Only skin with a
// real background on the far side can be a geometry observation. A transition
// between skin and hair, glasses, hats or clothing is never a scalp edge.
import {verifiedRim}from './scalp.js'
import {clamp} from '../rig.js'
import {rays,onImage,validRay} from './head-surface.js'

const isSkin=v=>v===3||v===2
const isHair=v=>v===1
export function at(image,x,y){
 const m=image.parts||image.plane?.map
 if(!m||!onImage(image,x,y))return -1
 const i=Math.floor(x*m.w/image.w)+m.w*Math.floor(y*m.h/image.h)
 return image.excluded?.pixels[i]?6:m.classes[i]
}
export function occlusion(image,x,y,span){
 let cover=0,seen=0
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   const t=at(image,x+a*span,y+b*span)
   if(t<0)continue
   if(t===1||t===4||t===6)cover++
   seen++
 }
 return seen?cover/seen:0
}
function contrast(image,L,k,u,band){
 const pixels=image.plane?.rgb||image.rgba
 if(!pixels)return u
 const {mag,ox,oy,dx,dy}=L
 const x=dx[k],y=dy[k]
 const get=(d,t)=>{
   const a=Math.floor(ox+x*d-y*t),b=Math.floor(oy+y*d+x*t)
   if(a<0||a>=image.w||b<0||b>=image.h)return -1
   return 4*(b*image.w+a)
 }
 let best=0,pick=u
 const pad=Math.max(.85,.64*mag)
 for(let d=u-band;d<=u+band;d+=.5){
   let sum=0
   for(let f=-1;f<=1;f++){
     const a=get(d-pad,f*pad),b=get(d+pad,f*pad)
     if(a<0||b<0)continue
     for(let j=0;j<3;j++)sum+=Math.abs(pixels[a+j]-pixels[b+j])
   }
   const v=sum/(1+1.1*((d-u)/band)**2)
   if(v>best){best=v;pick=d}
 }
 return best>80?pick:u
}
const names={top:'头顶',back:'后脑',ear:'耳廓',forehead:'前额',side:'头侧',face:'颧部'}
function read(image,line,k){
 const {L,type,radius}=line,{mag,dx,dy,ox,oy}=L
 const d=radius[k],x=dx[k],y=dy[k],zone=type[k]
 const record={k,zone,kind:'unknown',name:names[zone],fit:validRay(line,k),hair:null,weight:0}
 const pixel=u=>[ox+x*u,oy+y*u]
 const skin=(d,b=0)=>at(image,ox+x*d-y*b,oy+y*d+x*b)
 if(!record.fit)return record
 const edit=image.headEdits?.[k]
 if(edit){
   record.kind='edit';record.weight=7.8;record.target=[...edit]
 }
 const parts=image.parts||image.plane?.map
 if(!parts)return record
 const resolution=Math.max(image.w/parts.w,image.h/parts.h)
 const low=Math.max(.64*resolution,.37*mag),band=Math.min(2.7*mag,3.1*resolution)
 const slack=(zone==='top'?23:zone==='ear'?13:zone==='back'?26:16)*mag
 const from=Math.max(8*mag,d-slack),to=d+slack
 let picked=null,best=-1,covered=0,accessory=0,excluded=0
 const margin=Math.max(1.35*resolution,.92*mag)
 const outside=skin(d)===-1
 let endHair=0
 // The outward extent is for a separate optional overlay only.
 for(let j=from-6*mag;j<d+74*mag;j+=low){
   const a=skin(j)
   if(a<0)break
   if(a===1&&skin(j-low)===1&&skin(j+low)!==-1)endHair=j
   if(j<to&&j>d-9*mag){
     if(isHair(a))covered++
     if(a===4||a===5)accessory++
     if(a===6)excluded++
   }
 }
 if(endHair>0&&skin(endHair+2*low)===0)record.hair=pixel(endHair+.5*low)
 if(edit)return record
 if(excluded){record.kind='omit';return record}
 for(let j=from;j<=to;j+=low){
   if(!isSkin(skin(j-low*.5))||skin(j+low*.5)!==0)continue
   let fg=0,bg=0,hair=0,occluder=0,cut=0
   for(let side=-1;side<=1;side++)for(let b of [1,2,3.8]){
     const a=skin(j-b*margin,side*margin),z=skin(j+b*margin,side*margin)
     fg+=Number(isSkin(a));bg+=Number(z===0)
     if(a===1||z===1)hair++
     if(a===4||a===5||z===4||z===5)occluder++
     if(a===6||z===6)cut++
     if(z<0)cut++
   }
   if(fg<7||bg<7||hair||occluder>=2||cut)continue
   const confidence=(fg+bg)/18
   const score=confidence/(1+1.1*((j-d)/slack)**2)
   if(score>best){best=score;picked={d:j,confidence}}
 }
 if(picked){
   const u=contrast(image,L,k,picked.d,band)
   record.kind='skin'
   record.target=pixel(u)
   record.weight=picked.confidence*(zone==='ear'?.63:1)
   record.distance=(u-d)/mag
 }else if(outside)record.kind='crop'
 else if(covered)record.kind='hair'
 else if(accessory)record.kind='obstacle'
 else if(outside||skin(d+4*margin)<0)record.kind='crop'
 return record
}
export function boundaryScan(image,line){
 const scan=Array.from({length:rays},(_,k)=>read(image,line,k))
 if(!image.profile)verifiedRim(image,line,scan)
 // Isolated transitions near a noisy hairline carry no information.
 for(const item of scan)if(item.kind==='skin'){
   let support=0
   for(const u of [-2,-1,1,2]){
     const a=scan[(item.k+rays+u)%rays]
     if(a.kind==='skin'&&Math.abs(a.distance-item.distance)<5.5)support++
   }
   if(!support){item.weight=0;item.kind=item.hair?'hair':'unknown';delete item.target}
   else if(support<3)item.weight*=.5
 }
 return scan
}
export function dragPoint(image,head,k,x,y){
 const {ox,oy,dx,dy,mag}=head.L
 const a=dx[k],b=dy[k],ref=head.reference[k],d=clamp(a*(x-ox)+b*(y-oy),ref-25*mag,ref+25*mag)
 const t=Math.min(d,a>0?(image.w-1-ox)/a:a<0?(1-ox)/a:Infinity,b>0?(image.h-1-oy)/b:b<0?(1-oy)/b:Infinity)
 return [clamp(ox+a*t,0,image.w-1),clamp(oy+b*t,0,image.h-1)]
}
