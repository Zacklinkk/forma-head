import * as T from 'three'
// Orthographic front and back envelopes in the moving shirt's frame.
// RG8 is linearly filterable on every WebGL2 implementation. The CPU
// samples the same texel centres as the vertex, pick and guide passes.
const DX=3,DY=3,origin=81,W=181,H=163,N=2*W,offset=55,step=.875
const {min,max,floor,ceil}=Math
export function clothVolume(index){
 const dist=new Float32Array(H*N),tmp=new Float32Array(H*N)
 const image=new Uint8Array(H*N)
 const map=new T.DataTexture(image,W,H,T.RGFormat,T.UnsignedByteType)
 map.magFilter=map.minFilter=T.LinearFilter
 map.unpackAlignment=1;map.needsUpdate=true
 function refit(pos){
   dist.fill(-offset)
   for(let k=0;k<index.length;k+=3){
     const i=3*index[k],j=3*index[k+1],l=3*index[k+2]
     const x=pos[i]/DX+(W-1)/2,a=(pos[j]-pos[i])/DX,b=(pos[l]-pos[i])/DX
     const y=(-pos[i+1]-origin)/DY,c=(pos[i+1]-pos[j+1])/DY,d=(pos[i+1]-pos[l+1])/DY
     const det=a*d-b*c
     if(Math.abs(det)<.00001)continue
     const z=pos[i+2]+94,e=pos[j+2]-pos[i+2],f=pos[l+2]-pos[i+2]
     const x0=max(0,ceil(x+min(0,a,b))),x1=min(W-1,floor(x+max(0,a,b)))
     const y0=max(0,ceil(y+min(0,c,d))),y1=min(H-1,floor(y+max(0,c,d)))
     const inv=1/det
     for(let row=y0;row<=y1;row++){
       const dy=row-y
       let p=row*N+x0*2
       for(let col=x0;col<=x1;col++,p+=2){
         const dx=col-x,u=(dx*d-dy*b)*inv
         if(u<-.0001)continue
         const v=(dy*a-dx*c)*inv
         if(v<-.0001||u+v>1.0001)continue
         const depth=z+u*e+v*f
         dist[p]=max(dist[p],depth)
         dist[p+1]=max(dist[p+1],-depth)
       }
     }
   }
   // A lock approaches tangency before it reaches the cloth. Extrapolating
   // the supporting surface with bounded slopes also closes small sampling
   // holes at the silhouette. Keep each side independent near the clavicle.
   const slope=2.35*DY,side=1.22*DX
   for(let p=dist.length-N-1;p>=0;p--)dist[p]=max(dist[p],dist[p+N]-slope)
   for(let p=N;p<dist.length;p++)dist[p]=max(dist[p],dist[p-N]-.63*DY)
   for(let k=0;k<dist.length;k+=N){
     for(let p=k+2;p<k+N;p++)dist[p]=max(dist[p],dist[p-2]-side)
     for(let p=k+N-3;p>=k;p--)dist[p]=max(dist[p],dist[p+2]-side)
   }
   for(let p=0;p<dist.length;p++){
     const a=p%N
     tmp[p]=.25*(2*dist[p]+dist[a>=2?p-2:p]+dist[a<N-2?p+2:p])
   }
   for(let p=0;p<dist.length;p++){
     const u=.25*(tmp[p>=N?p-N:p]+2.*tmp[p]+tmp[p<dist.length-N?p+N:p])
     image[p]=min(255,max(0,Math.round((u+offset)/step)))
   }
   map.needsUpdate=true
 }
 function depth(x,t,back){
   const a=min(W-1.0001,max(0,x/DX+(W-1)/2)),b=min(H-1.0001,max(0,(t-origin)/DY))
   const i=floor(a),j=floor(b),u=a-i,v=b-j,p=j*N+2*i+(back?1:0)
   return step*((1-v)*((1-u)*image[p]+u*image[p+2])+v*((1-u)*image[p+N]+u*image[p+N+2]))-offset
 }
 return {map,refit,depth}
}

export const shoulderVS=`
 uniform sampler2D clothProfile;
 void drape(inout vec3 world,vec3 natural,float h,float side){
    float w=smoothstep(82.,245.,-h)*(side<2.5?.88:.58);
    world=mix(world,natural,w);
    float down=-world.y;
    if(down<=85.)return;
    vec2 at=vec2(world.x/3.+90.5,(down-81.)/3.+.5)/vec2(${W}.,${H}.);
    vec2 edge=texture2D(clothProfile,at).rg*223.125-55.;
    float signZ=side<1.5?1.:-1.;
    float push=(side<1.5?edge.x:edge.y)+5.35-signZ*(world.z+94.);
    float weight=smoothstep(99.,135.,down);
    world.z+=signZ*weight*.5*(push+sqrt(push*push+48.));
 }
`
