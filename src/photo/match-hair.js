import {orientation,compareDirection}from './hair-direction.js'
import details from '../lib/groom-detail.json' with {type:'json'}
import coverage from '../lib/groom-shapes.json' with {type:'json'}
import previous from '../lib/groom-previous.json' with {type:'json'}
import {hairStyles}from '../lib/groom-styles.js'
import {W,H,top,cell,footprint} from './silhouette.js'
import {clamp,smooth}from '../rig.js'
const decode=rle=>{
 const x=new Uint8Array(W*H)
 for(let i=0,j=0;i<rle.length;i+=2){
  x.fill(rle[i+1],j,j+rle[i]);j+=rle[i]
 }
 return x
}
const patterns=coverage.map(decode)
const earlier=patterns.map((_,id)=>previous[id]?decode(previous[id].mask):null)
const {abs,min,max,round}=Math

const MALE_BARBER_CUTS=new Set([1,3,6,12,13,14])
const BOY_SHORT_CUTS=new Set([0,2,4,5])
const FEMALE_CUTS=new Set([7,8,9,10,11,15,16,17,18])

export function matchHair(photo,opts={}){
 const query=footprint(photo),flow=orientation(photo)
 const head=clamp((photo.p[234][0]+photo.p[454][0])*.5,-23,23)
 return rankHair(query,flow,head,opts)
}

