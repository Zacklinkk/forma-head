// The editable and reference meshes have different topology and camera
// conventions. Compare only visible, neutral facial surfaces. The seven
// nuisance directions (rigid transform and scale) never enter the saved rig.
import {clamp,smooth} from '../rig.js'
import {solveSPD} from '../lib/positive-system.js'

const {abs,max,min,hypot,exp,sqrt,cos,sin,round,floor}=Math
const areas=new WeakMap()
function decode(text){
 const raw=atob(text)
 return Uint8Array.from({length:raw.length},(_,i)=>raw.charCodeAt(i))
}
export function readSupport(doc){
 if(!doc)return null
 const {format,step,population}=doc
 if(format!==1||step?.length!==48||population?.center?.length!==48||population.inverse?.length!==48*48
    ||!step.every(v=>Number.isFinite(v)&&v>0)||!population.center.every(Number.isFinite)
    ||!population.inverse.every(Number.isFinite)||!(population.extent>0&&population.band>0))throw Error('辅助表面数据格式错误')
 const mean=Float32Array.from(new Int16Array(decode(doc.xyz).buffer),x=>x*.01)
 const triangles=new Uint16Array(decode(doc.surface).buffer)
 const delta=new Int8Array(decode(doc.delta).buffer)
 if(mean.length%3||!mean.length||triangles.length%3||!triangles.length||delta.length!==mean.length*48||
    triangles.some(i=>i*3>=mean.length))throw Error('辅助表面数据缺失')
 return {step,mean,delta,triangles,population}
}

// The existing regressor fits renders of the editor's own rig very well.
// Add a second prior gradually when that population no longer explains
// the observed reference coefficients. The training split alone sets the
// whitening transform and interval. The score is not a person attribute.
export function supportWeight(pop,shape){
 if(!pop||!shape||shape.length<48)return 0
 let sum=0
 for(let i=0;i<48;i++){
    let d=0
    for(let k=0;k<=i;k++)d+=(shape[k]-pop.center[k])*pop.inverse[i*48+k]
    sum+=d*d
 }
 return Number.isFinite(sum)?smooth(pop.extent,pop.extent+pop.band,sqrt(sum)):0
}
function surface(ref,shape){
 const {mean,step,delta,triangles:F}=ref
 const pos=Float64Array.from(mean)
 for(let j=0;j<48;j++){
   const q=shape[j]*step[j],offset=j*mean.length
   for(let i=0;i<mean.length;i++)pos[i]+=q*delta[offset+i]
 }
 const normal=new Float64Array(pos.length)
 for(let i=0;i<F.length;i+=3){
   const j=3*F[i],k=3*F[i+1],l=3*F[i+2]
   const a=pos[k]-pos[j],b=pos[k+1]-pos[j+1],c=pos[k+2]-pos[j+2]
   const u=pos[l]-pos[j],v=pos[l+1]-pos[j+1],w=pos[l+2]-pos[j+2]
   const x=b*w-c*v,y=c*u-a*w,z=a*v-b*u
   for(let h=i;h<i+3;h++){
     const f=3*F[h]
     normal[f]+=x;normal[f+1]+=y;normal[f+2]+=z
   }
 }
 const use=[]
 for(let j=0;j<mean.length;j+=3){
   const a=normal[j],b=normal[j+1],c=normal[j+2],d=hypot(a,b,c)
   if(d<.01||abs(c)<.18*d)continue
   const x=abs(mean[j]),y=mean[j+1]
   // No inside lip, closed-eye seam or ear correspondences.
   if(x>72||y< -123||y>68||(x-31)**2/300+(y+1)**2/30<1||x<22&&abs(y+69)<3)continue
   normal[j]=a/d;normal[j+1]=b/d;normal[j+2]=c/d
   use.push(j)
 }
 return {pos,normal,use:Uint32Array.from(use)}
}

