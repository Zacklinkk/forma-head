// Continuous three-dimensional corrections from a registered multi-view fit.
// A separable table is built once per subject. It translates internal volumes,
// eye centres, and skin samples in the same rest coordinate system.
const X=-124,Y=-180,Z=-216,N=63,M=85,H=74,step=4
function limit(x){return Math.max(0,Math.min(1,x))}
function fade(a,b,x){x=limit((x-a)/(b-a));return x*x*(3-2*x)}
let last,cache
export function validateWarp(p){
 const {nodes,radius,coeff}=p||{}
 const valid=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite)
 if(!Array.isArray(nodes)||!Array.isArray(radius)||!Array.isArray(coeff)||nodes.length!==coeff.length||
 nodes.length!==radius.length||nodes.length>192||!nodes.every(x=>valid(x)&&Math.hypot(...x)<=285)||
 !coeff.every(x=>valid(x)&&Math.hypot(...x)<38)||!radius.every(x=>Number.isFinite(x)&&x>=6&&x<=80))throw Error('三维配准参数超出支持范围')
 return {nodes,radius,coeff}
}
export function registration(p){
 if(!p)return null
 const encoded=JSON.stringify(p)
 if(encoded===last)return cache
 const {nodes,coeff,radius}=validateWarp(p)
 const data=new Float32Array(N*M*H*3)
 const profile=(n,low,center,sig)=>Float32Array.from({length:n},(_,j)=>Math.exp(-.5*((low+step*j-center)/sig)**2))
 for(let i=0;i<nodes.length;i++){
   const [x,y,z]=nodes[i],[u,v,w]=coeff[i],r=radius[i]
   const a=profile(N,X,x,r),b=profile(M,Y,y,r),c=profile(H,Z,z,r)
   for(let j=0;j<N;j++){
    if(a[j]<1.e-5)continue
    for(let k=0;k<M;k++){
      let f=a[j]*b[k]
      if(f<1.e-6)continue
      f*=fade(-178,-105,Y+k*step)*fade(0,5,Math.min(j,N-1-j,M-1-k))
      for(let l=0,at=((j*M+k)*H)*3;l<H;l++,at+=3){
       const h=f*c[l]*fade(0,4,Math.min(l,H-1-l))
       data[at]+=u*h;data[at+1]+=v*h;data[at+2]+=w*h
      }
    }
   }
 }
 for(let j=0;j<data.length;j+=3){
   const d=Math.hypot(data[j],data[j+1],data[j+2])
   if(!Number.isFinite(d)||d>32)throw Error('三维配准位移过大')
 }
 const sy=3*H,sx=sy*M
 cache=(x,y,z,d,i)=>{
   const a=(x-X)/step,b=(y-Y)/step,c=(z-Z)/step
   if(a<0||b<0||c<0||a>=N-1||b>=M-1||c>=H-1)return
   const j=a|0,k=b|0,l=c|0,t=j*sx+k*sy+l*3
   const f=a-j,g=b-k,h=c-l,A=(1-f)*(1-g),B=f*(1-g),C=g*(1-f),D=f*g
   for(let n=0;n<3;n++){
    const p=t+n,q=p+3
    d[i+n]+=(1-h)*(data[p]*A+data[p+sx]*B+data[p+sy]*C+data[p+sx+sy]*D)+h*(data[q]*A+data[q+sx]*B+data[q+sy]*C+data[q+sx+sy]*D)
   }
 }
 last=encoded
 return cache
}

export function projectedVolume(P,ref,warp){
 const move=registration(warp)
 if(move)for(let i=0;i<ref.length;i+=3)move(ref[i],ref[i+1],ref[i+2],P,i)
 return P
}
