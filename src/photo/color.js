// Transfer a low-frequency colour and a bounded detail residual onto welded
// skin vertices. The source photo is neither stored nor projected at draw time.
import {registerAtlas,atlasFor,retainAtlas,releaseAtlas,faceAtlas}from './atlas.js'
import {smooth,clamp}from '../rig.js'
import {at}from './head-scan.js'
import {traces,primary}from './model.js'
import {estimatePhotoLighting}from './lighting.js'
const {abs,exp,hypot,min,max,round,sqrt}=Math
const bell=x=>exp(-.5*x*x)
const fields=new Map()
let serial=0
const key=()=>String(++serial)
export const retainLooks=states=>{
 const used=new Set(states.map(s=>s?.look?.id))
 retainAtlas(used)
 for(let k of fields.keys())if(!used.has(k))fields.delete(k)
}
export function adoptTexture(previous,canvas){
 const id=key()
 registerAtlas(id,canvas)
 const values=fields.get(previous.id)
 if(values)fields.set(id,values)
 return {id,tint:previous.tint.slice(),studio:previous.studio,intrinsicSkin:previous.intrinsicSkin}
}
export function dropLook(look){if(look?.id){releaseAtlas(look.id);fields.delete(look.id)}}
// A local weighted affine inverse map. The chart is positioned on the original
// mesh and remains attached after editing the shape, smiling and turning.
function chart(model,im){
 const nodes=[],P=model.P
 const major=new Set([...primary,...traces.flat(),10,151,9,8,197,175,199])
 for(let i=0;i<478;i++){
   const x=P[i*3],y=P[i*3+1],z=P[i*3+2]
   if(!Number.isFinite(x+y+z)||z< -31||abs(x)>72||y< -121||y>81)continue
   if([1,4,6].includes(at(im,...im.points[i])))continue
   nodes.push([x,y,im.points[i][0],im.points[i][1],major.has(i)?1:.4])
 }
 const W=81,H=107,grid=new Float32Array(W*H*2)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const ix=2*(i+j*W),x=i*2-80,y=j*2-126
   let M=0,U=0,V=0,xx=0,yy=0,xy=0,X=0,Y=0,xu=0,yu=0,xv=0,yv=0
   for(let p of nodes){
    const dx=p[0]-x,dy=p[1]-y,q=dx*dx+dy*dy+21.
    const weight=p[4]/(q*q)
    M+=weight;X+=weight*dx;Y+=weight*dy;U+=weight*p[2];V+=weight*p[3]
    xx+=weight*dx*dx;yy+=weight*dy*dy;xy+=weight*dx*dy
    xu+=weight*dx*p[2];xv+=weight*dx*p[3];yu+=weight*dy*p[2];yv+=weight*dy*p[3]
   }
   X/=M;Y/=M;U/=M;V/=M
   xx+=M*(.075-X*X);yy+=M*(.075-Y*Y);xy-=M*X*Y
   const det=max(1e-14,xx*yy-xy*xy),cx=(X*yy-Y*xy)/det,cy=(Y*xx-X*xy)/det
   grid[ix]=U-cx*(xu-U*X*M)-cy*(yu-U*Y*M)
   grid[ix+1]=V-cx*(xv-V*X*M)-cy*(yv-V*Y*M)
 }
 return (x,y,o)=>{
  x=clamp((x+80)*.5,0,W-1.01);y=clamp((y+126)*.5,0,H-1.01)
  const i=x|0,j=y|0,k=2*(i+j*W)
  x-=i;y-=j
  for(let d=0;d<2;d++){
    const p=k+d,q=k+d+2*W
    o[d]=(grid[p]*(1-x)+grid[p+2]*x)*(1-y)+(grid[q]*(1-x)+grid[q+2]*x)*y
  }
 }
}
// A blurred or antialiased bang can be visible in RGB several pixels
// outside the categorical mask. Erode the sampling region in material
// units, with a smooth ramp to avoid a hard colour seam at the hairline.
function skinMargin(im){
 const m=im.parts
 if(!m)return ()=>1
 const {w,h}=m,n=w*h,d=new Float32Array(n)
 const exclude=im.excluded?.pixels
 for(let i=0;i<n;i++){
   const v=m.classes[i]
   d[i]=v===1||v===4||v===5||exclude?.[i]?0:1e4
 }
 for(let k=0;k<2;k++){
   const a=k?-1:1
   for(let i=k?n-1:0;i>=0&&i<n;i+=a){
     if(!d[i])continue
     const x=i%w,b=i-a*w
     if(x>0&&x<w-1)d[i]=min(d[i],1+d[i-a])
     if(b<0||b>=n)continue
     d[i]=min(d[i],d[b]+1)
     if(x>0&&x<w-1)d[i]=min(d[i],1.414+min(d[b-1],d[b+1]))
   }
 }
 const scale=im.w/(w*im.plane.s)
 return (u,v)=>smooth(2.15,9.7,d[Math.floor(u*w/im.w)+Math.floor(v*h/im.h)*w]*scale)
}
export function photoLook(model,im,skin,feminine,cam=null){
 const {appearance:q,plane:v}=im
 if(!q?.confidence||!v||v.s<.59)return null
 const sample=chart(model,im),S=skin.rest,clear=skinMargin(im)
 const lighting=estimatePhotoLighting(im,skin,sample,clear,cam,feminine)
 const estimate=lighting?.intrinsicSkin||q.skin
 const base=[226.-8.*feminine,181.-9.*feminine,163.-9.*feminine]
 const bright=estimate[0]*.28+estimate[1]*.55+estimate[2]*.17
 const tint=estimate.map((n,k)=>+clamp((n/(base[k]+.001))**.88,.235,1.22).toFixed(4))
 const pts=im.points
 const mouthGap=pts?.length>=468?hypot(pts[13][0]-pts[14][0],pts[13][1]-pts[14][1])/max(12,hypot(pts[33][0]-pts[263][0],pts[33][1]-pts[263][1])):1
 const lipRgb=(mouthGap<.095&&lighting?.lip?.count>=18)?lighting.lip.rgb:null
 const uv=[0,0],A=new Int8Array(S.length)
 const spec=q.hasSpecs
 const pixels=v.rgb,w=v.w,h=v.h
 const read=(x,y)=>4*(clamp(x|0,0,w-1)+w*clamp(y|0,0,h-1))
 const light=(i)=>pixels[i]*.28+pixels[i+1]*.55+pixels[i+2]*.17
 const observations=[]
 for(let k=0;k<29;k++){
  const r=Math.sqrt((k+.5)/29)*v.s*8.,f=k*2.399963
  observations.push([r*Math.cos(f),r*Math.sin(f)])
 }
 const confidence=smooth(.61,1.7,v.s)*smooth(20,6,abs(im.pose.yaw))
 for(let j=0;j<S.length;j+=3){
   const x=S[j],y=S[j+1],z=S[j+2],a=abs(x)
   if(y< -118||y>70||z< -17||a>68)continue
   sample(x,y,uv)
   const u=uv[0],t=uv[1]
   if(u<1||t<1||u>=w-1||t>=h-1||v.region(u,t)!==3)continue
   const index=read(u+.5,t+.5)
   let m=confidence*smooth(-17.,13.,z)*smooth(68.,43.,a)*smooth(-118.,-95.,y)*smooth(70.,44.,y)
   // Preserve the true lid opening, brow hairs, teeth, glass rims and nostril edges.
   const orbit=smooth(4.,16.,a)*smooth(65.,51.,a)*smooth(-19.,-8.,y)*smooth(39.,26.,y)
   const nostril=smooth(25.,13.,a)*smooth(10.,-32.,y)*smooth(-59.,-48.,y)
   const lip=smooth(36.,21.,a)*smooth(-88.,-78.,y)*smooth(-49.,-62.,y)
   m*=(1.-orbit)*(1.-.95*nostril)*(1.-.92*lip)
   if(spec){
     const d=hypot((a-35.)/26.,(y+5.)/23.)
     m*=smooth(.13,.32,abs(d-1.))*smooth(0.,1.,1.-bell(y/9.))
     if(y> -24&&y<16&&a<19)m*=.04
   }
   m*=clear(u,t)
   const L=light(index)
   m*=smooth(.34,.69,L/max(30.,bright))*smooth(256.,227.,L)
   if(m<.015)continue
   const shMult=lighting?lighting.vertexMultiplier(j):[1,1,1]
   const shLum=.28*shMult[0]+.55*shMult[1]+.17*shMult[2]
   let r=0,g=0,b=0,total=0
   for(let i=0;i<observations.length;i++){
    const p=observations[i],xx=u+p[0],yy=t+p[1],l=read(xx,yy),q=light(l)/max(.5,shLum)
    if(q<.48*bright||q>1.34*bright||v.region(xx,yy)!==3)continue
    const wt=1.-i*.023
    total+=wt;r+=(pixels[l]/shMult[0])*wt;g+=(pixels[l+1]/shMult[1])*wt;b+=(pixels[l+2]/shMult[2])*wt
   }
   if(total<5)continue
   r/=total;g/=total;b/=total
   const scene=.28*r+.55*g+.17*b
   // Suppress directional illumination via Order-1 SH normal de-lighting while preserving true pigmentation.
   for(let k=0;k<3;k++){
    const avg=k===0?r:k===1?g:b,pxDelit=pixels[index+k]/shMult[k],hf=pxDelit-avg
    const chroma=avg-estimate[k]-(scene-bright)
    const dz=.76*clamp(hf,-38,27)+.48*clamp(chroma,-30,24)+.08*clamp(scene-bright,-45,35)
    A[j+k]=round(clamp(dz*m,-42,35))
   }
   // Transfer de-lit lip vermilion pigmentation onto anatomical lip cushion when lips are closed/relaxed
   if(lipRgb&&lip>.18&&a<25&&y>-82&&y<-53&&z>9){
    const wLip=confidence*lip*smooth(25,14,a)*smooth(-82,-75,y)*smooth(-53,-60,y)*.56
    for(let k=0;k<3;k++){
     const targetLip=lipRgb[k]-estimate[k]
     A[j+k]=round(clamp(A[j+k]+wLip*clamp(targetLip,-44,38),-46,40))
    }
   }
 }
 const id=key()
 fields.set(id,A)
 faceAtlas(id,im,skin,sample,clear)
 return {id,tint,studio:lighting?.studio||null,intrinsicSkin:estimate,r2:lighting?.r2??0}
}
export function mountLook(s,look,amount=1){
 const attr=s.meshes.skin.geometry.attributes
 const a=fields.get(look?.id),mix=look?clamp(amount):0
 const atlas=atlasFor(look?.id)
 const signature=[!!atlas,look?.id||'-',look?.tint?.join(','),mix,!!a].join('|')
 if(s.lookTag===signature)return
 const tone=(look?.tint||[1,1,1]).map(q=>1+(q-1)*mix)
 s.u.photoTint.value.set(...tone)
 s.u.photoSurface.value=atlas||null;s.u.photoAmount.value=atlas?mix:0
 const f=attr.fiber.array,m=attr.attribs.array,I=s.meshes.skin.userData.rig.scatter
 for(let i=0;i<I.length;i++){
   const j=I[i]*3
   m[i*4+2]=a?a[j]*mix/255:0;m[i*4+3]=a?a[j+1]*mix/255:0
   f[2*i]=a?a[j+2]*mix/255:0
 }
 attr.fiber.needsUpdate=attr.attribs.needsUpdate=true
 s.lookTag=signature;s.appearance={look,amount:mix}
}
export function stripPrivate(s){
 if(!s.look)return s
 return {...s,look:{tint:s.look.tint,studio:s.look.studio}}
}
export function packLook(look){
 const data=fields.get(look?.id)
 if(!data)return
 const arr=new Uint8Array(data.buffer)
 let s=''
 for(let i=0;i<arr.length;i+=12288)s+=String.fromCharCode(...arr.subarray(i,i+12288))
 return btoa(s)
}
export function loadLook(tint,extra,n,atlas=false){
 if(!Array.isArray(tint)||tint.length!==3||!tint.every(Number.isFinite))return
 const result={tint:tint.map(v=>clamp(v,.22,1.28))}
 if(extra&&typeof extra==='string'&&extra.length===4*Math.ceil(n/3)){
  const data=atob(extra)
  if(data.length!==n)throw Error('肤色采样与网格不匹配')
  const a=Int8Array.from(data,c=>c.charCodeAt(0))
  if(!a.every(v=>v>=-60&&v<=60))throw Error('肤色采样超出范围')
  fields.set(result.id=key(),a)
 }
 if(atlas&&!result.id)result.id=key()
 return result
}
// Bake exactly the same correction into the UV atlas of a static GLB. The
// default mesh has its own UV seams; interpolate each triangle independently.
export function bakeLook(ctx,s){
 const amount=s.appearance?.amount
 if(!amount)return
 const data=fields.get(s.appearance.look?.id)
 const {width:w,height:h}=ctx.canvas,pixels=ctx.getImageData(0,0,w,h),p=pixels.data
 const multiplier=s.u.photoTint.value
 const r=multiplier.x,g=multiplier.y,b=multiplier.z
 for(let i=0;i<p.length;i+=4){p[i]*=r;p[i+1]*=g;p[i+2]*=b}
 if(data){
  const rig=s.meshes.skin.userData.rig,{UV,V}=rig.data,I=rig.tris
  for(let j=0;j<I.length;j+=3){
   const a=I[j],b=I[j+1],c=I[j+2],v=V[a]*3,q=V[b]*3,t=V[c]*3
   if(!(data[v]||data[v+1]||data[v+2]||data[q]||data[q+1]||data[q+2]||data[t]||data[t+1]||data[t+2]))continue
   const x=UV[a*2]*w/65535-.5,y=UV[a*2+1]*h/65535-.5
   const dx=UV[b*2]*w/65535-.5-x,dy=UV[b*2+1]*h/65535-.5-y
   const ex=UV[c*2]*w/65535-.5-x,ey=UV[c*2+1]*h/65535-.5-y
   const det=dx*ey-dy*ex
   if(abs(det)<1e-8)continue
   const x0=max(0,Math.ceil(x+min(0,dx,ex))),x1=min(w-1,Math.floor(x+max(0,dx,ex)))
   const y0=max(0,Math.ceil(y+min(0,dy,ey))),y1=min(h-1,Math.floor(y+max(0,dy,ey)))
   for(let iy=y0;iy<=y1;iy++)for(let ix=x0;ix<=x1;ix++){
    const u=((ix-x)*ey-(iy-y)*ex)/det,l=((iy-y)*dx-(ix-x)*dy)/det
    if(u<0||l<0||u+l>1)continue
    const o=(iy*w+ix)*4
    for(let d=0;d<3;d++)p[o+d]+=amount*((1-u-l)*data[v+d]+u*data[q+d]+l*data[t+d])
   }
  }
 }
 ctx.putImageData(pixels,0,0)
 const map=atlasFor(s.appearance.look?.id)?.image
 if(map){ctx.save();ctx.globalAlpha=amount;ctx.drawImage(map,0,0,w,h);ctx.restore()}
}