// Pick one stable skin location per projected cell. Sampling in the
// undeformed chart avoids giving lips more votes because they have a
// denser triangulation. Gaussian supports use the same rest coordinates.
function supports(rest,field){
 if(areas.get(rest)?.field===field.nodes)return areas.get(rest)
 const {nodes,radius}=field,rows=[]
 const cells=new Map()
 for(let i=0;i<rest.length;i+=3){
   const x=abs(rest[i]),y=rest[i+1],z=rest[i+2]
   if(z< -30||y>55||y< -113||x>66||(x/71)**2+((y+29)/99)**2>1)continue
   if((x-32)**2/350+(y+1)**2/64<1||x<26&&abs(y+71)<4)continue
   const u=round(rest[i]/3.7),v=round(y/3.7)
   const key=u+v*128
   const score=z-.66*((rest[i]-u*3.7)**2+(y-v*3.7)**2)
   if(!cells.has(key)||score>cells.get(key).score)cells.set(key,{i,score})
 }
 for(const {i} of cells.values()){
   const x=rest[i],y=rest[i+1],z=rest[i+2],basis=[]
   for(let k=0;k<nodes.length;k++){
     const q=nodes[k],w=exp(-.5*((q[0]-x)**2+(q[1]-y)**2+(q[2]-z)**2)/(radius[k]**2))
     if(w>.002)basis.push([k,w])
   }
   const importance=.28+.72*smooth(70,48,abs(x))
   rows.push({i,basis,importance})
 }
 const result={field:nodes,rows}
 areas.set(rest,result)
 return result
}

// y = scale * rotation * (X + z correction) + translation. Incremental
// updates use left rotations around the current model origin.
function update(A,a,b,c,s){
 const angle=hypot(a,b,c),u=angle<1e-8?1:sin(angle)/angle
 const v=angle<1e-8?.5:(1-cos(angle))/(angle*angle)
 for(let i=0;i<3;i++){
   const x=A[i],y=A[i+3],z=A[i+6]
   const p=b*z-c*y,q=c*x-a*z,r=a*y-b*x
   A[i]=s*(x+u*p+v*(b*r-c*q))
   A[i+3]=s*(y+u*q+v*(c*p-a*r))
   A[i+6]=s*(z+u*r+v*(a*q-b*p))
 }
}
// Index 8 mm squares in XY. The distance bound is three-dimensional.
// A whole tile can be discarded only if its nearest XY point is too far.
function nearestPoint(pos,use){
 const tiles=new Map()
 for(const j of use){
   const k=floor(pos[j]/8)+1024*floor(pos[j+1]/8)
   if(!tiles.has(k))tiles.set(k,[])
   tiles.get(k).push(j)
 }
 return (X,Y,Z,radius)=>{
   let near=-1,best=radius**2
   const x0=floor((X-radius)/8),x1=floor((X+radius)/8)
   const y0=floor((Y-radius)/8),y1=floor((Y+radius)/8)
   for(let y=y0;y<=y1;y++){
     const dy=max(0,abs(Y-(y*8+4))-4)
     if(dy*dy>best)continue
     for(let x=x0;x<=x1;x++){
       const dx=max(0,abs(X-(x*8+4))-4)
       if(dx*dx+dy*dy>best)continue
       const tile=tiles.get(x+1024*y)
       if(!tile)continue
       for(const j of tile){
         const d=(X-pos[j])**2+(Y-pos[j+1])**2+(Z-pos[j+2])**2
         if(d<best||d===best&&j<near){best=d;near=j}
       }
     }
   }
   return near
 }
}
function fitSurface(rows,xyz,target,field,sym){
 const {pos,normal,use}=target,{nodes,radius}=field
 const nearest=nearestPoint(pos,use)
 const A=Float64Array.from([1,0,0,0,1,0,0,0,1])
 const T=Float64Array.from([0,-2,5])
 const free=[]
 const index=nodes.map(([x,y,z],j)=>{
   if(sym&&x<0){
     const mate=nodes.findIndex(p=>p[0]===-x&&p[1]===y&&p[2]===z)
     if(mate>=0&&mate<j)return mate
   }
   free.push(j)
   return j
 })
 const map=index.map(k=>7+free.indexOf(k))
 const n=7+free.length
 const weights=new Float64Array(n),H=new Float64Array(n*n),rhs=new Float64Array(n)
 const J=new Float64Array(n),res=[]
 for(let it=0;it<13;it++){
   const local=it>=7,m=local?n:7
   H.fill(0);rhs.fill(0)
   let num=0,sum=0,sq=0
   for(let row of rows){
      const {i,basis}=row
      let a=xyz[i],b=xyz[i+1],c=xyz[i+2]
      if(local)for(const [k,w] of basis)c+=w*weights[map[k]]
      const x=A[0]*a+A[1]*b+A[2]*c
      const y=A[3]*a+A[4]*b+A[5]*c
      const z=A[6]*a+A[7]*b+A[8]*c
      const X=x+T[0],Y=y+T[1],Z=z+T[2]
      if(!Number.isFinite(X+Y+Z))return null
      const near=nearest(X,Y,Z,it<3?25:14)
      if(near===-1)continue
      const p=normal[near],q=normal[near+1],r=normal[near+2]
      const err=p*(pos[near]-X)+q*(pos[near+1]-Y)+r*(pos[near+2]-Z)
      const w=row.importance/sqrt(1+err*err/(it<4?16:5.76))
      sum+=w;sq+=w*err*err;num++
      J.fill(0)
      J[0]=p;J[1]=q;J[2]=r
      J[3]=(y*r-z*q)/60;J[4]=(z*p-x*r)/60;J[5]=(x*q-y*p)/60
      J[6]=(x*p+y*q+z*r)/60
      if(local){
        const dz=p*A[2]+q*A[5]+r*A[8]
        for(const [k,g]of basis)J[map[k]]+=dz*g
      }
      for(let j=0;j<m;j++)if(J[j]){
        const f=w*J[j]
        rhs[j]+=f*err
        for(let k=0;k<=j;k++)H[j*m+k]+=f*J[k]
      }
   }
   if(num<.75*rows.length||sum<.28*rows.length)return null
   res.push(sqrt(sq/sum))
   const reg=[2,2,2,6,6,5,9]
   for(let j=0;j<m;j++){
     if(j<7)H[j*m+j]+=reg[j]
     else{
       const size=radius[free[j-7]]
       const penalty=size>=30?1.7:size>=20?1.05:size>=15?1.35:2.2
       H[j*m+j]+=penalty+.6
       rhs[j]-=penalty*weights[j]
     }
   }
   const step=solveSPD(H,rhs,m)
   if(!step.every(Number.isFinite))return null
   const rate=it<3?.9:.78
   for(let k=0;k<3;k++)T[k]+=clamp(step[k],-5,5)*rate
   const rad=k=>clamp(step[k]*rate/60,-.09,.09)
   update(A,rad(3),rad(4),rad(5),exp(clamp(step[6]*rate/60,-.048,.048)))
   for(let j=7;j<m;j++)weights[j]+=clamp(step[j],-3,3)*rate
 }
 const scale=hypot(A[0],A[1],A[2])
 if(A[8]<.69||scale>1.32||scale<.74||abs(T[2])>28||res.at(-1)>res[7])return null
 return {index,coeff:map.map(k=>weights[k]),before:res[7],after:res.at(-1),scale}
}

