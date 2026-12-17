// Estimate the hidden envelope. Visible skin, marked measurements, inferred
// anatomy and a residual relative to a known hairstyle are separate sources.
import anthropometry from '../lib/cranial-prior.json' with {type:'json'}
import groom from '../lib/groom-sensitivity.json' with {type:'json'}
import {scalpReading,quantile}from './scalp.js'
import {facialSpans,hairSectors}from './head-evidence.js'
import {clamp,smooth}from '../rig.js'
import {theta}from './head-surface.js'
const {max,min,abs}=Math
const floor=[119,99,141,111,116,34.6,51.15]
const bound=(x,v)=>clamp(x,-v,v)
const round=x=>+x.toFixed(3)
const band=(array,k)=>quantile(array,k,null)
// Relative eye spacing varies even when the skull stays unchanged. Compare
// the pupil-based scale with the fitted camera and a trimmed group of
// periocular, cheek, mid-face and jaw lengths. Never touch marked positions.
function robustScale(im,L,spans,preset){
 const P=im.plane.p
 const ipd=im.plane.s
 const yaw=L.yaw*Math.PI/180
 const lens=L.mag*Math.cos(yaw)/ipd-1.001
 const ref=preset?.spans||floor
 const width=(abs(P[33][0]-P[133][0])+abs(P[362][0]-P[263][0]))/52.6
 const cues=[width,...[2,3,4].map(i=>spans[i]/(ref[i]||floor[i]))]
   .filter(t=>t>.76&&t<1.25).sort((a,b)=>a-b)
 if(cues.length<3||!Number.isFinite(lens))return 1
 const mid=.5*(cues[(cues.length-1)>>1]+cues[cues.length>>1])-1
 const change=.93*lens+.29*mid
 const support=smooth(.005,.018,abs(change))*smooth(19,7,abs(L.yaw))*
    smooth(17,6,abs(L.pitch))*(lens*mid<0?.28:1)
 return Math.exp(-bound(change,.052)*support)
}
function rimDisplacement(v){
 const bySide=[[],[]],height=[[],[]]
 for(let q of v.obs){
   const t=theta(q.k),a=abs(t),s=+(t>0)
   if(q.kind!=='skin'||q.zone!=='ear'||!q.weight)continue
   if(a>73&&a<102)bySide[s].push(q.distance)
   if(a<=87)height[s].push((v.L.oy-q.target[1])/v.L.mag)
 }
 const pair=bySide.map(m=>band(m,.5)),y=height.map(m=>band(m,.88))
 const both=pair.every(t=>t!=null)&&abs(pair[0]-pair[1])<6&&bySide.every(m=>m.length>=3)
 return {lateral:both?bound(.5*(pair[0]+pair[1]),3.6):null,
    elevation:y.every(t=>t!=null)&&abs(y[0]-y[1])<6?bound(.5*(y[0]+y[1])-13,4):null}
}
export function estimateVault(im,view,base,opt={}){
 const L=view.L
 if(im.profile||im.synthetic||!im.plane||abs(L.yaw)>22||abs(L.pitch)>22||opt.prior===false)return null
 const userMask=!!im.excluded?.pixels
 const meta=im.appearance,sc=userMask?scalpReading(im.plane):meta?.scalp
 const spans=facialSpans(im,L.yaw,L.pitch)
 if(!spans||spans.filter(Number.isFinite).length<3)return null
 const pick=meta?.ranked?.[0],preset=pick&&groom[pick.id]
 const subj=opt.hairPrior!==false&&sc?.state==='covered'&&!userMask&&pick?.score>.72&&abs(L.yaw)<17&&abs(L.pitch)<14
 const reliability=smooth(22,5,abs(L.yaw))*smooth(22,6,abs(L.pitch))
 const ear=rimDisplacement(view)
 const n=anthropometry
 const size=robustScale(im,L,spans,subj?preset:null)
 const dif=spans.map((x,k)=>{
  const ref=subj&&preset?.spans[k]||floor[k]
  return x==null?null:bound((x*size-ref)/ref*n.xmean[k],2.5*n.deviation[k])
 })
 // Anthropometric breadth, bitragion-coronal ARC and anterior-posterior
 // length. Regress changes only. A tape arc is not crown height.
 const dim=n.ymean.map((_,a)=>dif.reduce((t,d,k)=>t+(d==null?0:d)*n.slope[k][a]*(k>4?.43:1),0))
 const left=dif[0]??0,right=dif[1]??0
 const front=bound((left+right)/2,5)
 const local=ear.lateral
 const e=local==null?0:bound(local-.32,2.6)
 const arc=dim[1]-.79*dim[0]
 const aim={
   skullWidth:bound(.043*dim[0]+.048*front+.113*e,.59),
   crown:bound(arc/26+.024*(ear.elevation??0),.51),
   occiput:bound(dim[2]/24,.35)
 }
 const exposed=view.obs.filter(q=>q.kind==='skin'&&abs(theta(q.k))<=30)
 const bare=exposed.length>8
 const lateral=view.obs.filter(q=>q.kind==='skin'&&abs(theta(q.k))>34&&abs(theta(q.k))<69).length
 const support=min(1,.46+(ear.lateral==null?0:.2)+.18*dif.slice(0,2).filter(Number.isFinite).length)
 const terms=[]
 const push=(target,weight,coeff,cap=2.75)=>{
    if(!(weight>.0001)||!Number.isFinite(target))return
    terms.push({target,weight,coeff,cap})
 }
 // Soft anatomical ties are deliberately weaker than a marked rim or a
 // real, unoccluded side view. Relative to an existing character, retain
 // a fraction of nonzero settings when no direct measurement is available.
 for(let [k,proposal]of Object.entries(aim)){
   const exposedSkin=k==='crown'?bare:k==='skullWidth'?lateral>12:false
   const scope=(k==='skullWidth'?1.12:k==='crown'?.78:.54)*support*reliability*(exposedSkin?.18:1.)
   push(4.5*(proposal-(base[k]||0)*.58),scope,{[k]:4.5})
 }
 const hair=smooth(.72,.93,pick?.score||0)
 const sector=subj?hairSectors(sc):[]
 let hairWeight=0,sections=0
 if(subj&&preset&&!bare&&sector.filter(Number.isFinite).length>=3){
   // Subtract the hairstyle's nominal volume; estimate changes only.
   // An implausible or truncated coiffure loses its weight.
   let available=[]
   for(let i=0;i<sector.length;i++){
     const ref=preset.shape[i]
     if(!ref||sector[i]==null)continue
     const [mu,c,w]=ref,delta=sector[i]*size-mu
     if(abs(delta)>16)continue
     available.push({i,delta,c,w})
   }
   const med=quantile(available.map(q=>abs(q.delta)))
   const conf=smooth(13,6,med)*hair*reliability
   if(available.length>=3&&conf>.015){
    for(const {i,delta,c,w}of available){
     const coeff={crown:bound(c,20),skullWidth:bound(w,16)}
     const factor=i===5?.66:1
     const target=delta-coeff.crown*(base.crown||0)-coeff.skullWidth*(base.skullWidth||0)
     push(target,.129*factor*conf,coeff,3.15)
    }
    hairWeight=conf;sections=available.length
   }
 }
 if(sc?.state==='sparse'&&!bare){
   const edge=quantile(sc.rays.filter(q=>abs(q.dir)<16).map(q=>q.end))
   if(edge>91&&edge<137)push(bound(edge-114,9)-15.2*(base.crown||0),.046*reliability,{crown:15.2},4)
 }
 return {terms,spans:spans.map(x=>x==null?null:round(x)),ear,aim,
   size:round(size),hairWeight:round(hairWeight),sections,estimate:dim.map(round),state:sc?.state,
   visible:bare,exposed:exposed.length,reliability:round(reliability*support),style:subj?pick.id:null}
}
export function priors(prior,keys,delta){
 return (prior?.terms||[]).map(({target,weight,coeff,cap})=>{
   const values=keys.map(k=>coeff[k]||0)
   const e=target-values.reduce((s,w,i)=>s+delta[i]*w,0)
   return {e,weight,values,cap}
 })
}
