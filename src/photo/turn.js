// Two different curves. A silhouette is an extremum in the camera's
// projection. A plane change is a material surface with a specified normal.
// Rotating the camera should move the first, not drag the second over skin.
const {exp,abs,max,min}=Math
export const turnID=488
export const turnCount=29
export const pins=[0,2,4,6,7,8,10,12,14,16,18,20,21,22,24,26,28]
export const turnName=j=>['额颞','上颞','眼外','眼下','颧部','颧下','面颊','下颊','下颌角','下颌','下颌缘','颏侧','颏侧','颏底','颏底'][min(j,28-j)]
// A soft maximum on the outer cheek at a 33 degree support tangent.
// Horizontal sections prevent a lower-jaw landmark from rising into
// the lips. The centre of the chin uses the inferior oblique section.
export function turning(P,t,tangent=.649408){
 const cross=t.cross
 const lo=cross?3*(cross.start+cross.skip):3*t.start
 const end=cross?3*(cross.start+(cross.limit||cross.n)):lo+t.n*3
 const a=cross?cross.side*tangent:.9325*t.nx,b=cross?0:.9325*t.ny
 let hi=-1.e6
 for(let j=lo;j<end;j+=3)hi=max(hi,a*P[j]+b*P[j+1]+P[j+2])
 let w=0,x=0,y=0,z=0
 for(let j=lo;j<end;j+=3){
    const q=(a*P[j]+b*P[j+1]+P[j+2]-hi)/.82
    if(q< -10)continue
    const f=exp(q)
    x+=f*P[j];y+=f*P[j+1];z+=f*P[j+2];w+=f
 }
 return [x/w,y/w,z/w]
}
// Projection basis in camera space. Rotation about image Z is applied last.
export function turnProject(P,t,D,c,s,u,v,r,w,tx,ty){
 const [x,Y,Z]=turning(P,t),y=Y+12,z=Z+48
 const X=x*c+z*s,AZ=z*c-x*s
 const f=(D-63.7)/max(64,D-AZ*u-y*v)
 const Y1=AZ*v-y*u
 return [tx+(r*X-w*Y1)*f,ty+(w*X+r*Y1)*f]
}
export function turnGuide(model,P,setup,cam){
 if(!setup.spatial||!model.strips||setup.profile)return
 const [tx,ty,m,roll,yaw,pitch]=cam,{mag,origin:[ox,oy]}=setup
 const args=[setup.distance,Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch),exp(m)*Math.cos(roll),exp(m)*Math.sin(roll),tx,ty]
 return model.strips.map((t,i)=>{
    const [x,y]=turnProject(P,t,...args)
    // A far-side outline may not be visible. Keep the near-side handles.
    const hidden=t.nx*yaw>.63
    return {p:[ox+x*mag,oy+y*mag],hidden,site:turning(P,t),range:t.cross?[turning(P,t,.46631),turning(P,t,.932515)]:null}
 })
}
function support(P,t,D,c,s,u,v){
 const lo=3*t.start,end=lo+3*t.n
 const a=t.nx*c+t.ny*v*s,b=t.ny*u,g=t.nx*s-t.ny*v*c
 const rx=s*u,rz=c*u
 let best=-1.e6
 for(let j=lo;j<end;j+=3){
    const x=P[j],y=P[j+1]+12,z=P[j+2]+48
    best=max(best,(a*x+b*y+g*z)/max(64,D+rx*x-v*y-rz*z))
 }
 // Correct only the differential displacement. Preserve the original
 // detector's pose-dependent offset on the neutral mesh.
 const j=3*t.k,x=P[j],y=P[j+1]+12,z=P[j+2]+48
 return (D-63.7)*(best-(a*x+b*y+g*z)/max(64,D+rx*x-v*y-rz*z))
}
export function movingBoundary(model,P,setup,out,D,c,s,u,v,r,w,tx,ty){
 const amount=setup.spatial
 for(let j=0;j<model.strips.length;j++){
   const t=model.strips[j],k=2*t.k
   if(P!==model.P&&j>=3&&j<=25){
     const q=support(P,t,D,c,s,u,v)-support(model.P,t,D,c,s,u,v)
     const blend=amount*(.93-.55*min(1,max(0,t.nx*s)*1.46))
     const value=min(8,max(-8,q))*blend
     out[k]+=(t.nx*r+t.ny*w)*value
     out[k+1]+=(t.nx*w-t.ny*r)*value
   }
   if(setup.manualTurn&&setup.image.turnEdits?.[j]){
     const xy=turnProject(P,t,D,c,s,u,v,r,w,tx,ty)
     const i=2*(turnID+j);out[i]=xy[0];out[i+1]=xy[1]
   }
 }
}
export function useSides(model,setup,amount=1){
 if(!model.strips||!amount||setup.profile)return
 setup.spatial=amount
 const {image:im,importance:v,mag,origin:[cx,cy]}=setup
 if(!setup.rimOnly){
   for(const k of setup.ids){
     const x=abs(model.P[3*k]),y=model.P[3*k+1],z=model.P[3*k+2]
     if(im.edits?.[k]||k>=468||y>41||y< -103||x<28||!v[2*k])continue
     let a=1
     if(v[k*2]<=.036&&z>-19&&(y< -13||x>48))a=1+amount*4.8
     else if(x>51&&z>-9&&v[k*2]<.6)a=1+amount*.52
     else if(z<-10&&v[k*2]>1)a=1-.38*amount
     v[k*2]*=a;v[k*2+1]*=a
   }
 }
 if(im.synthetic)return
 for(let j=0;j<model.strips.length;j++){
    const p=im.turnEdits?.[j]
    if(!p||!p.every(Number.isFinite))continue
    const id=turnID+j
    setup.manualTurn=true;setup.ids.push(id)
    setup.obs[id*2]=(p[0]-cx)/mag;setup.obs[id*2+1]=(p[1]-cy)/mag
    v[id*2]=v[id*2+1]=9
 }
}
