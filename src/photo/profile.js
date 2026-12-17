// Orthogonal profile helper. Does not use a frontal landmark detection.
// Trace the segmented silhouette, then fit a 1-D nose/chin profile to its
// strongest local edge. The last three internal anchors remain weak priors.
const {ceil,floor,round,min,max,abs,hypot}=Math
const clip=(x,a,b)=>min(b,max(a,x))
const median=xs=>xs.sort((x,y)=>x-y)[xs.length>>1]
function largest(mask,w,h){
 const todo=new Int32Array(mask.length),marks=new Int32Array(mask.length)
 let count=0,best=0,next=0
 for(let i=0;i<mask.length;i++){
   if(marks[i]||mask[i]!==3)continue
   next++;marks[i]=next;todo[0]=i;let read=0,write=1
   while(read<write){
     const a=todo[read++]
     for(const b of [a-w,a-1,a+1,a+w]){
       if(mask[b]!==3||marks[b]||abs(b%w-a%w)>1)continue
       marks[b]=next;todo[write++]=b
     }
   }
   if(write>count){count=write;best=next}
 }
 if(count<max(580,w*h*.013))return null
 const left=new Int32Array(h).fill(w),right=new Int32Array(h).fill(-1)
 let top=h,bottom=-1
 for(let i=0;i<mask.length;i++)if(marks[i]===best){
   const x=i%w,y=i/w|0
   left[y]=min(left[y],x);right[y]=max(right[y],x)
   top=min(top,y);bottom=max(bottom,y)
 }
 return {left,right,top,bottom,count}
}
function locate(profile,dir,map,photo){
 const {left,right,top,bottom}=profile,{w,h,classes}=map
 const H=bottom-top+1
 if(H<72)return
 const edge=dir>0?left:right
 const outward=x=>dir===1?x:w-1-x
 const rough=y=>outward(edge[clip(round(y),top,bottom)])
 const bw=round(.008*H)
 const rx=y=>median(Array.from({length:2*bw+1},(_,j)=>rough(y+j-bw)))
 let merit=0,tipY,x0
 for(let y=ceil(top+H*.408);y<top+H*.801;y+=max(1,bw>>1)){
  const x=rx(y)
  if(x<3)continue
  const up=rx(y-H*.139)-x,down=rx(y+H*.091)-x
  const gap=bottom-y
  if(up<H*.024||down<H*.009||gap<H*.235)continue
  // Candidate must be on an outer edge, away from hair and clothing.
  let clean=0
  for(let j=-4;j<=4;j++){
   const k=round(y+H*j*.015)
   if(classes[k*w+outward(round(rx(k)-H*.041))]===0)clean++
  }
  const rank=(min(.093,up/H)*.66+min(.078,down/H)*.97)
    -max(0,(x-median([rx(y-.2*H),rx(y+.18*H),rx(y+.25*H)]))*.003)
    -.043*abs((y-top)/H-.62)+.003*clean
  if(rank>merit){merit=rank;tipY=y;x0=x}
 }
 if(!tipY||merit<.059)return
 const U=clip((bottom-tipY)/.352,.81*H,1.22*H)
 const sx=photo.w/w,sy=photo.h/h,C=photo.rgba
 const pixel=(x,y)=>(clip(round((outward(x)+.5)*sx-.5),0,photo.w-1)+photo.w*clip(round((y+.5)*sy-.5),0,photo.h-1))*4
 function lum(x,y){
   const i=pixel(x,y)
   return (C[i]+2*C[i+1]+C[i+2])/4
 }
 const trace=new Float32Array(h)
 const start=max(0,round(tipY-.255*U)),end=min(h-1,round(tipY+.48*U))
 const step=max(1,round(U*.0038)),offset=max(1,round(U*.0048))
 for(let y=start;y<=end;y++){
   const r=rx(y),space=.030*U
   let peak=0,pick=r
   for(let x=max(1,floor(r-space));x<min(w-1,r+space);x++){
     let grad=0
     for(let dy=-step;dy<=step;dy+=step){
       const i=pixel(x-offset,y+dy),j=pixel(x+offset,y+dy)
       for(let c=0;c<3;c++)grad+=abs(C[i+c]-C[j+c])
     }
     grad=grad/9-5*((x-r)/space)**2
     if(grad>peak){peak=grad;pick=x}
   }
   trace[y]=pick
 }
 const radius=round(U*.005)
 function xAt(y){
   return median(Array.from({length:radius*2+1},(_,j)=>trace[clip(round(y)+j-radius,start,end)]))
 }
 const line=(u,v)=>[clip((outward(u)+.5)*sx-.5,0,photo.w-1),clip((v+.5)*sy-.5,0,photo.h-1)]
 const select=(y0,a,p,b,sign,penalty,slope=0)=>{
   let best=-Infinity,winner
   for(let y=ceil(y0+a*U);y<=min(end,floor(y0+b*U));y++){
     const x=xAt(y),d=(y-y0)/U
     const f=sign*(x/U-slope*d)-penalty*(d-p)**2
     if(f>best){winner=[x,y];best=f}
   }
   return winner
 }
 const [nx,ny]=select(tipY,-.036,0,.04,-1,6)
 const airway=select(ny,.025,.051,.070,1,22)
 const root=select(ny,-.211,-.149,-.104,1,18)
 const upper=select(ny,.077,.098,.124,-1,16)
 const lower=select(ny,.128,.149,.182,-1,18)
 const chin=select(ny,.208,.271,.32,-1,6.2)
 const endX=chin[0]+.082*U
 let bottomY=min(bottom,ny+.365*U)
 for(let yy=chin[1]+1;yy<end;yy++){
   if(xAt(yy)>endX){bottomY=yy;break}
 }
 const low=[min(endX,xAt(bottomY)),bottomY]
 function darkness(a,b,dx,dy,size){
  const x0=nx+a*U,y0=ny+b*U
  let best=0,p=[x0,y0]
  for(let y=y0-dy*U;y<=y0+dy*U;y+=step)for(let x=x0-dx*U;x<=x0+dx*U;x+=step){
    const r=size*U
    const score=(lum(x+r,y)+lum(x-r,y)+lum(x,y-r)+lum(x,y+r))/4-lum(x,y)
       -29*((x-x0)**2/(dx*U)**2+(y-y0)**2/(dy*U)**2)
    if(score>best){best=score;p=[x,y]}
  }
  return p
 }
 const eye=darkness(.219,-.149,.052,.036,.025)
 const canal=darkness(.542,-.059,.062,.052,.035)
 const ear=[canal[0]-.021*U,canal[1]+.013*U]
 const jaw=[ear[0]-.079*U,ny+.214*U]
 if(root[0]-nx>.154*U||abs(chin[0]-nx)>.15*U||lower[0]-nx>.138*U||root[0]-nx<.024*U)return
 const points=[root,[nx,ny],airway,upper,lower,chin,low,eye,ear,jaw].map(a=>line(...a))
 if(points.flat().some(x=>!Number.isFinite(x))||nx<4||bottomY>=h-3||low[1]-ny<.24*U)return
 return {points,dir,merit,span:U*sy}
}
export function suggestProfile(photo){
 const m=photo.parts
 if(!m?.classes||!photo.rgba)return
 const p=largest(m.classes,m.w,m.h)
 if(!p)return
 const entries=[1,-1].map(d=>locate(p,d,m,photo)).filter(Boolean).sort((a,b)=>b.merit-a.merit)
 const r=entries[0]
 if(!r||r.merit<.105)return
 r.ambiguous=entries.length>1&&r.merit<entries[1].merit+.012
 return r
}
