// Data atlas for a sampled bundle of curved hair filaments.
// Channels store sub-texel coverage, normalized arc length, strand seed and optical depth.
import * as T from 'three'
import {clamp,seeded,smooth,mix} from '../rig.js'
export function strandTexture(){
 const W=128,H=768,N=16,mem=new Uint8Array(W*N*H*4),r=seeded(9651),rand=x=>(r()*2-1)*x
 for(let b=0;b<N;b++){
   const layer=b>>2,n=[136,74,30,8][layer],curl=[.058,.073,.076,.064][layer]
   for(let j=0;j<n;j++){
    let x0=(r()+r()-.99)*.47
    const ext=.69+r()*.31,fade=.125+r()*.208,off=rand(curl),rng=rand(.14),n0=rand(2.1),n1=rand(2)
    let tone=.15+.79*r(),width=[1.32,1.42,1.66,2.21][layer]*(.74+.46*r()),opacity=.68+.29*r()
    if(j<3){x0=rand(.12);tone=.51+.25*r()}
    for(let k=0;k<H;k++){
     let t=k/H
     if(t>ext)break
     let xx=x0*(1.-.38*t*t)+off*t+Math.sin(4.*t+n0)*.062+Math.sin(8.6*t+n1)*.014+rng*smooth(.39,1.,t)
     let a=opacity*smooth(0,.026,t)*(1.-smooth(ext-fade,ext,t))
     let rho=width*(1.-.67*smooth(.24,1.,t))
     let p=(.5+xx)*W
     for(let l=Math.floor(p-rho-1);l<=Math.ceil(p+rho+1);l++){
       if(l<=1||l>=W-2)continue
       let v=(N*W*k+b*W+l)*4,alpha=a*clamp(rho+.44-Math.abs(l-p))*smooth(0,10,l)*smooth(W-1,W-11,l)
       if(alpha<=0)continue
       let prev=mem[v]/255,cur=prev*(1-alpha)+alpha
       mem[v]=Math.min(255,Math.round(cur*255));mem[v+1]=Math.round(255*t)
       mem[v+2]=Math.round(mix(mem[v+2],tone*255,alpha/cur));mem[v+3]=Math.min(255,mem[v+3]+34*alpha)
     }
    }
   }
 }
 const source=new T.DataTexture(mem,W*N,H,T.RGBAFormat,T.UnsignedByteType)
 source.colorSpace=T.NoColorSpace;source.generateMipmaps=true;source.flipY=false;source.minFilter=T.LinearMipmapLinearFilter;source.magFilter=T.LinearFilter;source.anisotropy=4;source.needsUpdate=true
 return source
}