// Each template represents an appearance, not another class. A change in
// styling must not force photos of a straighter cut into a wavy category.
export function rankHair(query,flow,head,{isFemale=null,metrics=null}={}){
 const compactFront=metrics&&Number.isFinite(metrics.end)&&metrics.end> -88&&(metrics.width||0)<98
 const hasWispyBang=metrics&&metrics.bang>0&&metrics.bang<56
 const clearlyLong=metrics&&Number.isFinite(metrics.end)&&metrics.end< -132&&(metrics.length||0)>.10

 const evaluate=(reference,detail,cost,id)=>{
  // When a straight curtain and waves have a similar projected area,
  // the measured spread and the visible end of the cut help break ties.
  // A missing hem, or a cropped crown, must not vote for a shorter cut.
  if(metrics&&hairStyles[id]?.[1]?.cutStyle===3){
    // Width responds to head breadth and styling even within a cut.
    // The visible hem is steadier. Back up that one row of evidence
    // with the segmented area below the jaw, relative to the temples.
    const widthKnown=!metrics.sideClipped
    const hemKnown=!metrics.croppedLow&&!metrics.endClipped
    if(widthKnown&&Number.isFinite(metrics.width)&&Number.isFinite(detail?.width))
      cost+=.020*smooth(6,24,abs(metrics.width-detail.width))
    if(hemKnown&&Number.isFinite(metrics.end)&&Number.isFinite(detail?.end)){
      cost+=.041*smooth(9,47,abs(metrics.end-detail.end))
      if(widthKnown&&metrics.length>0&&detail.length>0){
        const ratio=(metrics.length+.12)/(detail.length+.12)
        cost+=.020*smooth(.14,.64,abs(Math.log(ratio)))
      }
    }
  }
  const field=detail?.field
  const a=compareDirection(flow,field),b=compareDirection(flow,field,true)
  let score=-1,bestFlip=false,direction=0,rank=-1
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
    const fwd=2*common/max(1,sum),rev=2*reverse/max(1,revSum)
    const penalty=.006*abs(shift)+.12*abs(scale-1)+cost
    const mirror=rev+.112*b>fwd+.112*a
    const s=(mirror?rev:fwd)-penalty
    const clue=mirror?b:a
    if(s+.112*clue>rank){
      score=s;direction=clue;bestFlip=mirror;rank=s+.112*clue
    }
   }
  }
  return {score,direction,bestFlip,rank}
 }
 const rank=patterns.map((reference,id)=>{
  const a=evaluate(reference,details[id],0,id)
  const b=earlier[id]?evaluate(earlier[id],previous[id],.018,id):null
  const {score,direction,bestFlip}=b&&b.rank>a.rank?b:a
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
  return {id,rawScore:+score.toFixed(4),score:+adjScore.toFixed(4),direction:+direction.toFixed(4),mirrored:bestFlip,rank:+(adjScore+.112*direction).toFixed(5)}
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

// A rear projection is only meaningful for a near-profile view. Use
// eye-to-chin height as the scale. An estimated tragus behind hair is a
// good sign cue, but its distance from the nose is an unreliable ruler.
export function profileHair(p){
 const pts=p?.points,m=p?.parts
 if(!m?.classes||!pts||p.synthetic)return null
 let nose,eye,chin,side,angle
 if(p.profile&&pts.length>=9){
   nose=pts[1][0];eye=pts[7][1];chin=pts[6][1]
   side=Math.sign(nose-pts[8][0]);angle=1
 }else if(pts.length>=474&&abs(p.pose?.yaw||0)>=52){
   nose=pts[4][0];eye=(pts[468][1]+pts[473][1])*.5;chin=pts[152][1]
   side=Math.sign(nose-(pts[234][0]+pts[454][0])*.5)
   angle=Math.sin(min(90,abs(p.pose.yaw))*Math.PI/180)
 }else return null
 const unit=chin-eye
 if(!side||!(unit>=20&&unit<p.h*.76)||abs(p.pose?.pitch||0)>22)return null
 const sx=p.w/m.w,sy=p.h/m.h
 const projected=unit*(.24+.76*angle)
 if(projected/sx<26||min(side>0?nose:p.w-nose,3.6*unit)<2.05*projected)return null
 // Cross sections measured in local face units. For each row store the
 // full reach and the longest empty interval bounded by substantial hair.
 // This distinguishes the arch behind a high knot from a wide bob.
 let rows=0,arch=0,top=0,reach=0,nape=0,waist=0,tail=0,edge=0,width=0
 const pixel=sx/projected,continuous=max(.032,1.7*pixel)
 for(let y=0;y<m.h;y++){
   const v=((y+.5)*sy-eye)/unit
   if(v<-.88||v>1.42)continue
   let a=Infinity,b=-Infinity,start=Infinity,prev=-Infinity,split=0
   const finish=()=>{
     if(prev-start+pixel<max(.05,1.9*pixel))return
     if(b>1.28&&b-a>.12&&prev-start>.10)split=max(split,start-b)
     a=min(a,start);b=prev
   }
   for(let k=0;k<m.w;k++){
     const x=side>0?m.w-1-k:k
     const u=side*(nose-(x+.5)*sx)/projected
     if(u<1.02)continue
     if(u>3.5)break
     if(m.classes[y*m.w+x]!==1)continue
     if(u-prev>continuous){finish();start=u}
     prev=u
   }
   finish()
   if(b-a<.085)continue
   const gap=split>max(.078,2.5*pixel)?split:0
   rows++
   if(v<.24){
     if(gap>0)arch++
     top++;reach+=b
   }else if(v>=.50&&v<.94){
     nape++;waist+=b-a-gap
   }else if(v>=1&&v<1.41){
     tail++;edge+=a;width+=b-a-gap
   }
 }
 const step=sy/unit
 if(rows*step<.92||top*step<.44||tail*step<.22)return null
 return {arch:arch*step,reach:reach/top,waist:nape?waist/nape:Infinity,
         edge:edge/tail,width:width/tail,yaw:angle}
}

export function refineHairWithSideViews(frontApp,allPhotos,isFemale=null){
 const cur=frontApp?.hair
 if(!(cur>=0)||frontApp.scalp?.state==='bare'||(frontApp.scalp?.state==='sparse'&&!isFemale))return frontApp
 const f=frontApp.metrics||{},bang=f.bang>0&&f.bang<47
 const compact=(f.width??110)<104&&(f.length??0)<(f.width<90?.31:.25)
 const suggestions=[]
 for(const p of allPhotos.slice(1)){
   const s=profileHair(p)
   if(!s)continue
   // Resolve competing categories only. A shoulder-length tail on its
   // own is evidence for neither loose hair nor the height of a tie.
   const free=s.edge>1.36&&s.width<1.02
   // A dense elastic can occlude its own arch. Require both substantial
   // reach and a wide neck in that case. A short bob cannot supply a tail.
   const high=free&&s.reach>2.12&&(s.arch>.095||s.reach>2.32&&s.waist>.72&&s.edge>1.47)
   const low=free&&s.arch<.035&&s.waist<.69&&s.width<.79&&s.reach<2.31
   if(isFemale!==false&&compact&&(high||low)){
     suggestions.push(high?(cur===17||bang?17:9):11)
   }else if(![8,10,16,18].includes(cur)&&s.width>.86&&s.edge<1.30&&s.waist>.73&&
      !f.croppedLow&&f.end< -133&&f.length>.13){
     suggestions.push(isFemale&&bang&&f.end> -189?18:8)
   }
 }
 if(!suggestions.length||!suggestions.every(k=>k===suggestions[0]))return frontApp
 const promoted=suggestions[0]
 if(promoted===cur)return frontApp
 const list=frontApp.ranked||[]
 const item=list.find(u=>u.id===promoted)
 // Do not fabricate a frontal score from a profile. Keep the actual
 // frontal alternatives and let the editor expose a manual override.
 if(!item&&list.length&&list[0].score>.82)return frontApp
 const ranked=item?[item,...list.filter(u=>u!==item)]:list
 return {...frontApp,hair:promoted,match:{},ranked,sideHairPromoted:promoted}
}

// Preserve the alternative presets. Scores are similarities between
// projections, not probabilities of a person's actual hairstyle.
export function hairGuidance(app){
 const {ranked,metrics:m,hair,sideHairPromoted}=app||{}
 if(!ranked?.length||!m||hair<0||sideHairPromoted!=null)return ''
 const many=ranked.length>1
 const near=many&&Math.abs(ranked[0].rank-ranked[1].rank)<.032
 const tied=[9,11,17].includes(hair)
 const long=ranked.slice(0,2).some(q=>hairStyles[q.id]?.[1]?.cutStyle===3)
 if(m.cropped&&(m.croppedLow||long&&m.endClipped))return '头顶和下方都在画面边缘。请稍微退后，拍全头顶和发尾。'
 if(m.cropped&&long)return '头顶可能被裁切。请拍全头顶和发尾，方便区分长度相近的披发。'
 if(m.cropped)return '照片可能裁到头顶。拍全头顶能更好地判断发根高度。'
 if(tied&&near)return '正面难看清发圈高度。可补充一张露出后脑的正侧照，或切换候选发型。'
 if(long&&(m.croppedLow||m.endClipped))return '照片可能裁到发尾。请拍到肩膀下方，或点选候选发型。'
 if(m.sideClipped)return '头发靠近画面边缘。左右多留一些空间，有助于估计蓬松度。'
 if(near)return '几款发型轮廓相近。点选候选发型，比较分线和发尾。'
 return ''
}