// X and Y already encode user-facing controls and outline corrections.
// Constrain only the new depth field. A node budget alone is insufficient
// where two overlapping kernels reinforce each other between the nodes.
function restrictDepth(field,base,fit,alpha,sites,iterations=6){
 const {nodes,radius}=field, {index,coeff}=fit
 const n=nodes.length,delta=new Float64Array(n)
 for(let j=0;j<n;j++)delta[index[j]]=coeff[j]*alpha
 const constraints=[]
 for(const [x,y,z] of nodes.concat(sites)){
   const basis=new Float64Array(4*n),at=new Float64Array(12)
   const active=[]
   for(let k=0;k<n;k++){
     const c=nodes[k],dx=x-c[0],dy=y-c[1],dz=z-c[2]
     const t=-1/(radius[k]*radius[k]),v=.5*t*(dx*dx+dy*dy+dz*dz)
     if(v< -12)continue
     const g=exp(v),b=4*index[k]
     if(!basis[b])active.push(b)
     basis[b]+=g;basis[b+1]+=g*t*dx;basis[b+2]+=g*t*dy;basis[b+3]+=g*t*dz
     for(let l=0;l<3;l++){
       const w=(base[k]?.[l]||0)*g
       at[4*l]+=w;at[4*l+1]+=w*t*dx;at[4*l+2]+=w*t*dy;at[4*l+3]+=w*t*dz
     }
   }
   // The first two displacement components stay fixed. A prior near
   // its own limit may only keep or reduce its previous local maximum.
   const limit=sqrt(max(at[8]**2,5.199**2-at[0]**2-at[4]**2))
   const grad2=max(at[9]**2+at[10]**2+at[11]**2,
     .30995**2-at[1]**2-at[2]**2-at[3]**2-at[5]**2-at[6]**2-at[7]**2)
   constraints.push({basis,active,at,limit,grad2})
 }
 let scale=1
 for(let pass=0;pass<=iterations;pass++){
   const last=pass===iterations
   let changed=false
   for(let j=0;j<constraints.length;j++){
     const {basis:h,active,at:v,limit,grad2}=constraints[pass&1?constraints.length-1-j:j]
     let d=0,a=0,b=0,c=0
     for(const k of active){
       const q=delta[k/4]
       d+=q*h[k];a+=q*h[k+1];b+=q*h[k+2];c+=q*h[k+3]
     }
     const z=d+v[8],X=a+v[9],Y=b+v[10],Z=c+v[11]
     if(abs(z)>limit+1e-8){
       if(last)scale=min(scale,((z>0?limit:-limit)-v[8])/d)
       else{
         let norm=0
         for(const k of active)norm+=h[k]*h[k]
         const r=(z-clamp(z,-limit,limit))/max(1e-8,norm)
         for(const k of active)delta[k/4]-=r*h[k]
       }
       changed=true
     }
     const mag2=X*X+Y*Y+Z*Z
     if(mag2>grad2+1e-9){
       if(last){
         const A=a*a+b*b+c*c,B=a*v[9]+b*v[10]+c*v[11]
         const C=v[9]**2+v[10]**2+v[11]**2-grad2
         if(A>0)scale=min(scale,(sqrt(max(0,B*B-A*C))-B)/A)
       }else{
         let norm=0
         for(const k of active)norm+=(X*h[k+1]+Y*h[k+2]+Z*h[k+3])**2
         const r=(mag2-sqrt(grad2*mag2))/max(1e-9,norm)
         for(const k of active)delta[k/4]-=r*(X*h[k+1]+Y*h[k+2]+Z*h[k+3])
       }
       changed=true
     }
   }
   if(!changed)break
 }
 if(!(scale>.005))return null
 const result=nodes.map((_,j)=>{
    const [x,y,z]=base[j]||[0,0,0]
    return [x,y,+(z+delta[index[j]]*scale).toFixed(6)]
 })
 return {nodes,radius,coeff:result}
}

