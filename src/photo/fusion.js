// Reproject photographs only at bake time. Surface visibility uses a separate
// depth test in each physical camera. No camera-facing image in the renderer.
import {clamp,smooth}from '../rig.js'
import {safeShape}from '../limits.js'
import {Motion}from '../motion.js'
import {fit,solveSPD}from './solver.js'
import {lens}from './head-surface.js'
import {traces}from './model.js'
import {at}from './head-scan.js'
import {segment}from './detect.js'
const {floor,ceil,round,min,max,hypot,abs}=Math
const aperture=[...new Set([...traces.slice(1).flat(),1,2,4,168,468,473,152,199,175,205,425])]
const luma=(c,i=0)=>c[i]*.28+c[i+1]*.56+c[i+2]*.16
const median=a=>a.length?a.sort((x,y)=>x-y)[a.length>>1]:null

function shadowBuffer(P,F,w,h,f){
 const width=ceil(w*f),height=ceil(h*f),depth=new Float32Array(width*height).fill(-1e5)
 for(let j=0;j<F.length;j+=3){
  const a=3*F[j],b=3*F[j+1],c=3*F[j+2]
  const x=P[a]*f,y=P[a+1]*f,bx=P[b]*f-x,by=P[b+1]*f-y,cx=P[c]*f-x,cy=P[c+1]*f-y
  const det=bx*cy-by*cx
  if(abs(det)<1e-7)continue
  const x0=max(0,ceil(x+min(0,bx,cx))),x1=min(width-1,floor(x+max(0,bx,cx)))
  const y0=max(0,ceil(y+min(0,by,cy))),y1=min(height-1,floor(y+max(0,by,cy)))
  for(let t=y0;t<=y1;t++)for(let s=x0;s<=x1;s++){
   const u=((s-x)*cy-(t-y)*cx)/det,v=((t-y)*bx-(s-x)*by)/det
   if(min(1-u-v,u,v)<-.0001)continue
   const i=t*width+s
   depth[i]=max(depth[i],(1-u-v)*P[a+2]+u*P[b+2]+v*P[c+2])
  }
 }
 return (x,y)=>depth[round(y*f)*width+round(x*f)]??1e5
}
// Residual offsets are interpolated on a small camera-space grid. They
// correct the texture chart only. Geometry scores have no access to them.
function textureCoordinates(model,L,im,P){
 if(im.profile)return null
 const anchors=[]
 for(const id of aperture){
  const p=im.points[id]
  if(!p||[1,4,5,6].includes(at(im,...p)))continue
  let x=0,y=0
  for(let j=0;j<3;j++){
   const k=model.idx[id][j]*3,r=model.weights[id][j]
   x+=r*P[k];y+=r*P[k+1]
  }
  const dx=(p[0]-x)/L.mag,dy=(p[1]-y)/L.mag
  if(hypot(dx,dy)>(abs(L.yaw)>23?13:9))continue
  anchors.push([(x-L.cx)/L.mag,(y-L.cy)/L.mag,dx,dy])
 }
 if(anchors.length<12)return null
 const grid=new Float32Array(54*66*2)
 for(let i=0;i<54;i++)for(let j=0;j<66;j++){
  const x=(i-27)*3,y=(j-24)*3
  let sx=0,sy=0,m=.000005
  for(const [xx,yy,u,v]of anchors){
   const d=19+(xx-x)**2+(yy-y)**2,w=1/(d*d)
   sx+=u*w;sy+=v*w;m+=w
  }
  grid[2*(j*54+i)]=L.mag*sx/m
  grid[2*(j*54+i)+1]=L.mag*sy/m
 }
 return (x,y,out)=>{
  const u=clamp((x-L.cx)/L.mag/3+27,0,52.99),v=clamp((y-L.cy)/L.mag/3+24,0,64.99)
  const i=floor(u),j=floor(v),a=u-i,b=v-j
  for(let k=0;k<2;k++){
   const l=2*(i+54*j)+k
   out[k]=((1-a)*grid[l]+a*grid[l+2])*(1-b)+((1-a)*grid[l+108]+a*grid[l+110])*b
  }
 }
}
// Ears occupy a small area in the source and move independently from the
// cheek. Remove their projection from the temporal scalp in every camera.
// Sample the near pinna from the profile, anchored to its own tragus.
function earChart(im,R,x,y,z,dir){
 const a=im.points[8],b=im.points[1],c=im.points[6]
 const s=clamp(hypot(a[0]-b[0],a[1]-b[1])/102,.6,15)
 const h=clamp(abs(c[1]-b[1])/64,s*.86,s*1.17)
 const anchor=im.suggested?.37*a[1]+.63*(b[1]-h*10.):a[1]
 const u=a[0]+dir*(11.8+clamp(-z-72,-13.5,13.5)*.89+.135*(y+11)+.14*(abs(x)-77))*s
 const v=anchor-clamp(y+16.7,-23.,26.)*h-.06*(-z-70)*h
 return [u,v]
}
function project(model,view,cam,skin,main,assisted){
 const im=view.image,L=lens(view,cam)
 const P=skin.pos,N=skin.norm,R=skin.rest,Q=new Float32Array(P.length)
 const {w,h}=im,r=L.r
 const scale=min(1.6,1024/max(w,h))
 for(let j=0;j<P.length;j+=3){
   const x=P[j],y=P[j+1]+12,z=P[j+2]+48
   const d=r[6]*x+r[7]*y+r[8]*z
   const s=L.focal/max(64,L.D-d)
   Q[j]=L.cx+s*(r[0]*x+r[1]*y+r[2]*z)
   Q[j+1]=L.cy+s*(r[3]*x+r[4]*y+r[5]*z)
   Q[j+2]=d
 }
 const depth=shadowBuffer(Q,skin.conn,w,h,scale)
 const delta=textureCoordinates(model,L,im,Q)
 const pixels=im.plane?.rgb||im.rgba
 const spec=main.appearance?.hasSpecs&&!(im.synthetic&&assisted&&!im.appearance?.hasSpecs)
 const plain=main===im
 const palette=[[],[],[]],tmp=[0,0]
 const q0=clamp((L.mag-.5)/2,.12,1)
 const source=plain?.47+.76*q0:im.synthetic?(assisted?.86:.68):.94
 for(let i=0;i<R.length;i+=3){
   let x=R[i],y=R[i+1],z=R[i+2],a=abs(x)
   let u=Q[i],v=Q[i+1],depth0=Q[i+2]
   Q[i+2]=0
   if(y< -126||z< -138||u<2||v<2||u>w-3||v>h-3)continue
   const facing=N[i]*r[6]+N[i+1]*r[7]+N[i+2]*r[8]
   if(facing<=.10)continue
   const visible=smooth(2.1,.22,(depth(u,v)-depth0)*max(.2,facing))
   if(visible<=0)continue
   const around=smooth(51,69,a)*smooth(-21,-57,z)*smooth(-136,-100,z)*smooth(47,14,y)*smooth(-77,-53,y)
   const pin=smooth(70,80,a)*smooth(-44,-63,z)*smooth(-97,-84,z)*smooth(16,1,y)*smooth(-57,-38,y)
   const sampleEar=pin>.035&&im.profile
   const core=smooth(-25,5,z)*smooth(70,44,a)*smooth(-119,-94,y)*smooth(67,27,y)
   if(delta&&core>0){delta(u,v,tmp);u+=tmp[0]*core;v+=tmp[1]*core}
   if(sampleEar){
    const p=earChart(im,R,x,y,z,im.points[8][0]>im.points[1][0]?1:-1)
    u=p[0];v=p[1]
   }
   if(u<2||v<2||u>w-3||v>h-3)continue
   const kind=at(im,u,v)
   if(kind!==3&&!(kind===2&&z< -30&&y> -65))continue
   const margin=min(11,max(1.,L.mag*1.56))
   let clear=0
   for(let s of [-1,1]){
    if(at(im,u+margin*s,v)===kind)clear++
    if(at(im,u,v+margin*s)===kind)clear++
   }
   if(clear<2)continue
   const ear=smooth(65,78,a)*smooth(-47,-69,z)*smooth(-111,-85,z)*smooth(20,7,y)*smooth(-56,-44,y)
   const eye=smooth(8,20,a)*smooth(59,45,a)*smooth(-14,-4,y)*smooth(13,5,y)
   const lips=smooth(33,25,a)*smooth(-87,-79,y)*smooth(-52,-66,y)
   const inMouth=smooth(35,22,a)*smooth(-90,-78,y)*smooth(-50,-60,y)*smooth(23,14,z)
   let weight=source*visible*facing**2.25*(clear*.25)**2
   weight*=smooth(-124,-96,y)*smooth(-117,-82,z)
   const under=smooth(-5,-32,z)*smooth(-51,-83,y)
   const neck=smooth(-83,-111,y)*smooth(19,-3,z)
   weight*=1.-max(under,neck)
   const scalp=main.appearance.scalp?.state
   if(scalp==='sparse')weight*=smooth(93,45,y)
   if(scalp==='covered'||scalp==='unknown')weight*=smooth(79,43,y)
   weight*=sampleEar?.32*pin:(1.-around)**2
   if(z< -39&&y< -32)weight*=smooth(-59,-41,y)
   weight*=1.-.985*eye
   weight*=1.-.46*lips
   weight*=1.-.99*inMouth
   if(im.profile)weight*=(1.-.96*core)*(.89+.19*ear)
   if(!im.profile&&!plain&&!assisted)weight*=1.-.57*core
   if(main.appearance?.hasSpecs&&!im.synthetic&&spec){
    const f=hypot((a-34)/27,(y+6)/23)
    weight*=.06+.94*smooth(.19,.42,abs(f-1))*smooth(0,10,abs(y))
    if(y>-24&&y<13&&a<17)weight*=.09
   }
   if(main.appearance?.hasSpecs&&im.synthetic&&!assisted){
     const f=hypot((a-34)/26,(y+6)/23)
     weight*=.19+.81*smooth(.12,.38,abs(f-1))
   }
   if(sampleEar)weight=.157*pin*visible*min(1,facing*1.65)
   if(main.appearance?.hasSpecs){
     const aroundGlasses=smooth(-30,-16,y)*smooth(26,11,y)*smooth(-38,0,z)
     weight*=1.-.87*aroundGlasses
   }
   if(weight<.001)continue
   Q[i]=u;Q[i+1]=v;Q[i+2]=weight
   if(i%21===0&&a<57&&y>-53&&y<39&&abs(y)>16&&facing>.55){
    const t=(floor(v)*w+floor(u))*4
    for(let k=0;k<3;k++)palette[k].push(pixels[t+k])
   }
 }
 // Fit per-view 4-band normal shading ratio invShade[v] so side-lit shadows don't create UV seams across views
 const shSamples=[]
 for(let i=0;i<R.length;i+=15){
   if(Q[i+2]<.08||abs(R[i])>56||R[i+1]<-95||R[i+1]>55)continue
   const nx=N[i]*r[0]+N[i+1]*r[1]+N[i+2]*r[2]
   const ny=-(N[i]*r[3]+N[i+1]*r[4]+N[i+2]*r[5])
   const nz=N[i]*r[6]+N[i+1]*r[7]+N[i+2]*r[8]
   if(nz<.32)continue
   const idx=4*(floor(Q[i+1])*w+floor(Q[i]))
   const lum=luma(pixels,idx)
   if(lum>26&&lum<242)shSamples.push([nx,ny,nz-.82,lum])
 }
 const invShade=new Float32Array(R.length/3).fill(1)
 if(shSamples.length>=36){
   const A=new Float64Array(16),rhs=new Float64Array(4)
   const medL=median(shSamples.map(s=>s[3]))||150
   for(const [nx,ny,dz,lum]of shSamples){
     const b=[1,nx,ny,dz]
     for(let a=0;a<4;a++){rhs[a]+=b[a]*lum;for(let c=0;c<=a;c++)A[4*a+c]+=b[a]*b[c]}
   }
   const reg=[1e-3,18,18,24]
   for(let a=0;a<4;a++){A[4*a+a]+=shSamples.length*reg[a];if(a===0)rhs[0]+=shSamples.length*reg[0]*medL;for(let c=0;c<a;c++)A[4*c+a]=A[4*a+c]}
   const h=solveSPD(A,rhs,4)
   const refL=max(35,h[0]+.14*h[2]+.17*h[3])
   for(let v=0,i=0;i<R.length;i+=3,v++){
     if(Q[i+2]<.002)continue
     const nx=N[i]*r[0]+N[i+1]*r[1]+N[i+2]*r[2]
     const ny=-(N[i]*r[3]+N[i+1]*r[4]+N[i+2]*r[5])
     const nz=N[i]*r[6]+N[i+1]*r[7]+N[i+2]*r[8]
     const pred=clamp((h[0]+h[1]*nx+h[2]*ny+h[3]*(max(.2,nz)-.82))/refL,.62,1.38)
     invShade[v]=1/(.35+.65*pred)
   }
 }
 const target=main.look?.intrinsicSkin||main.appearance.skin,neutral=palette.map((a,i)=>median(a)??target[i])
 const colour=target.map((x,i)=>clamp((min(x,226-24*i)+22)/(neutral[i]+22),.68,1.25))
 return {Q,w,h,pixels,colour,invShade,plain,im,source}
}
// Rasterise each physical sheet in material coordinates, not screen space.
// A texel keeps the most reliable views, attenuating exposure differences.
// Areas with no observations retain the existing procedural material.
function accumulate(pixels,skin,image,n){
 const {UV,V}=skin.data,F=skin.tris
 const {Q,w,h,pixels:rgb,colour,invShade,im}=image
 const unit=n/65535,d=w*4,mask=im.parts
 for(let j=0;j<F.length;j+=3){
  const a=F[j],b=F[j+1],c=F[j+2]
  const i=V[a]*3,u=V[b]*3,v=V[c]*3
  const qa=Q[i+2],qb=Q[u+2],qc=Q[v+2]
  if(max(qa,qb,qc)<.004)continue
  const x=UV[2*a]*unit-.5,y=UV[2*a+1]*unit-.5
  const bx=UV[2*b]*unit-.5-x,by=UV[2*b+1]*unit-.5-y,cx=UV[2*c]*unit-.5-x,cy=UV[2*c+1]*unit-.5-y
  const det=bx*cy-by*cx
  if(abs(det)<1.e-8)continue
  const x0=max(0,ceil(x+min(0,bx,cx))),x1=min(n-1,floor(x+max(0,bx,cx)))
  const y0=max(0,ceil(y+min(0,by,cy))),y1=min(n-1,floor(y+max(0,by,cy)))
  for(let t=y0;t<=y1;t++)for(let s=x0;s<=x1;s++){
    const J=((s-x)*cy-(t-y)*cx)/det,K=((t-y)*bx-(s-x)*by)/det,I=1-J-K
    if(min(I,J,K)<-1.e-6)continue
    const X=qa*I,Y=qb*J,Z=qc*K,q=X+Y+Z
    if(q<.004)continue
    const ax=(Q[i]*X+Q[u]*Y+Q[v]*Z)/q,ay=(Q[i+1]*X+Q[u+1]*Y+Q[v+1]*Z)/q
    const l=floor(ax*mask.w/w)+floor(ay*mask.h/h)*mask.w
    if(im.excluded?.pixels[l]||!(mask.classes[l]===3||mask.classes[l]===2))continue
    const out=4*(t*n+s),r=floor(ax),m=floor(ay),f=ax-r,g=ay-m
    const index=4*(m*w+r)
    const gain=q*smooth(7,29,luma(rgb,index))
    if(!gain)continue
    for(let e=0;e<3;e++){
       const i0=index+e
       const a0=(rgb[i0]*(1-f)+rgb[i0+4]*f)*(1-g)+(rgb[i0+d]*(1-f)+rgb[i0+d+4]*f)*g
       const sh=invShade?(invShade[i/3]*I+invShade[u/3]*J+invShade[v/3]*K):1
       pixels[out+e]+=gain*clamp((a0*sh+22)*colour[e]-22,2,252)
    }
    pixels[out+3]+=gain
  }
 }
}
function makeCanvas(n){const c=document.createElement('canvas');c.width=c.height=n;return c}
function encode(total,n,front){
 const c=makeCanvas(n),ctx=c.getContext('2d',{willReadFrequently:true})
 const img=ctx.createImageData(n,n),px=img.data
 const skin=front.appearance.skin
 let covered=0
 for(let i=0;i<total.length;i+=4){
   const w=total[i+3]
   if(w<.003)continue
   if(w>.28)covered++
   for(let d=0;d<3;d++)px[i+d]=total[i+d]/w
   px[i+3]=255
 }
 if(covered<.016*n*n)throw Error('清楚可见的皮肤不足，保留单图肤纹。')
 // Soften lighting embedded in a photograph while retaining the higher
 // spatial frequencies. Blur colour and opacity together across UV margins.
 ctx.putImageData(img,0,0)
 const reduced=makeCanvas(n>>2),low=reduced.getContext('2d',{willReadFrequently:true})
 low.filter='blur('+Math.round(n/540)+'px)';low.drawImage(c,0,0,n>>2,n>>2)
 const soft=low.getImageData(0,0,n>>2,n>>2).data
 const mono=front.appearance.monochrome
 for(let i=0;i<total.length;i+=4){
   const w=total[i+3]
   if(w<.003)continue
   const u=i>>2,j=4*((floor(u/n)>>2)*(n>>2)+((u%n)>>2))
   const strength=smooth(.045,.57,w)
   const y0=luma(px,i),y1=soft[j+3]>45?luma(soft,j):y0
   const hi=clamp((y0-y1)*.21,-10,10),lift=clamp((min(181,luma(skin))-y1)*.31,-29,24)
   for(let d=0;d<3;d++){
     const value=mono?y0:px[i+d]
     px[i+d]=clamp(value+lift+hi,6,252)
   }
   px[i+3]=255*(.855*strength+.074*smooth(.12,1,w))
 }
 ctx.putImageData(img,0,0)
 return {canvas:c,coverage:covered/(n*n)}
}
export async function fuseViews(model,solution,stage,setting,extra,progress,cancelled){
 const skin=stage.meshes.skin.userData.rig
 const opts={...setting.values,character:setting.character},t=safeShape(opts)
 stage.field.solve(t);skin.bind(stage.field,t,stage.brushes)
 const m=new Motion()
 skin.pose(m.evaluate(0,{...opts,nod:0,roll:0,yaw:0,gazeX:0,gazeY:0},null,0,false))
 const frames=solution.views.map((view,i)=>({view,cam:solution.post[i],assisted:false}))
 const front=frames[0].view.image
 if(!front.appearance?.confidence||!front.parts)throw Error('请先选一张五官清楚的正面照。')
 let n=matchMedia('(max-width:760px)').matches?1280:1792
 if(extra){
  const basis=fit(model,[extra],setting.values,{start:'current',regions:Array(5).fill(false)})
  frames.push({view:basis.views[0],cam:basis.post[0],assisted:true})
 }
 const table=new Float32Array(n*n*4)
 let count=0,inferred=0
 for(let {view,cam,assisted}of frames){
  if(cancelled())return
  await progress(count+1,frames.length)
  if(cancelled())return
  const im=view.image
  if(im.parts===undefined)im.parts=await segment(im.image)
  if(!im.parts)continue
  if(!im.plane&&!im.rgba)im.rgba=im.image.getContext('2d',{willReadFrequently:true}).getImageData(0,0,im.w,im.h).data
  const source=project(model,view,cam,skin,front,assisted)
  accumulate(table,skin,source,n)
  count++;if(im.synthetic)inferred++
 }
 if(cancelled())return
 if(count<2)throw Error('需要两个以上可用角度，保留单图肤纹。')
 return {...encode(table,n,front),count,inferred}
}
