import {orientation,compareDirection}from './hair-direction.js'
import details from '../lib/groom-detail.json' with {type:'json'}
import coverage from '../lib/groom-shapes.json' with {type:'json'}
import {hairStyles}from '../lib/groom-styles.js'
import {W,H,top,cell,footprint} from './silhouette.js'
import {clamp,smooth}from '../rig.js'
const patterns=coverage.map(rle=>{
 const x=new Uint8Array(W*H)
 for(let i=0,j=0;i<rle.length;i+=2){
  x.fill(rle[i+1],j,j+rle[i]);j+=rle[i]
 }
 return x
})
const {abs,min,max,round}=Math

const MALE_BARBER_CUTS=new Set([1,3,6,12,13,14])
const BOY_SHORT_CUTS=new Set([0,2,4,5])
const FEMALE_CUTS=new Set([7,8,9,10,11,15,16,17,18])

export function matchHair(photo,opts={}){
 const {isFemale=null,metrics=null}=opts
 const query=footprint(photo),flow=orientation(photo)
 const head=clamp((photo.p[234][0]+photo.p[454][0])*.5,-23,23)
 const compactFront=metrics&&Number.isFinite(metrics.end)&&metrics.end> -88&&(metrics.width||0)<98
 const hasWispyBang=metrics&&metrics.bang>0&&metrics.bang<56
 const clearlyLong=metrics&&Number.isFinite(metrics.end)&&metrics.end< -132&&(metrics.length||0)>.10

 const rank=patterns.map((reference,id)=>{
  let score=-1,bestFlip=false
  for(let scale of [.935,1,1.073]){
   const u=new Int16Array(W)
   for(let shift of [-1,0,1]){
    const offset=shift+head/cell*.79
    for(let x=0;x<W;x++)u[x]=round((x-33.5-offset)/scale+33.5)
    let sum=0,revSum=0,common=0,reverse=0
    for(let y=0;y<H;y++){
      const k=top-y*cell
      const row=round((top-k/(1+(scale-1)*.7))/cell)
      if(row<0||row>=H)continue
      const weight=.58+.42*smooth(-195,-53,k)
      for(let x=0;x<W;x++){
        const m=query[y*W+x],col=u[x]
        if(m<0||col<0||col>=W)continue
        const n=reference[row*W+col],r=reference[row*W+W-1-col]
        revSum+=weight*(r+m)
        sum+=weight*(n+m)
        if(m===0)continue
        common+=weight*min(m,n)
        reverse+=weight*min(m,r)
      }
    }
    const fwd=common/max(1,sum),rev=reverse*.965/max(1,revSum)
    const s=2*max(fwd,rev)-.006*abs(shift)-.12*abs(scale-1)
    if(s>score){score=s;bestFlip=rev>fwd}
   }
  }
  const direction=compareDirection(flow,details[id]?.field)
  let genderBias=0
  if(isFemale===true){
   if(MALE_BARBER_CUTS.has(id))genderBias-=0.32
   else if(BOY_SHORT_CUTS.has(id))genderBias-=0.15
   // When a woman's hair is tied back behind the ears in front view, disambiguate from men's slick-back
   if(compactFront){
    if(id===11)genderBias+=0.095
    else if(id===17)genderBias+=hasWispyBang?0.105:0.045
    else if(id===9)genderBias+=hasWispyBang?0.045:0.085
    else if(id===7||id===15)genderBias+=0.03
   }
  }else if(isFemale===false){
   if(FEMALE_CUTS.has(id)){
    genderBias-=(id===8&&clearlyLong)?0.03:0.26
   }
  }
  const adjScore=clamp(score+genderBias,0,1)
  return {id,rawScore:+score.toFixed(4),score:+adjScore.toFixed(4),direction:+direction.toFixed(4),mirrored:bestFlip,rank:+(adjScore+.039*direction).toFixed(5)}
 })
 return rank.sort((a,b)=>b.rank-a.rank)
}

function lowerHairBoundary(arr,x){
 const j=round((top-22)/cell)
 for(let y=j;y>=2;y--){
  const i=y*W+x
  if(arr[i]>6&&arr[i-W]>6&&arr[i-2*W]>6)return top-y*cell
 }
 return null
}

