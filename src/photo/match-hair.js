import {orientation,compareDirection}from './hair-direction.js'
import details from '../lib/groom-detail.json' with {type:'json'}
import coverage from '../lib/groom-shapes.json' with {type:'json'}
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
// Compare the visible hair against its projected coverage on the rig.
// Fit a common offset plus a small variation in hair volume and length.
// The same criterion is used for all cuts. Unseen pixels have no weight.
export function matchHair(photo){
 const query=footprint(photo),flow=orientation(photo)
 const head=clamp((photo.p[234][0]+photo.p[454][0])*.5,-23,23)
 const rank=patterns.map((reference,id)=>{
  let score=-1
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
    // A mirrored cut can be a different comb direction. Keep it as a
    // secondary score with an explicit penalty.
    const s=2*max(common/max(1,sum),reverse*.965/max(1,revSum))
    score=max(score,s-.006*abs(shift)-.12*abs(scale-1))
   }
  }
  const direction=compareDirection(flow,details[id]?.field)
  // Hair flow breaks near ties. Only observed coverage controls the
  // confidence used to estimate the hidden scalp.
  return {id,score:+score.toFixed(4),direction:+direction.toFixed(4),rank:+(score+.039*direction).toFixed(5)}
 })
 return rank.sort((a,b)=>b.rank-a.rank)
}

// Estimate only the visible part of the hairline. Use the lower boundary
// in several neighbouring columns, ignoring tiny disconnected components.
export function hairlineEstimate(photo,id){
 const query=footprint(photo),pattern=patterns[id]
 function boundary(arr,x){
   const j=round((top-22)/cell)
   for(let y=j;y>=2;y--){
    const i=y*W+x
    if(arr[i]>6&&arr[i-W]>6&&arr[i-2*W]>6)return top-y*cell
   }
   return null
 }
 function band(lo,hi){
  const sample=[]
  for(let x=0;x<W;x++){
   const a=abs(x+.5-W/2)*cell
   if(a<lo||a>=hi)continue
   const u=boundary(query,x),v=boundary(pattern,x)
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
 if([1,6,9,11,13].includes(id)){
  const h=.46*a+.54*b
  return {frontEdge:limits(h/20,.52),cornerEdge:limits((c-h*.66)/23,.42),
     centerPeak:limits((b-a)/17,.42)}
 }
 if([0,2,3,4,5,12,14].includes(id))return {fringeDrop:limits(-(.44*a+.34*b+.22*c)/31,.38)}
 return {}
}
