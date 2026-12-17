// Preserve the base supplied by the skull, jaw and registration. If several
// ear offsets compress a triangle, shorten their combined travel on that ear.
// For P(t)=A+t(B-A), dot(cross(e1(t),e2(t)),nA) is quadratic. Find the
// earliest crossing, including when the triangle would flip and flip back.
function limit(x,y,t){
 // 1 + x*s + y*s² >= .205 on [0,t]
 if(x>=0&&y>=0)return t
 if(.795+t*(x+t*y)>0&&(y<=0||x>=0||x+2*y*t<=0))return t
 const disc=x*x-3.18*y
 if(disc<0)return t
 const den=Math.sqrt(disc)-x
 if(den<=0)return t
 return Math.min(t,1.59/den)
}
export function earArea(rig,keys){
 const R=rig.rest,F=rig.conn,keep=new Uint8Array(R.length/3)
 for(const name of keys)for(const index of rig.data[name+'I']||[])keep[index]=1
 const points=[],faces=[]
 for(let i=0;i<keep.length;i++)if(keep[i])points.push(i*3)
 for(let i=0;i<F.length;i+=3){
   if(keep[F[i]]||keep[F[i+1]]||keep[F[i+2]])faces.push(3*F[i],3*F[i+1],3*F[i+2])
 }
 const A=R.slice(),id=new Uint32Array(points),tri=new Uint32Array(faces)
 return {
   save(p){
    for(let j=0;j<tri.length;j++){
      const k=tri[j];A[k]=p[k];A[k+1]=p[k+1];A[k+2]=p[k+2]
    }
   },
   guard(B){
    let left=1,right=1
    for(let f=0;f<tri.length;f+=3){
      const i=tri[f],j=tri[f+1],k=tri[f+2]
      const u=A[j]-A[i],v=A[j+1]-A[i+1],w=A[j+2]-A[i+2]
      const a=A[k]-A[i],b=A[k+1]-A[i+1],c=A[k+2]-A[i+2]
      const x=v*c-w*b,y=w*a-u*c,z=u*b-v*a,s=x*x+y*y+z*z
      if(s<1.e-11)continue
      const l=B[j]-B[i]-u,m=B[j+1]-B[i+1]-v,n=B[j+2]-B[i+2]-w
      const p=B[k]-B[i]-a,q=B[k+1]-B[i+1]-b,r=B[k+2]-B[i+2]-c
      const g=(x*(m*c-n*b+v*r-w*q)+y*(n*a-l*c+w*p-u*r)+z*(l*b-m*a+u*q-v*p))/s
      const h=(x*(m*r-n*q)+y*(n*p-l*r)+z*(l*q-m*p))/s
      if(R[i]>0)right=limit(g,h,right)
      else left=limit(g,h,left)
    }
    if(left<1||right<1)for(let j=0;j<id.length;j++){
      const k=id[j],w=R[k]>0?right:left
      if(w===1)continue
      B[k]=A[k]+(B[k]-A[k])*w
      B[k+1]=A[k+1]+(B[k+1]-A[k+1])*w
      B[k+2]=A[k+2]+(B[k+2]-A[k+2])*w
    }
    return [left,right]
   }
 }
}

