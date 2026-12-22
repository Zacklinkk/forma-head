// Compact GNM v4 observation model. No vertex or pose indices are shared
// between this reference and the editable Forma skin. Shape is common to
// the views. Camera and expression coefficients belong to each photo.
import {solveSPD} from '../lib/positive-system.js'
import {clamp,smooth} from '../rig.js'
const {abs,sin,cos,hypot,sqrt,max,min,exp,log}=Math
const points=663, xyz=3*points
function i16(b64,n){
  const bytes=atob(b64)
  if(bytes.length!==2*n)throw Error('GNM 形状向量长度错误')
  return Int16Array.from({length:n},(_,i)=>bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8))
}
export function readBasis(doc){
  const {shape,expression,units,edges}=doc,rank=shape+expression
  if(doc.format!==1||rank!==76||units.length!==rank)throw Error('GNM 模型版本不匹配')
  const raw=i16(doc.B,xyz*rank),modes=new Float32Array(xyz*rank)
  const mean=Float32Array.from(i16(doc.p,xyz),v=>v*.01)
  for(let j=0;j<rank;j++)for(let i=0;i<xyz;i++)modes[i*rank+j]=raw[j*xyz+i]*units[j]
  return {shape,expression,mean,modes,edges,rank}
}

function initialize(im){
  const {mat:M,glr:g,w,h}=im
  if(!M||!g||g.length!==points||im.synthetic||im.profile)return null
  const pts=im.original||im.points
  if(pts?.length!==478)return null
  const a=pts[468],b=pts[473],gap=hypot(a[0]-b[0],a[1]-b[1])
  if(gap<21||!Number.isFinite(gap))return null
  // Use the matrix only to initialize pose. A crop changes the detector's
  // apparent distance. Do not treat its Z component as calibrated depth.
  const yaw=Math.atan2(M[8],M[10]),pitch=-Math.asin(clamp(M[9],-.9,.9)),roll=Math.atan2(b[1]-a[1],b[0]-a[0])
  if(abs(yaw)>1.18)return null
  const scale=gap/(62*max(.51,cos(yaw)))
  const x=.5*(a[0]+b[0]),y=.5*(a[1]+b[1])
  const D=clamp(im.distance||880,350,2400)
  // A second detector may lock onto a neighbour. Refuse grossly inconsistent
  // crops before the robust optimizer sees the observations.
  if(hypot(g[1][0]-pts[1][0],g[1][1]-pts[1][1])>gap*.44)return null
  const obs=new Float64Array(xyz)
  let count=0
  for(let i=0;i<points;i++){
    const [u,v,s]=g[i]
    if(u<1||v<1||u>=w-1||v>=h-1||!Number.isFinite(u+v+s)||s<=0)continue
    const j=3*i
    obs[j]=(u-x)/scale
    obs[j+1]=(v-y)/scale
    obs[j+2]=s/scale
    count++
  }
  if(count<240)return null
  const start=[0,0,0,roll,yaw,clamp(pitch,-.69,.69)]
  return {image:im,scale,x,y,D,obs,start,count}
}

