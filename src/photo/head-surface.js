// The fit uses the skin under the groom. Preserve the original mesh edges:
// as the camera rotates, which edge is on the silhouette must be allowed to change.
import {Rig,Volume,rad}from '../rig.js'
import {safeShape}from '../limits.js'
import {broad,broadControls}from '../cranial.js'
const {sin,cos,abs,atan2,floor}=Math
export const vaultKeys=['crown','skullWidth','templeSpan','foreheadHeight','foreheadDepth','occiput','occiputHigh','occiputLow']
export const earKeys=['earUp','earScale','ears','earWidth','earLobe','earTop','earForward','earTilt','earRoot','helixTurn','earJoin']
export const headKeys=[...vaultKeys,...earKeys]
export const rays=180,step=2*Math.PI/rays
export const theta=i=>(i>rays/2?i-rays:i)*360/rays
export function surface(source,volume){
 const rig=new Rig(source.data)
 const field=new Volume({B:volume.data,W:volume.layout,head:volume.m})
 const rev=new Int32Array(rig.n).fill(-1),map=[]
 // Only discard the interior of the face and lower neck, which cannot
 // supply any of the fitted upper-head outline. Keep the actual ears.
 for(let i=0;i<rig.n;i++){
   const k=i*3,x=abs(rig.rest[k]),y=rig.rest[k+1],z=rig.rest[k+2]
   if(y< -67)continue
   if(y<10&&x<45&&z>-112&&!(x<6&&z>4))continue
   rev[i]=map.length;map.push(i)
 }
 const N=map.length,list=[],F=rig.conn
 for(let i=0;i<F.length;i+=3){
   for(let k=0;k<3;k++){
    const a=rev[F[i+k]],b=rev[F[i+(k+1)%3]]
    if(a>=0&&b>=0&&a<b)list.push(a,b)
   }
 }
 const edges=Uint32Array.from(list)
 const base=new Float32Array(3*N)
 const columns={},ear=new Uint8Array(N)
 for(const k of headKeys)columns[k]=new Float32Array(N*3)
 for(let v=0;v<N;v++){
   const a=3*map[v]
   base[3*v]=rig.rest[a];base[3*v+1]=rig.rest[a+1];base[3*v+2]=rig.rest[a+2]
 }
 for(const key of vaultKeys){
   const c=broadControls({[key]:1})
   for(let j=0;j<base.length;j+=3){
     const y=base[j+1],z=base[j+2]
     if(key.startsWith('occiput')?z>=-65:(key==='skullWidth'||key==='templeSpan')?y<=-42:y<4)continue
     broad(c,base[j],y,z,columns[key],j)
   }
 }
 for(const key of earKeys){
   const I=rig.data[key+'I'],D=rig.data[key+'D'],f=rig.head.morphs[key]
   if(!I||!D||!f)continue
   for(let i=0;i<I.length;i++){
     const n=rev[I[i]]
     if(n<0)continue
     for(let k=0;k<3;k++)columns[key][3*n+k]=D[3*i+k]*f
     if(Math.max(abs(D[3*i]),abs(D[3*i+1]),abs(D[3*i+2]))*f>.56)ear[n]=1
   }
 }
 function at(controls,brushes=[]){
   const c=safeShape(controls)
   field.solve(c);rig.bind(field,c,brushes)
   const P=new Float32Array(base.length),p=rig.shape
   for(let j=0;j<N;j++){
     const n=3*map[j]
     P[3*j]=p[n];P[3*j+1]=p[n+1];P[3*j+2]=p[n+2]
   }
   return P
 }
 return {N,map,base,edges,columns,ear,at}
}
// Same pinhole model and extrinsics as model.js. No detector-specific face
// offsets on the scalp. The output coordinates are source-image pixels.
export function lens(view,pose){
 const [tx,ty,scale,roll,yaw,pitch]=pose,D=view.distance
 const mag=view.mag*Math.exp(scale)
 const c=cos(yaw),s=sin(yaw),u=cos(pitch),v=sin(pitch)
 const a=cos(roll),b=sin(roll)
 const r=[a*c+b*v*s,b*u,a*s-b*v*c,b*c-a*v*s,-a*u,b*s+a*v*c,-s*u,v,c*u]
 const focal=(D-63.7)*mag,cx=view.origin[0]+view.mag*tx,cy=view.origin[1]+view.mag*ty
 function point(x,y,z){
   y+=12;z+=48
   const f=focal/Math.max(64,D-r[6]*x-r[7]*y-r[8]*z)
   return [cx+f*(r[0]*x+r[1]*y+r[2]*z),cy+f*(r[3]*x+r[4]*y+r[5]*z)]
 }
 const [ox,oy]=point(0,-8,-73)
 const dx=new Float64Array(rays),dy=new Float64Array(rays)
 for(let i=0;i<rays;i++){dx[i]=sin(i*step+roll);dy[i]=-cos(i*step+roll)}
 return {roll,yaw:yaw/rad,pitch:pitch/rad,mag,D,cx,cy,r,focal,point,ox,oy,dx,dy}
}
export function contour(mesh,P,L){
 const {N,edges}=mesh,{r,focal,D,cx,cy,roll,ox,oy,dx,dy}=L
 const px=new Float64Array(N),py=new Float64Array(N),factor=new Float64Array(N)
 const bin=new Int32Array(N)
 for(let j=0,k=0;j<N;j++,k+=3){
   const x=P[k],y=P[k+1]+12,z=P[k+2]+48
   const f=factor[j]=focal/Math.max(64,D-r[6]*x-r[7]*y-r[8]*z)
   px[j]=cx-ox+f*(r[0]*x+r[1]*y+r[2]*z)
   py[j]=cy-oy+f*(r[3]*x+r[4]*y+r[5]*z)
   bin[j]=floor((atan2(px[j],-py[j])-roll)/step+rays*2)%rays
 }
 const radius=new Float64Array(rays),pair=new Uint32Array(2*rays),mix=new Float64Array(rays)
 for(let k=0;k<edges.length;k+=2){
   const i=edges[k],j=edges[k+1]
   let a=bin[i],b=bin[j]
   if(a===b)continue
   if(a>b){const t=a;a=b;b=t}
   if(b-a>rays/2){const t=b;b=a+rays;a=t}
   for(let l=a+1;l<=b;l++){
     const t=l>=rays?l-rays:l
     const ax=px[i],ay=py[i],bx=px[j],by=py[j],x=dx[t],y=dy[t]
     const p=ay*x-ax*y,q=by*x-bx*y
     if(abs(p-q)<.000001)continue
     const u=p/(p-q),d=(ax+u*(bx-ax))*x+(ay+u*(by-ay))*y
     if(d>radius[t]&&u>=-.0001&&u<=1.0001){
       radius[t]=d;pair[2*t]=i;pair[2*t+1]=j;mix[t]=u
     }
   }
 }
 // Differentiate the intersection with a fixed image ray, including
 // perspective foreshortening and sliding along the active edge.
 function gradient(t,col){
   const i=pair[2*t],j=pair[2*t+1],u=mix[t]
   let nx=py[j]-py[i],ny=px[i]-px[j]
   const h=Math.hypot(nx,ny),den=nx*dx[t]+ny*dy[t]
   if(h<1e-6||abs(den)<.34*h){nx=dx[t];ny=dy[t]}
   else{nx/=den;ny/=den}
   function at(j){
     const x=col[3*j],y=col[3*j+1],z=col[3*j+2]
     const dz=(r[6]*x+r[7]*y+r[8]*z)/focal
     return factor[j]*(nx*(r[0]*x+r[1]*y+r[2]*z+(px[j]+ox-cx)*dz)+ny*(r[3]*x+r[4]*y+r[5]*z+(py[j]+oy-cy)*dz))
   }
   return at(i)*(1-u)+at(j)*u
 }
 const points=Array.from(radius,(d,i)=>[ox+dx[i]*d,oy+dy[i]*d])
 const type=Array.from(radius,(_,i)=>{
   const j=pair[2*i],k=pair[2*i+1]
   if((mesh.ear[j]||mesh.ear[k])&&Math.abs(mesh.base[3*j])>68&&mesh.base[3*j+1]<16)return 'ear'
   const y=P[3*j+1],z=P[3*j+2]
   return y>74?'top':z<-120?'back':z>-25&&y>18?'forehead':y>-5?'side':'face'
 })
 return {points,radius,gradient,type,L,pair,mix}
}
export const onImage=(p,x,y,pad=0)=>x>=pad&&y>=pad&&x<p.w-pad&&y<p.h-pad
export function validRay(line,k){
 const zone=line.type[k],ang=abs(theta(k))
 return line.radius[k]>33*line.L.mag&&(zone==='ear'||ang<=83||zone==='back'&&ang<=127||zone==='side'&&ang<=95)
}
export function changedSurface(mesh,P0,base,current){
 const P=P0.slice()
 const a=safeShape(base),b=safeShape(current)
 for(let key of headKeys){
   const weight=(b[key]||0)-(a[key]||0),col=mesh.columns[key]
   if(weight)for(let j=0;j<P.length;j++)P[j]+=weight*col[j]
   const bias=(b[key+'Bias']||0)-(a[key+'Bias']||0)
   if(bias)for(let j=0;j<P.length;j++)P[j]+=bias*Math.sign(mesh.base[j-j%3])*col[j]
 }
 return P
}
