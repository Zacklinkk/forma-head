// All coordinates in this module use the observed eye spacing as a local
// scale. This does not infer a person's absolute interpupillary distance.
import {earWindows}from './ear-locks.js'
import {browClearance}from './fringe.js'
import {scalpReading}from './scalp.js'
import {hairStyles}from '../lib/groom-styles.js'
import salon from '../lib/groom-detail.json' with {type:'json'}
import {matchHair,hairlineEstimate}from './match-hair.js'
import {clamp,smooth}from '../rig.js'
import {browX}from '../lib/brow-curve.js'
const {max,min,abs,exp,round,hypot}=Math
const dot=(r,g,b)=>.265*r+.643*g+.092*b
const median=(a,q=.5)=>{a.sort((x,y)=>x-y);return a[Math.floor(q*(a.length-1))]||0}
const round3=x=>Math.round(x*1e3)/1e3
const bound=(x,l=-.9,h=.9)=>round3(clamp(x,l,h))
const pair=(a,b,t)=>a+(b-a)*t
const horizontal=(v,ref)=>{
 for(let j=1;j<ref.length;j++)if(ref[j][0]>=v){
   const [x,y]=ref[j-1],[xx,yy]=ref[j]
   return pair(y,yy,clamp((v-x)/Math.max(.22,xx-x)))
 }
 return ref.at(-1)[1]
}
export function imagePlane(im,map){
 const {w,h,image,points:p}=im
 const [x1,y1]=p[468],[x2,y2]=p[473],gap=hypot(x2-x1,y2-y1)
 const cx=(x1+x2)*.5,cy=(y1+y2)*.5
 const cs=(x2-x1)/gap,sn=(y2-y1)/gap,s=gap/63.24
 const rgb=image.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data
 const pixel=(u,v)=>[cx+(u*cs+v*sn)*s,cy+(sn*u-cs*v)*s]
 const local=([x,y])=>[((x-cx)*cs+(y-cy)*sn)/s,((x-cx)*sn-(y-cy)*cs)/s]
 const region=(x,y)=>{
   if(!map)return 3
   const i=clamp(y*map.h/h|0,0,map.h-1)*map.w+clamp(x*map.w/w|0,0,map.w-1)
   return im.excluded?.pixels[i]?6:map.classes[i]
 }
 const color=(x,y)=>{
   const ix=4*(clamp(round(y),0,h-1)*w+clamp(round(x),0,w-1))
   return [rgb[ix],rgb[ix+1],rgb[ix+2]]
 }
 const sample=(x,y)=>{
   const [u,v]=pixel(x,y)
   return color(u,v)
 }
 return {p:p.map(local),w,h,s,pixel,local,region,color,sample,rgb,map}
}