// Estimate visible hairline height + asymmetric parting notch & lateral comb/sweep direction from tangent flow.
export function hairlineEstimate(photo,id){
 const query=footprint(photo),pattern=patterns[id]
 function band(lo,hi){
  const sample=[]
  for(let x=0;x<W;x++){
   const a=abs(x+.5-W/2)*cell
   if(a<lo||a>=hi)continue
   const u=lowerHairBoundary(query,x),v=lowerHairBoundary(pattern,x)
   if(u==null||v==null)continue
   sample.push(u-v)
  }
  if(sample.length<3)return 0
  sample.sort((a,b)=>a-b)
  const k=Math.floor(sample.length*.2),middle=sample.slice(k,sample.length-k)
  return middle.reduce((n,x)=>n+x,0)/middle.length
 }
 const a=band(0,14),b=band(14,31),c=band(31,46)
 const limits=(x,cap)=>round(100*clamp(x,-cap,cap))/100
 const out={}
 if([1,6,9,11,13].includes(id)){
  const h=.46*a+.54*b
  Object.assign(out,{frontEdge:limits(h/20,.52),cornerEdge:limits((c-h*.66)/23,.42),centerPeak:limits((b-a)/17,.42)})
 }else if([0,2,3,4,5,12,14].includes(id)){
  out.fringeDrop=limits(-(.44*a+.34*b+.22*c)/31,.38)
 }

 const cols=[]
 for(let x=0;x<W;x++){
  const xm=(x+.5-W/2)*cell
  if(abs(xm)>38)continue
  const u=lowerHairBoundary(query,x)
  if(u!=null)cols.push([xm,u])
 }
 if(cols.length>=11){
  const medY=cols.map(p=>p[1]).sort((p,q)=>p-q)[cols.length>>1]
  let peakX=0,peakGain=0
  for(let i=1;i<cols.length-1;i++){
   const smoothY=.25*cols[i-1][1]+.5*cols[i][1]+.25*cols[i+1][1]
   if(smoothY-medY>peakGain){peakGain=smoothY-medY;peakX=cols[i][0]}
  }
  const preset=hairStyles[id]?.[1]||{}
  const cut=preset.cutStyle||0
  if(peakGain>4.5){
   const estPart=limits(peakX/36,.62)
   if(cut>=2||preset.parting!==undefined){
    // A notch in the fringe is not necessarily a part at the roots.
    const prior=preset.parting||0
    const strength=clamp((peakGain-4.5)/9,0,1)
    const delta=clamp((estPart-prior)*strength*(cut>=2?.55:.21),-.15,.15)
    out.parting=limits(prior+delta,.64)
   }
  }
  const flow=orientation(photo)
  let sin2=0,wSum=0
  if(flow){
   for(let gy=2;gy<=6;gy++)for(let gx=3;gx<=10;gx++){
    const q=3*(gy*14+gx),conf=flow[q+2]
    if(conf>12){sin2+=flow[q+1]*conf;wSum+=conf*95}
   }
  }
  const leftDrop=cols.filter(p=>p[0]<-6).reduce((s,p)=>s+p[1],0)/max(1,cols.filter(p=>p[0]<-6).length)
  const rightDrop=cols.filter(p=>p[0]>6).reduce((s,p)=>s+p[1],0)/max(1,cols.filter(p=>p[0]>6).length)
  const massAsym=clamp((leftDrop-rightDrop)/22,-.55,.55)
  const flowAsym=wSum>150?clamp(sin2/wSum,-.55,.55):0
  const latSignal=.62*massAsym+.38*flowAsym
  if(abs(latSignal)>.08){
   if(cut===0&&![13].includes(id)){
    const baseComb=preset.combAcross||0
    const agree=massAsym*flowAsym>0
    const trust=(agree?.48:.18)*clamp((abs(latSignal)-.08)/.34,0,1)
    out.combAcross=limits(baseComb+trust*(-latSignal*1.15-baseComb),.92)
   }else if(cut>=2){
    out.sweep=limits(.45*(preset.sweep||0)+.55*latSignal,.58)
   }
  }
 }
 return out
}

