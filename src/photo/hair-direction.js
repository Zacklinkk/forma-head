// Coarse tangent histograms live entirely inside the visible hair mask.
// Contrast reversal does not change an unoriented double-angle vector.
// A background edge or guessed patch must not become evidence of a part.
import {clamp}from '../rig.js'
const W=14,H=16,K=3,offset=139
const dot=(c)=>.26*c[0]+.63*c[1]+.11*c[2]
export function orientation(plane){
 if(!plane?.rgb)return null
 const grid=new Float64Array(W*H*K)
 const size=8*W+2,n=8*H+2,luma=new Float32Array(size*n)
 const {w,h,pixel,region,color}=plane
 for(let y=0,i=0;y<n;y++)for(let x=0;x<size;x++,i++){
   const [u,v]=pixel((x-1-4*W)*2+1,offset-2*(y-1))
   luma[i]=u<0||v<0||u>=w||v>=h||region(u,v)!==1?-1:dot(color(u,v))
 }
 for(let y=1;y<n-1;y++)for(let x=1;x<size-1;x++){
    const k=y*size+x
    if(luma[k]<0||luma[k-1]<0||luma[k+1]<0||luma[k-size]<0||luma[k+size]<0)continue
    const dx=luma[k+1]-luma[k-1],dy=luma[k+size]-luma[k-size]
    const m=1/(dx*dx+dy*dy+49)
    const q=K*(((y-1)>>3)*W+((x-1)>>3))
    grid[q]+=m*(dx*dx-dy*dy)
    grid[q+1]+=m*2*dx*dy
    grid[q+2]+=m*(dx*dx+dy*dy)
 }
 const out=new Int8Array(grid.length)
 for(let j=0;j<grid.length;j+=K){
   const r=grid[j+2]
   out[j]=Math.round(95*grid[j]/(r+3))
   out[j+1]=Math.round(95*grid[j+1]/(r+3))
   out[j+2]=Math.round(96*clamp(r/17))
 }
 return out
}
export function compareDirection(a,b,mirrored=false){
 if(!a||!b)return 0
 let aa=0,bb=0,c=0,w=0
 for(let i=0;i<a.length;i+=K){
   // Reflect both the cells and the cross term of the structure tensor.
   // Mirror images reverse the part but preserve an upright lock.
   const j=mirrored?i+K*(W-1-2*((i/K)%W)):i
   // Weight complete rows, or a reflection changes the contribution
   // of the row crossing the lower cheeks.
   const gain=Math.min(a[i+2],b[j+2])*(i<10*W*K?1:.62)
   aa+=gain*(a[i]*a[i]+a[i+1]*a[i+1])
   bb+=gain*(b[j]*b[j]+b[j+1]*b[j+1])
   c+=gain*(a[i]*b[j]+a[i+1]*(mirrored?-b[j+1]:b[j+1]));w+=gain
 }
 return clamp(w/1680)*c/Math.sqrt((aa+92000)*(bb+92000))
}