const browSequences=[[[107,66,105,63,70],[55,65,52,53,46]],[[336,296,334,293,300],[285,295,282,283,276]]]
export function readBrow(photo,j){
 const {p,sample,pixel,region}=photo,side=j?1:-1
 const [top,low]=browSequences[j]
 const line=top.map((k,i)=>[abs(p[k][0]+p[low[i]][0])*.5,.5*(p[k][1]+p[low[i]][1])])
 const breaks=[]
 for(let x=3;x<=68;x+=.5){
  const y0=horizontal(x,line)-1.7
  const samples=[],clear=[]
  for(let t=-10.;t<=13.;t+=.5){
   const y=y0+t
   const [u,v]=pixel(side*x,y)
   const kind=region(u,v)
   const lum=dot(...sample(side*x,y))
   if(kind!==1&&kind!==5&&t>5.)clear.push(lum)
   samples.push([t,lum,kind])
  }
  // A skin-to-skin intensity profile, sampled normal to the local brow
  // strip. The supraorbital shadow is a slope, not a second brow margin.
  const high=max(42,median(clear,.74)||median(samples.map(t=>t[1]),.87))
  const under=median(samples.filter(([t,,k])=>t< -4.5&&k===3).map(v=>v[1]),.82)
  const low=clamp(under||high,.59*high,1.19*high)
  const curve=samples.map(([t,v,k])=>{
    const skin=pair(low,high,clamp((t+7)/15))
    const a=clamp((skin-v)/(skin+12))
    return k===3?a:k===6||k===1||k===5?0:a*.12
  })
  const filtered=curve.map((v,i)=>.46*v+.27*((curve[i-1]??v)+(curve[i+1]??v)))
  let peak=0,best=0
  for(let i=1;i<curve.length-1;i++){
    const score=filtered[i]*exp(-.5*(samples[i][0]/4.35)**2)
    if(score>best){best=score;peak=i}
  }
  const cut=max(.095,.28*filtered[peak])
  let a=peak,b=peak
  while(a>1&&max(filtered[a-1],filtered[a-2])>cut)a--
  while(b<curve.length-2&&max(filtered[b+1],filtered[b+2])>cut)b++
  let sum=0,w=0,ink=0
  const weights=[]
  for(let i=a;i<=b;i++){
    const t=samples[i][0],v=filtered[i]
    const weight=smooth(cut*.78,max(cut+.11,.72*filtered[peak]),v)*smooth(.09,.30,v)
    weights.push(weight)
    w+=weight;sum+=weight*t;ink+=weight*v
  }
  const mean=sum/max(.15,w)
  const edge=q=>{
    let at=q*w
    for(let i=0;i<weights.length;i++){
      if(weights[i]>at)return samples[i+a][0]+.5*(at/weights[i]-.5)
      at-=weights[i]
    }
    return mean
  }
  // Reject a lock or glasses crossing the chart. Independent percentiles
  // measure actual upper and lower edges (a first moment forced equality).
  const reliable=smooth(.14,.31,best)*smooth(34,23,b-a)
  w*=reliable
  const q=smooth(1.87,6.8,w)
  breaks.push({x,w,y:y0+q*mean,density:ink*reliable/max(.1,w),
    up:max(.1,(edge(.94)-mean)/.88),down:max(.1,(mean-edge(.06))/.88)})
 }
 const mid=breaks.filter(v=>v.x>17&&v.x<46)
 const density=median(mid.map(t=>t.density))
 const center=median(mid.map(t=>t.w),.57)
 const trust=smooth(3.,10.,center)*smooth(.17,.41,density)*smooth(.66,1.7,photo.s)
 const keep=breaks.filter((q,i)=>q.w>max(1.47,center*.225)&&
   (breaks[i-2]?.w||0)+(breaks[i+2]?.w||0)>center*.51)
 const x0=pair(line[0][0]-2,clamp((keep[0]?.x||12)-.25,5.1,20.7),trust)
 const x1=pair(line.at(-1)[0]+.48,clamp((keep.at(-1)?.x||55)+.85,43.1,65.),trust)
 const peak=mid.reduce((a,b)=>a.y>b.y?a:b)
 const result=[]
 for(let k=0;k<6;k++){
   const u=(browX[k]-browX[0])/(browX[5]-browX[0])
   const x=pair(x0,x1,u)+(k===3?.26*clamp(peak.x-39,-5,6)*trust:0)
   let v={x,y:0,density:0,up:0,down:0},total=0
   for(let b of breaks){
    const d=(b.x-x)/1.73
    const weight=exp(-.5*d*d)*clamp(b.w/max(1.,center*.77),.18,1.)
    total+=weight
    for(let name of ['y','up','down','density'])v[name]+=b[name]*weight
   }
   for(let n of ['y','up','down','density'])v[n]=v[n]/total
   result.push(v)
 }
 return {side,trust,nodes:result,density,center}
}

