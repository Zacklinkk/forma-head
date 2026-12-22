import {Uint8BufferAttribute}from 'three'

// Optical depth of the final groom, in the rest frame after a shape edit.
// Splat the projected guide area along each segment, then look outward in
// the smoothed volume. Both the ribbons and their flyaways sample one field.
// This need not be rebuilt during passive motion or orbiting.
const nx=68,ny=132,nz=79,plane=nx*ny,step=5.8
const {sqrt,min,max,ceil}=Math
export function guideDepth(data,objects){
 if(!objects.length||!objects.every(g=>g.setAttribute))return
 const {head,style,points:P}=data
 const values=new Uint8Array(P.length/3)
 for(let g of objects)g.setAttribute('canopy',new Uint8BufferAttribute(new Uint8Array(g.userData.pin.length),1,true))
 if(head.kind===1){
   for(let g of objects)g.attributes.canopy.array.fill(156)
   return
 }
 const grid=new Float32Array(plane*nz),aux=grid.slice()
 const point=(x,y,z)=>{
  if(!(x>=1&&y>=1&&z>=1&&x<nx-2&&y<ny-2&&z<nz-2))return 0
  const X=x|0,Y=y|0,Z=z|0
  const i=X+Y*nx+Z*plane,j=i+plane
  const a=x-X,b=y-Y,c=z-Z
  return ((grid[i]*(1-a)+grid[i+1]*a)*(1-b)+(grid[i+nx]*(1-a)+grid[i+nx+1]*a)*b)*(1-c)
       + ((grid[j]*(1-a)+grid[j+1]*a)*(1-b)+(grid[j+nx]*(1-a)+grid[j+nx+1]*a)*b)*c
 }
 return d=>{
   grid.fill(0)
   let cursor=head.cap
   for(let g=0;g<style.length;g+=7){
     const n=style[g],width=style[g+1]/step
     let x=0,y=0,z=0
     for(let i=0;i<n;i++){
       const j=3*cursor++
       const X=(P[j]*.01+d[j])/step+34,Y=(P[j+1]*.01+d[j+1])/step+95,Z=(P[j+2]*.01+d[j+2])/step+62
       if(i){
        const a=X-x,b=Y-y,c=Z-z,length=sqrt(a*a+b*b+c*c)
        const count=min(7,max(1,ceil(length)))
        const t=i/(n-1)
        const ink=width*(1.-.74*t*t*t)*length/count
        for(let h=0;h<count;h++){
          const f=(h+.5)/count,u=(x+a*f+.5)|0,v=(y+b*f+.5)|0,w=(z+c*f+.5)|0
          if(u>0&&u<nx-1&&v>0&&v<ny-1&&w>0&&w<nz-1)grid[u+nx*v+plane*w]+=ink
        }
       }
       x=X;y=Y;z=Z
     }
   }
   for(let stride of [1,nx,plane]){
     const end=grid.length-stride
     for(let j=stride;j<end;j++)aux[j]=.25*(grid[j-stride]+grid[j+stride])+.5*grid[j]
     for(let j=stride;j<end;j++)grid[j]=.25*(aux[j-stride]+aux[j+stride])+.5*aux[j]
   }
   for(let k=head.cap;k<values.length;k++){
     const j=3*k,x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
     const u=x/step+34,v=y/step+95,w=z/step+62
     const a=x*1.17,b=max(y-12,12.),c=z+74.
     const h=1.41/sqrt(a*a+b*b+c*c)
     const depth=.09*point(u,v,w)+.28*point(u+h*a,v+h*b,w+h*c)+.16*point(u+h*a*.57,v+2.45,w+h*c*.45)
     values[k]=Math.round(255/(1.+depth))
   }
   for(let g of objects){
     const attr=g.attributes.canopy,idx=g.userData.pin
     for(let i=0;i<idx.length;i++)attr.array[i]=values[idx[i]]
     attr.needsUpdate=true
   }
 }
}
