// CPU UV bake. Only pixels that pass visibility, aperture and silhouette
// checks enter the texture. Uploaded frames are discarded by the workbench.
import * as T from 'three'
import {smooth,clamp}from '../rig.js'
const atlasTable=new Map()
// Keep validated project textures lossless over repeated saves. Each entry
// belongs to one immutable, decoded bitmap. Rebaking registers a new image.
const originals=new WeakMap()
const {abs,min,max,sqrt,hypot,exp,ceil,floor,round}=Math
export function releaseAtlas(id){
 const q=atlasTable.get(id)
 q?.dispose()
 if(q?.image?.close)q.image.close()
 atlasTable.delete(id)
}
export function retainAtlas(ids){
 for(let id of atlasTable.keys())if(!ids.has(id))releaseAtlas(id)
}
export function atlasFor(id){return atlasTable.get(id)}
export function registerAtlas(id,image){
 const tex=new T.Texture(image)
 tex.flipY=false;tex.anisotropy=4;tex.needsUpdate=true
 releaseAtlas(id);atlasTable.set(id,tex)
}
export function packAtlas(id){
 const im=atlasFor(id)?.image
 if(!im)return
 if(originals.has(im))return originals.get(im)
 let g=document.createElement('canvas')
 g.width=im.width;g.height=im.height
 g.getContext('2d').drawImage(im,0,0)
 return g.toDataURL('image/webp',.965)
}
export async function openAtlas(id,value){
 if(!value)return
 if(!id||typeof value!=='string'||value.length>10e6||!/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(value))throw Error('头像肤纹格式无效')
 const data=Uint8Array.from(atob(value.slice(value.indexOf(',')+1)),s=>s.charCodeAt(0))
 const im=await createImageBitmap(new Blob([data]),{colorSpaceConversion:'none',imageOrientation:'none',premultiplyAlpha:'none'})
 if(im.width!==im.height||im.width>4096||im.width<128){im.close();throw Error('肤纹图尺寸无效')}
 originals.set(im,value)
 registerAtlas(id,im)
}
export function faceAtlas(id,im,skin,chart,margin){
 const {appearance:info,plane:v}=im
 if(!v||!im.parts||!info?.confidence||v.s<.50)return
 const mono=max(...info.skin)-min(...info.skin)<13
 const {w,h,rgb}=v,spec=info.hasSpecs
 const {UV,V}=skin.data,F=skin.tris,R=skin.rest
 const n=v.s>2.4?1792:v.s>1.2?1280:896
 const data=document.createElement('canvas');data.width=data.height=n
 const ctx=data.getContext('2d'),pix=ctx.createImageData(n,n),rgba=pix.data
 const A=new Float32Array(R.length)
 const uv=[0,0]
 const lum=j=>.28*rgb[j]+.56*rgb[j+1]+.16*rgb[j+2]
 const base=max(36,.28*info.skin[0]+.56*info.skin[1]+.16*info.skin[2])
 const yaw=im.pose?.yaw||0
 const factor=.76+.24*smooth(.53,2.,v.s)
 const hand=im.excluded?.pixels
 for(let j=0;j<R.length;j+=3){
   const x=R[j],y=R[j+1],z=R[j+2],a=abs(x)
   if(a>72||z<-35||y<-121||y>88)continue
   chart(x,y,uv)
   const [u,t]=uv
   if(u<1||u>=w-2||t<1||t>=h-2)continue
   if(v.region(u,t)!==3||hand?.[floor(t*im.parts.h/h)*im.parts.w+floor(u*im.parts.w/w)])continue
   // Extend the colour transition across the temple and the jaw. Their
   // last visible sample has much less texture support than a front cheek.
   const chin=smooth(-46,-78,y)*smooth(-126,-95,y)
   let q=smooth(-34,5,z)*smooth(72,44-4*chin,a)*smooth(-122,-94,y)*smooth(88,45,y)
   q*=1.-.86*smooth(8,22,abs(yaw))*smooth(24,61,x*Math.sign(yaw))
   const lid=smooth(8,19,a)*smooth(60,45,a)*smooth(-15,-5,y)*smooth(13,6,y)
   const lips=smooth(34,23,a)*smooth(-81,-75,y)*smooth(-57,-66,y)
   const mucosa=smooth(32,20,a)*smooth(-87,-74,y)*smooth(-48,-61,y)*smooth(23,12,z)
   const air=smooth(20,13,a)*smooth(-54,-49,y)*smooth(-32,-43,y)
   const ix=4*(round(u)+w*round(t)),light=lum(ix)
   q*=1.-lid
   q*=1.-.83*lips
   q*=1.-.98*mucosa
   q*=1.-.75*air
   if(spec){
     const radius=hypot((a-34)/27,(y+5)/23)
     q*=smooth(.13,.49,abs(radius-1))*smooth(0.,9.,abs(y))
     if(y>-20&&y<14&&a<19)q*=.04
   }
   q*=margin(u,t)*smooth(.11,.41,light/base)
   if(q<.007)continue
   // Mute cast shadows from a frontal lens. For very small pictures a larger
   // share of the base material remains visible.
   A[j]=u;A[j+1]=t;A[j+2]=q*factor*(mono?.92:.85)
 }
 // Sample the source at texel centres. Re-rasterise in UV space once instead
 // of projecting each frame, so an animated lip never drags the rest of a photo.
 const norm=n/65535
 for(let j=0;j<F.length;j+=3){
   let a=F[j],b=F[j+1],c=F[j+2]
   const i=3*V[a],l=3*V[b],m=3*V[c]
   const qa=A[i+2],qb=A[l+2],qc=A[m+2]
   if(!(qa||qb||qc))continue
   const x=UV[2*a]*norm-.5,y=UV[2*a+1]*norm-.5
   const bx=UV[2*b]*norm-.5-x,by=UV[2*b+1]*norm-.5-y
   const cx=UV[2*c]*norm-.5-x,cy=UV[2*c+1]*norm-.5-y
   const det=bx*cy-by*cx
   if(abs(det)<1.e-8)continue
   const x0=max(0,ceil(x+min(0,bx,cx))),x1=min(n-1,floor(x+max(0,bx,cx)))
   const y0=max(0,ceil(y+min(0,by,cy))),y1=min(n-1,floor(y+max(0,by,cy)))
   for(let t=y0;t<=y1;t++)for(let s=x0;s<=x1;s++){
     const J=((s-x)*cy-(t-y)*cx)/det,K=((t-y)*bx-(s-x)*by)/det,I=1-J-K
     if(min(I,J,K)<-1.e-6)continue
     const X=qa*I,Y=qb*J,Z=qc*K,q=X+Y+Z
     if(q<.006)continue
     let u=(A[i]*X+A[l]*Y+A[m]*Z)/q,v=(A[i+1]*X+A[l+1]*Y+A[m+1]*Z)/q
     let ix=u|0,iy=v|0,k=4*(ix+w*iy),out=4*(s+n*t)
     u-=ix;v-=iy
     const W=4*w
     for(let t=0;t<3;t++,k++){
       const c0=(rgb[k]*(1-u)+rgb[k+4]*u)*(1-v)+(rgb[k+W]*(1-u)+rgb[k+W+4]*u)*v
       rgba[out+t]=min(250,max(8,.85*c0+.15*info.skin[t]))
     }
     rgba[out+3]=clamp(q)*255
   }
 }
 ctx.putImageData(pix,0,0)
 registerAtlas(id,data)
}