// Disambiguate hidden posterior hair (ponytails, buns, shoulder-length back drape) when side/profile views exist!
export function refineHairWithSideViews(frontApp,allPhotos,isFemale=null){
 if(!frontApp||frontApp.scalp?.state==='bare'||(frontApp.scalp?.state==='sparse'&&!isFemale))return frontApp
 const sides=allPhotos.slice(1).filter(p=>p&&!p.synthetic&&p.parts?.classes)
 if(!sides.length)return frontApp

 let maxBunCells=0,maxLowBunCells=0,maxShoulderCells=0,validSide=0
 for(const p of sides){
  const {w:mw,h:mh,classes}=p.parts
  const sx=p.w/mw,sy=p.h/mh
  let noseX,eyeY,chinY,scalePx,dir
  if(p.profile&&p.points?.length>=9){
   noseX=p.points[1][0];const earX=p.points[8][0]
   dir=noseX>earX?1:-1
   eyeY=.35*p.points[0][1]+.65*p.points[1][1]
   scalePx=max(24,abs(noseX-earX)*.72)
   chinY=p.points[6]?.[1]??(eyeY+1.55*scalePx)
  }else if(p.points?.length>=468&&Math.abs(p.pose?.yaw||0)>=26){
   dir=(p.pose.yaw||0)>0?1:-1
   noseX=p.points[4][0]
   eyeY=.5*(p.points[468][1]+p.points[473][1])
   chinY=p.points[152][1]
   scalePx=max(24,abs(chinY-eyeY)*.88)
  }else continue

  const centerX=noseX-dir*.85*scalePx
  // Measure area-normalized posterior hair cells strictly BEYOND normal cranium occiput (rear > 1.62)
  // or genuinely cascading below chin/neck (relY > 1.92), immune to single-pixel collar noise!
  const cellScale=(mw*mh)/(256*256)
  let bunCells=0,lowBunCells=0,shoulderCells=0,hairCount=0
  for(let j=0;j<classes.length;j++){
   if(classes[j]!==1)continue
   const px=(j%mw+.5)*sx,py=((j/mw|0)+.5)*sy
   const rear=(-dir*(px-centerX))/scalePx
   const relY=(py-eyeY)/scalePx
   if(rear>.55){
    hairCount++
    if(rear>1.66&&relY>-.95&&relY<.35)bunCells++
    if(rear>1.58&&relY>=.35&&relY<1.65)lowBunCells++
    if(rear>.45&&relY>1.95)shoulderCells++
   }
  }
  if(hairCount>35*cellScale){
   validSide++
   maxBunCells=max(maxBunCells,bunCells/max(.25,cellScale))
   maxLowBunCells=max(maxLowBunCells,lowBunCells/max(.25,cellScale))
   maxShoulderCells=max(maxShoulderCells,shoulderCells/max(.25,cellScale))
  }
 }
 if(!validSide)return frontApp

 const cur=frontApp.hair
 const hasBang=(frontApp.metrics?.bang||99)<54&&(frontApp.metrics?.bang||0)>0
 let promoted=cur
 // Male subjects: never promote to female ponytails; only promote to #8 long hair if substantial shoulder drape exists in BOTH front & side
 if(isFemale===false){
  if([0,1,2,3,4,5,12,13,14].includes(cur)&&maxShoulderCells>140&&(frontApp.metrics?.end??0)< -105){
   promoted=8
  }
 }else{
  const compactIds=[0,1,2,3,4,5,6,7,9,11,12,13,14,15,17]
  if(compactIds.includes(cur)&&maxShoulderCells>115){
   promoted=hasBang?18:8
  }else if([0,1,2,3,4,5,7,11,12,13,14,15].includes(cur)&&maxBunCells>55&&maxShoulderCells<75){
   promoted=hasBang?17:9
  }else if([0,1,2,3,4,5,7,9,12,13,14,15].includes(cur)&&maxLowBunCells>55&&maxShoulderCells<85&&(frontApp.metrics?.width||0)<98){
   promoted=11
  }
 }

 if(promoted!==cur&&promoted>=0){
  const ranked=[{id:promoted,score:.88,direction:0,rank:.88},...(frontApp.ranked||[]).filter(r=>r.id!==promoted)].slice(0,4)
  return {...frontApp,hair:promoted,ranked,sideHairPromoted:promoted}
 }
 return frontApp
}
