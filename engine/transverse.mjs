// Intersect the actual rest skin with planes through its jaw & cheek rim.
// Every sample retains the three vertices and barycentrics of its triangle.
// Samples move with the corresponding material, even if the camera now sees
// another edge. The ear, neck and the inside of the mouth cannot vote.
import {oval}from '../src/photo/model.js'
export function transverse(rig,anchors){
 const R=rig.rest,F=rig.conn
 const ids=[54,21,162,...oval,389,251,284],strips=[],points=[]
 const P=k=>anchors.slice(k*3,k*3+3)
 for(const [i,k]of ids.entries()){
    const [X,Y]=P(k),a=P(ids[Math.max(i-1,0)]),b=P(ids[Math.min(i+1,ids.length-1)])
    let nx=b[1]-a[1],ny=a[0]-b[0]
    const h=Math.hypot(nx,ny)
    nx/=h;ny/=h
    if(Math.abs(X)>48&&Y>-12){nx=Math.sign(X);ny=0}
    if(k===152){nx=0;ny=-1}
    const first=points.length
    const t=new Float32Array(rig.n),v=new Float32Array(rig.n)
    for(let j=0;j<t.length;j++){
      const x=R[3*j]-X,y=R[3*j+1]-Y
      t[j]=-ny*x+nx*y;v[j]=nx*x+ny*y
    }
    const candidates=[]
    for(let j=0;j<F.length;j+=3){
      const x=F[j],y=F[j+1],z=F[j+2]
      if(t[x]*t[y]>0&&t[y]*t[z]>0)continue
      if(Math.max(v[x],v[y],v[z])< -52)continue
      candidates.push([x,y,z])
    }
    // Cut off the ear at the temporal notch. Posterior to the mandible
    // an unrestricted ray would include the throat or the trapezius.
    const zmin=Y>9?-96:Y>-60?-55:Y>-85?-60:Math.max(-45,-13-.63*Math.abs(X))
    for(let layer=32;layer>=zmin;layer-=3){
       let hit=null,dist=-42
       for(const f of candidates){
          const [i,j,k]=f,x=t[i],y=R[3*i+2],a=t[j]-x,b=R[3*j+2]-y,c=t[k]-x,d=R[3*k+2]-y
          const delta=a*d-b*c
          if(Math.abs(delta)<1.e-9)continue
          const u=(-x*d-c*(layer-y))/delta
          if(u<-.00001||u>1.00001)continue
          const w=(a*(layer-y)+b*x)/delta
          if(w<-.00001||w+u>1.00001)continue
          const q=(1-u-w)*v[i]+u*v[j]+w*v[k]
          if(q>dist){
            hit=[f,[1-u-w,u,w]]
            dist=q
          }
       }
       if(hit)points.push(hit)
    }
    if(points.length-first<8)throw Error('Transverse support '+k)
    strips.push({k,start:anchors.length/3+first,n:points.length-first,nx:+nx.toFixed(6),ny:+ny.toFixed(6)})
 }
 // Additional left/right *horizontal* profiles at the same material
 // heights. Unlike the oblique occluding rim, these pass through the whole
 // anterior face including the middle. Support points retain the skin UV
 // correspondence even when the outermost visible triangle changes.
 for(const [i,t]of strips.entries()){
   if(i===14)continue
   const h=Math.min(i,28-i)
   const level=(P(t.k)[1]+P(strips[28-i].k)[1])*.5+([1,2.85,5.1,7.54][h-10]||0)
   const lo=points.length,side=i<14?-1:1
   const zmin=level>13?-96:level>-53?-50:level>-83?-54:level>-97?-40:level>-108?-29:-13
   const front=[]
   for(let j=0;j<F.length;j+=3){
     const a=3*F[j],b=3*F[j+1],c=3*F[j+2]
     if(Math.min(R[a+1],R[b+1],R[c+1])>level||Math.max(R[a+1],R[b+1],R[c+1])<level)continue
     if(Math.max(side*R[a],side*R[b],side*R[c])<0)continue
     const x=R[a],y=R[a+1]
     const A=R[b]-x,B=R[c]-x,C=R[b+1]-y,D=R[c+1]-y
     const det=A*D-C*B
     if(Math.abs(det)<1e-9)continue
     front.push([a,b,c,x,level-y,A,B,C,D,det])
   }
   for(let pos=0;pos<80;pos+=2){
     let high=zmin,best
     for(const [a,b,c,x,y,A,B,C,D,det]of front){
       const X=side*pos-x,u=(X*D-y*B)/det,v=(A*y-C*X)/det
       if(u<-.00001||v<-.00001||u+v>1.00001)continue
       const z=R[a+2]*(1-u-v)+R[b+2]*u+R[c+2]*v
       if(z>high){high=z;best=[[a/3,b/3,c/3],[1-u-v,u,v]]}
     }
     if(best)points.push(best)
   }
   if(points.length-lo>=7){
     const n=points.length-lo
     t.cross={start:anchors.length/3+lo,n,side,limit:h===13?Math.ceil(n*.35):h===12?Math.ceil(n*.61):n,
       skip:Math.floor((n-1)*(h<=3?.57:h<=6?.44:h<=8?.40:.21)),height:+level.toFixed(2)}
   }
 }
 return {strips,points,at(p){
    const x=[]
    for(const [[a,b,c],[u,v,t]]of points){
      for(let k=0;k<3;k++)x.push(p[3*a+k]*u+p[3*b+k]*v+p[3*c+k]*t)
    }
    return x
 }}
}