// Retain the XY silhouette, including artist corrections. Modify the Z
// component of the shared 3D field only, then impose the same displacement
// and strain limits as manual and multi-view fits.
export function supportDepth({ref,shape,confidence,rest,vertices,field,warp,asymmetry=false,gain=1}){
 if(!ref||!rest||rest.length!==vertices?.length||!shape||shape.length<48||!Number.isFinite(confidence))return null
 for(let k=0;k<48;k++)if(!Number.isFinite(shape[k])||abs(shape[k])>16)return null
 const weight=supportWeight(ref.population,shape)
 const alpha=weight*clamp(gain)*smooth(.25,.85,confidence)
 if(!(alpha>.015))return null
 const tgt=surface(ref,shape)
 if(tgt.use.length<150)return null
 const {rows}=supports(rest,field)
 if(rows.length<250)return null
 const fit=fitSurface(rows,vertices,tgt,field,!asymmetry)
 if(!fit||fit.before>5)return null
 const {nodes}=field
 const base=warp?.coeff||[]
 if(base.length>nodes.length||base.some((v,j)=>v.length!==3||!v.every(Number.isFinite)
    ||warp.radius[j]!==field.radius[j]||nodes[j].some((x,k)=>x!==warp.nodes[j][k])))return null
 const sites=[]
 for(let h=0;h<rows.length;h+=5)sites.push(Array.from(rest.subarray(rows[h].i,rows[h].i+3)))
 const next=restrictDepth(field,base,fit,alpha,sites)
 if(!next)return null
 return {warp:next,weight:alpha,before:fit.before,after:fit.after,scale:fit.scale,n:rows.length}
}