export function readAppearance(photo,opts={}){
 const {isFemale=null}=opts
 const {map,local,color,pixel}=photo
 const leftEdge=[],rightEdge=[]
 let hair=[],top=[],bottom=[],coverage=0,head=0,accessory=0,frames=0,low=0
 const base=[[],[],[]],shade=[[],[],[]]
 if(map){
   const sx=photo.w/map.w,sy=photo.h/map.h
   for(let j=0;j<map.classes.length;j++){
    const which=map.classes[j]
    if(!which)continue
    const xx=(j%map.w+.5)*sx,yy=((j/map.w|0)+.5)*sy
    const [u,v]=local([xx,yy]),x=abs(u)
    if(x>177||v>223||v< -353)continue
    if(v<29&&v>-34&&x<65){frames++;if(which===5)accessory++}
    if(v>58&&v<114&&x<57)head++
    if(which===1){
      top.push(v);if(v< -113)low++
      if(v> -54&&v<82){hair.push(x);(u<0?leftEdge:rightEdge).push(x)}
      if(v>26&&v<80&&x<48)bottom.push(v)
      if(v>58&&v<114&&x<57)coverage++
      if(j%3===0){
       const mx=j%map.w,my=(j/map.w)|0
       const inner=mx>0&&mx<map.w-1&&my>0&&my<map.h-1&&
         map.classes[j-1]===1&&map.classes[j+1]===1&&map.classes[j-map.w]===1&&map.classes[j+map.w]===1
       if(inner){
        const col=color(xx,yy)
        for(let d=0;d<3;d++)shade[d].push(col[d])
       }
      }
    }
   }
 }
 for(let x=-56;x<57;x+=.7)for(let y=-90;y<56;y+=.7){
    let a=abs(x)
    if(!((a>23&&a<49&&y<-30&&y>-53)||(a<23&&y>31&&y<47)||(a>12&&a<28&&y< -84)))continue
    const [u,v]=pixel(x,y)
    if(u<1||v<1||u>photo.w-2||v>photo.h-2||photo.region(u,v)!==3)continue
    const c=color(u,v)
    for(let j=0;j<3;j++)base[j].push(c[j])
 }
 const skin=base.map(v=>median(v,.59))
 const pigment=shade[0].length>=16?shade.map(v=>median(v,.26)):[32,25,22]
 const hairLuma=shade[0].map((r,idx)=>.265*r+.643*shade[1][idx]+.092*shade[2][idx])
 const medHairL=max(14,median(hairLuma,.45)),hiHairL=median(hairLuma,.92)
 const hairShine=hairLuma.length>=24?+clamp(.58+(hiHairL-medHairL)/max(42,medHairL*.85+28)*.72,.52,1.45).toFixed(2):null
 const skinL=.265*skin[0]+.643*skin[1]+.092*skin[2]
 const expCorr=skinL>40?clamp(158/max(105,min(225,skinL)),.80,1.04):1
 const hairTint=shade[0].length>=16?pigment.map(c=>+clamp((c*expCorr)/255,.045,.78).toFixed(3)):null
 const high=median(top,.992),end=median(top,.009),width=median(hair,.987),bang=median(bottom,.106)
 const length=low/max(150,hair.length)
 const visibility=coverage/max(1,head),specs=accessory/max(1,frames)
 const bounds=[local([0,0]),local([photo.w,0]),local([0,photo.h]),local([photo.w,photo.h])]
 // Crown is only truly clipped by image border when the frame top sits within 5.5mm of actual detected hair top!
 const topBound=Math.min(bounds[0][1],bounds[1][1])
 const cropped=topBound<(Number.isFinite(high)?Math.min(127,high+5.5):118)
 const croppedLow=Math.max(bounds[2][1],bounds[3][1])> -137
 const endClipped=end<=Math.max(bounds[2][1],bounds[3][1])+10
 const sideClipped=width>=Math.min(...bounds.map(b=>abs(b[0])))-6
 // A turn can move the eye centre relative to the whole hairstyle.
 // Preserve the original outer quantile for the style classifier.
 const bilateralWidth=leftEdge.length>50&&rightEdge.length>50?
   .5*(median(leftEdge,.987)+median(rightEdge,.987)):null
 const metrics={high,end,width,bilateralWidth,earWindows:earWindows(photo),clearance:browClearance(photo),bang,length,visibility,specs,cropped,croppedLow,endClipped,sideClipped}

 let haircut=-1
 if(map&&top.length>250&&visibility>.14){
   if(length>.11&&end< -143)haircut=isFemale&&bang>0&&bang<50?18:8
   else if(isFemale){
     if(!cropped&&high>134&&end< -28&&width<113)haircut=bang>0&&bang<54?17:9
     else if(end< -62&&width>78)haircut=7
     else haircut=bang>0&&bang<54?17:11
   }else{
     if(!cropped&&high>138&&end< -28&&width<113)haircut=9
     else if(!cropped&&end< -58&&width>78)haircut=7
     else if(!cropped&&high<122&&width<80)haircut=6
     else if(!cropped&&(width<81&&high<130))haircut=1
     else if(!cropped&&high>128&&width<106)haircut=bang>0&&bang<48?2:4
     else if(!cropped&&!croppedLow)haircut=0
   }
 }
 const ranked=map&&top.length>250&&visibility>.14?matchHair(photo,{isFemale,metrics}):[]
 const fit=ranked[0]
 if(fit&&fit.score>(cropped?.63:.59)&&(!cropped||length>.11||isFemale!==null))haircut=fit.id

 if(Number.isInteger(opts.cut)&&hairStyles[opts.cut])haircut=opts.cut
 const rel=isFinite(high)&&high>90&&width>60
 const hairAdjust={}
 if(rel&&haircut>=0){
   const ext=salon[haircut]
   const preset=hairStyles[haircut]?.[1]||{}
   const topGoal=ext?.high??high
   const sideGoal=ext?.width??width
   if(!cropped)hairAdjust.crownVolume=bound((preset.crownVolume||0)+(high-topGoal)/27,-.63,.67)
   if(!sideClipped)hairAdjust.sideVolume=bound((preset.sideVolume||0)+(width-sideGoal)/24.,-.75,.73)
   if([9,11,17].includes(haircut)){
     const sleek=smooth(129,113,high)*smooth(95,77,width)
     if(sleek>.05){
       hairAdjust.blowout=bound((preset.blowout||.8)*(1-.74*sleek),.10,.9)
       hairAdjust.rootAir=bound((preset.rootAir||.35)*(1-.70*sleek),.04,.6)
       hairAdjust.disorder=bound((preset.disorder||.3)*(1-.48*sleek),.06,.6)
       if(!(bang>0&&bang<43))hairAdjust.faceVeil=bound((preset.faceVeil||.7)*(1-.82*sleek),.05,.85)
     }
   }
   if(!cropped&&fit?.id===haircut)Object.assign(hairAdjust,hairlineEstimate(photo,haircut))
   if([1,6].includes(haircut)&&!cropped)hairAdjust.topCrop=bound((high-topGoal)/16.,-.49,.52)
   const kind=preset.cutStyle||0
   const bottomEdge=Math.max(bounds[2][1],bounds[3][1])
   if(ext&&!croppedLow&&end>bottomEdge+10&&(kind===2||kind===3)){
     const offset=clamp((ext.end-end)/(kind===2?42.:71.),-.59,.6)
     hairAdjust.hairLength=bound((preset.hairLength||0)+offset,-1.,1.)
   }
 }
 const scalp=scalpReading(photo)
 const bare=scalp?.state==='bare'
 // Do not assign male buzzcut (#6) to women whose sleek pulled-back hairline looks compact to scalpReading
 const sparse=scalp?.state==='sparse'&&!isFemale
 if(bare||sparse){
   haircut=sparse?6:-1
   ranked.length=0
   if(sparse)Object.assign(hairAdjust,{hairLength:-.66,recession:.79,topCrop:-.15,taper:.27,taperHeight:.17,disorder:.47})
 }
 return {scalp,monochrome:Math.max(...skin)-Math.min(...skin)<12,brows:[0,1].map(k=>readBrow(photo,k)),skin,pigment,hairTint,hairShine,confidence:base[0].length>240,
     hair:haircut,ranked:ranked.filter(u=>u.score>.52).slice(0,4),match:hairAdjust,hasSpecs:specs>.009,hasHair:map?(!bare&&(sparse||visibility>.08||top.length>360)):null,
     metrics}
}
