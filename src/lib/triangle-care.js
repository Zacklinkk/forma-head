// Repair the local map only when a neutral skin triangle rotates through its
// tangent plane or collapses. Project the signed double-area constraint onto
// all three vertices so its centroid stays fixed. No per-frame smoothing.
const neighborhood = new WeakMap()
function adjacency(r){
 let cache=neighborhood.get(r)
 if(cache)return cache
 const F=r.conn,n=r.n,offset=new Uint32Array(n+1)
 for(let i=0;i<F.length;i++)offset[F[i]+1]++
 for(let i=1;i<=n;i++)offset[i]+=offset[i-1]
 const at=offset.slice(),faces=new Uint32Array(F.length)
 for(let i=0;i<F.length;i++)faces[at[F[i]]++]=i-i%3
 cache={offset,faces}
 neighborhood.set(r,cache)
 return cache
}
export function preserveSurface(rig){
 const F=rig.conn,S=rig.shape,V=rig.rest
 const affected=new Map()
 let wave=new Set(),peak=0,first=0
 const {sqrt,max,min}=Math
 function adjust(i){
  const a=3*F[i],b=3*F[i+1],c=3*F[i+2]
  if(V[a+1]<-148||V[a+1]>135)return
  const x=V[b]-V[a],y=V[b+1]-V[a+1],z=V[b+2]-V[a+2]
  const u=V[c]-V[a],v=V[c+1]-V[a+1],w=V[c+2]-V[a+2]
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  const base=nx*nx+ny*ny+nz*nz
  if(base<1e-12)return
  const X=S[b]-S[a],Y=S[b+1]-S[a+1],Z=S[b+2]-S[a+2]
  const U=S[c]-S[a],T=S[c+1]-S[a+1],W=S[c+2]-S[a+2]
  const px=Y*W-Z*T,py=Z*U-X*W,pz=X*T-Y*U
  const proj=nx*px+ny*py+nz*pz
  const low=max(.072*base,.094*sqrt(base*(px*px+py*py+pz*pz)))
  if(proj>=low)return
  // Gradients of n·((B-A)×(C-A)) with respect to B and C.
  const bx=T*nz-W*ny,by=W*nx-U*nz,bz=U*ny-T*nx
  const cx=ny*Z-nz*Y,cy=nz*X-nx*Z,cz=nx*Y-ny*X
  const ax=-bx-cx,ay=-by-cy,az=-bz-cz
  const norm2=ax*ax+ay*ay+az*az+bx*bx+by*by+bz*bz+cx*cx+cy*cy+cz*cz
  if(norm2<1e-18)return
  const step=min((low*1.32-proj)/norm2,.17/sqrt(norm2))
  function move(j,x,y,z){
   let initial=affected.get(j)
   if(!initial){initial=[S[j],S[j+1],S[j+2]];affected.set(j,initial)}
   const dx=S[j]+step*x-initial[0],dy=S[j+1]+step*y-initial[1],dz=S[j+2]+step*z-initial[2]
   const size=sqrt(dx*dx+dy*dy+dz*dz)
   if(size>.62)return
   peak=max(peak,size)
   S[j]+=step*x;S[j+1]+=step*y;S[j+2]+=step*z
   wave.add(j/3)
  }
  move(a,ax,ay,az);move(b,bx,by,bz);move(c,cx,cy,cz)
 }
 for(let i=0;i<F.length;i+=3)adjust(i)
 first=wave.size
 for(let n=0;n<12&&wave.size;n++){
  const {offset,faces}=adjacency(rig),local=new Set()
  for(const j of wave)for(let k=offset[j];k<offset[j+1];k++)local.add(faces[k])
  wave.clear()
  for(const i of local)adjust(i)
 }
 return {initial:first,vertices:affected.size,peak}
}