// Derivatives for position, log magnification and three angles plus a
// common shape basis and view-local expression basis. A robust residual
// and the regressor's crop-space variances both affect the normal matrix.
function accumulate(basis,view,state,A,B,step,final){
  const {shape,mean,modes,rank}=basis
  const {D,obs,start,offset}=view
  const col=offset+basis.expression
  const p=state.subarray(col,col+6)
  const [tx,ty,m,r,yaw,pitch]=p,ca=cos(yaw),sa=sin(yaw),cb=cos(pitch),sb=sin(pitch)
  const ax=exp(m)*cos(r),ay=exp(m)*sin(r)
  const n=state.length,k=rank+6
  const rows=Int32Array.from({length:k},(_,i)=>i<shape?i:offset+i-shape)
  const J=new Float64Array(k),K=new Float64Array(k)
  const result=final?new Float32Array(xyz):null
  let sum=0,error=0,inliers=0
  const cameraOnly=step===0
  for(let i=0;i<xyz;i+=3){
    const sigma=obs[i+2]
    if(!sigma)continue
    let x=mean[i],y=mean[i+1],z=mean[i+2]
    const b=i*rank
    if(!cameraOnly)for(let j=0;j<rank;j++){
      const v=state[rows[j]]
      x+=v*modes[b+j];y+=v*modes[b+j+rank];z+=v*modes[b+j+2*rank]
    }
    const X=x*ca+z*sa,L=-x*sa+z*ca,Y=-y*cb+L*sb,W=y*sb+L*cb
    const f=D/(D-W),u=f*(ax*X-ay*Y),v=f*(ay*X+ax*Y)
    const du=obs[i]-tx-u,dv=obs[i+1]-ty-v,err=du*du+dv*dv
    const noise=1.21+sigma*sigma,robust=step<2?8:2.9
    const w=1/(noise*sqrt(1+err/(robust*robust*noise)))
    sum+=w;error+=w*err
    if(err<9*noise)inliers++
    if(final){
      result[i]=tx+u;result[i+1]=ty+v;result[i+2]=sqrt(err)
      continue
    }
    const ux=f*ax,uy=-f*ay,uz=u/(D-W),vx=f*ay,vy=ux,vz=v/(D-W)
    const ul=sb*uy+cb*uz,vl=sb*vy+cb*vz
    J[rank]=1;K[rank+1]=1
    J[rank+2]=u;K[rank+2]=v
    J[rank+3]=-v;K[rank+3]=u
    J[rank+4]=ux*L-ul*X;K[rank+4]=vx*L-vl*X
    J[rank+5]=uy*W-uz*Y;K[rank+5]=vy*W-vz*Y
    if(!cameraOnly){
      const dx=ca*ux-sa*ul,dy=-cb*uy+sb*uz,dz=sa*ux+ca*ul
      const ex=ca*vx-sa*vl,ey=-cb*vy+sb*vz,ez=sa*vx+ca*vl
      for(let j=0;j<rank;j++){
        const a=modes[b+j],b1=modes[b+j+rank],c=modes[b+j+2*rank]
        J[j]=dx*a+dy*b1+dz*c
        K[j]=ex*a+ey*b1+ez*c
      }
    }
    for(let j=cameraOnly?rank:0;j<k;j++){
      const index=rows[j],l=index*n,dx=w*J[j],dy=w*K[j]
      B[index]+=dx*du+dy*dv
      for(let t=cameraOnly?rank:0;t<=j;t++)A[l+rows[t]]+=dx*J[t]+dy*K[t]
    }
  }
  if(final){
    view.projected=result
    view.error=sqrt(error/max(.001,sum))
    view.ratio=inliers/view.count
    view.camera=Array.from(p)
    view.confidence=smooth(.48,.86,view.ratio)*smooth(5.4,2.35,view.error)
    return
  }
  const prior=[.14,.14,68,102,51,48]
  for(let i=0;i<6;i++){
    const j=col+i
    A[j*n+j]+=prior[i]
    B[j]-=prior[i]*(p[i]-start[i])
  }
}
export function fitBasis(basis,images){
  const views=images.map(initialize).filter(Boolean)
  if(!views.length)return null
  const {shape,expression}=basis
  const stride=expression+6,n=shape+stride*views.length
  const state=new Float64Array(n)
  const A=new Float64Array(n*n),B=new Float64Array(n)
  for(let j=0;j<views.length;j++){
    const v=views[j]
    v.offset=shape+j*stride
    state.set(v.start,v.offset+expression)
  }
  for(let step=0;step<7;step++){
    A.fill(0);B.fill(0)
    for(const v of views)accumulate(basis,v,state,A,B,step,false)
    for(let j=0;j<n;j++){
      const camera=j>=shape&&(j-shape)%stride>=expression
      const penalty=camera?0:j<shape?6.4:3.5
      A[j*n+j]+=penalty+.0001
      B[j]-=penalty*state[j]
    }
    const d=solveSPD(A,B,n)
    let norm=0
    for(let j=0;j<n;j++){
      const local=j<shape?-1:(j-shape)%stride-expression
      const limit=local<0?1.7:local<2?12:.23
      const bound=local<0?3.6:local<2?46:local===2?.52:3.21
      state[j]=clamp(state[j]+clamp(d[j],-limit,limit),-bound,bound)
      norm+=d[j]*d[j]
    }
    if(step>=3&&norm<.00002)break
  }
  if(!state.every(Number.isFinite))return null
  for(const v of views){
    accumulate(basis,v,state,A,B,8,true)
    v.motion=state.slice(v.offset,v.offset+expression)
  }
  const shapeWeights=state.slice(0,shape)
  return {views,shape:shapeWeights}
}

// Spatial interpolation, never a point-number lookup across detectors.
// A high-sigma GLR landmark reduces local influence even when the fitted
// 3D surface agrees with it. A point on the image border has zero weight.
export function transferUncertainty(view){
  const g=view.image.glr,P=view.image.original||view.image.points
  const out=new Float32Array(P.length)
  for(let j=0;j<P.length;j++){
    const [x,y]=P[j]
    let q=0,sum=0
    for(let k=0;k<points;k++){
      const [u,v,s]=g[k]
      if(!view.obs[3*k+2])continue
      const d=((x-u)**2+(y-v)**2)/(view.scale*view.scale)
      if(d>196)continue
      const w=1/((9+d)*(9+d))
      const a=s/view.scale
      sum+=w;q+=w*(a*a+.38*view.projected[3*k+2]**2)
    }
    if(sum>0)out[j]=sqrt(q/sum)
  }
  return out
}

// Re-express GLR coordinates in the fitted camera frame. Both coordinate
// fields have the same ordering as the GNM v4 observation basis. Pose and
// motion remain separate so an open jaw need not be learned as a long chin.
export function referenceFeatures(basis,fit,view){
  const [tx,ty,m,r,yaw,pitch]=view.camera
  const ca=cos(yaw),sa=sin(yaw),cb=cos(pitch),sb=sin(pitch)
  const c=cos(r)*exp(-m),s=sin(r)*exp(-m),{obs,projected,D}=view
  const detail=new Float32Array(2*points),aligned=new Float32Array(2*points)
  for(let j=0;j<points;j++){
    const i=3*j
    if(!obs[i+2])continue
    const dx=obs[i]-tx,dy=obs[i+1]-ty
    const x=basis.mean[i],y=basis.mean[i+1],z=basis.mean[i+2]
    const q=z*ca-x*sa,k=D/(D-q*cb-y*sb)
    const fx=obs[i]-projected[i],fy=obs[i+1]-projected[i+1]
    const w=1/sqrt(1+.084*obs[i+2]**2+.038*projected[i+2]**2)
    aligned[j*2]=w*(dx*c+dy*s-k*(x*ca+z*sa))
    aligned[j*2+1]=w*(dy*c-dx*s-k*(q*sb-y*cb))
    detail[j*2]=w*(fx*c+fy*s)
    detail[j*2+1]=w*(fy*c-fx*s)
  }
  return {head:[...fit.shape,...view.motion],aligned,detail,pose:[yaw,pitch,m,yaw*yaw,pitch*pitch,yaw*pitch]}
}
