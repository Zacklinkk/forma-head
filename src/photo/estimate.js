// Single RGB image -> editable rig controls + a regularized 3D field.
// The serialized object contains a low-rank operator, not a bank of faces.
const {abs,round,floor,max,min,sqrt,exp,atan2,sin,cos}=Math
const readCache=new WeakMap(),calculated=new WeakMap()
function unpack(m){
 let q=readCache.get(m)
 if(q)return q
 const decode=data=>{
   const b=atob(data),w=new Int16Array(b.length/2)
   for(let i=0,j=0;i<w.length;i++,j+=2)w[i]=b.charCodeAt(j)|(b.charCodeAt(j+1)<<8)
   return w
 }
 if(m.code!=='forma.input.v1'||m.rank<1||m.rank>192)throw Error('单图模型格式不兼容')
 q={U:decode(m.U),V:decode(m.V)}
 if(q.V.length!==m.rank*m.bias.length)throw Error('单图模型长度不匹配')
 readCache.set(m,q)
 return q
}
function fold(t,l,d){
 if(l===1)return 0
 while(t<0||t>=l)t=t<0?-t-d:2*l-t-2+d
 return t
}
function gaussian(sigma){
 const r=(round(sigma*8+1)|1)>>1
 const g=Float64Array.from({length:2*r+1},(_,i)=>exp(-.5*((i-r)/sigma)**2))
 let t=0
 for(let v of g)t+=v
 for(let i=0;i<g.length;i++)g[i]/=t
 return g
}
function blur(p,w,h,sigma){
 const g=gaussian(sigma),r=g.length>>1
 const out=new Float32Array(p.length),work=new Float32Array(p.length)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let s=0
    for(let k=0;k<g.length;k++)s+=p[y*w+fold(x+k-r,w,0)]*g[k]
    work[y*w+x]=s
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let s=0
    for(let k=0;k<g.length;k++)s+=work[fold(y+k-r,h,0)*w+x]*g[k]
    out[y*w+x]=s
 }
 return out
}
// Evaluate only touched pixels of the separable Gaussian. Match reflective
// boundaries and the quantization of the four bilinear weights used in training.
function sampler(gray,w,h,sigma){
 const g=gaussian(max(.37,sigma)),r=g.length>>1
 // Convolve the two 1D fractional offsets into the kernel once.
 // This shares every interior pixel across the four bilinear neighbours.
 const memo=new Map(),L=g.length
 const phases=Array.from({length:32},(_,t)=>{
    const h=new Float64Array(L+1),q=t/32
    for(let i=0;i<L;i++){h[i]+=g[i]*(1-q);h[i+1]+=g[i]*q}
    return h
 })
 function at(x,y){
    if(x<0||x>=w)x=fold(x,w,1)
    if(y<0||y>=h)y=fold(y,h,1)
    const idx=y*w+x
    const cached=memo.get(idx)
    if(cached!==undefined)return cached
    let sum=0
    const inner=x>=r&&x+r<w
    for(let i=0;i<g.length;i++){
       let tmp=0
       const off=w*fold(y+i-r,h,0)
       if(inner)for(let j=0;j<g.length;j++)tmp+=gray[off+x+j-r]*g[j]
       else for(let j=0;j<g.length;j++)tmp+=gray[off+fold(x+j-r,w,0)]*g[j]
       sum+=g[i]*tmp
    }
    memo.set(idx,sum)
    return sum
 }
 return (x,y)=>{
   x=round(x*32)/32;y=round(y*32)/32
   const a=floor(x),b=floor(y),f=x-a,t=y-b
   if(a>=r&&b>=r&&a+1+r<w&&b+1+r<h){
     const U=phases[f*32],V=phases[t*32]
     let sum=0,p=(b-r)*w+a-r
     for(let j=0;j<=L;j++,p+=w){
        let row=0
        for(let i=0;i<=L;i++)row+=gray[p+i]*U[i]
        sum+=row*V[j]
     }
     return sum
   }
   return (at(a,b)*(1-f)+at(a+1,b)*f)*(1-t)+(at(a,b+1)*(1-f)+at(a+1,b+1)*f)*t
 }
}
function normalize(p,offset){
 let sum=0,square=0
 for(const x of p){sum+=x;square+=x*x}
 const mu=sum/p.length,sd=sqrt(max(0,square/p.length-mu*mu))
 const den=offset?sd+offset:max(6,sd)
 for(let j=0;j<p.length;j++)p[j]=(p[j]-mu)/den
 return p
}
export function measurements(m,im){
 const rgb=im.rgba||im.plane?.rgb
 const {w,h,mat:R}=im
 const P=im.original?.length===478?im.original:im.points
 if(!R||P?.length!==478||!rgb||rgb.length!==4*w*h)return
 const n=468
 let x=0,y=0,z=0
 for(let i=0;i<n;i++){x+=P[i][0];y+=P[i][1];z+=P[i][2]}
 x/=n;y/=n;z/=n
 let d=0
 for(let i=0;i<n;i++)d+=(P[i][0]-x)**2+(P[i][1]-y)**2+(P[i][2]-z)**2
 d=sqrt(d/n)
 if(!Number.isFinite(d)||d<6||d>max(w,h)*.86)return
 const t=atan2(R[1],R[0]),c=cos(t),s=sin(t),u=R[8],v=R[9]
 const xyz=new Float64Array(3*n),xy=new Float64Array(2*n)
 for(let i=0;i<n;i++){
    const a=(P[i][0]-x)/d,b=(y-P[i][1])/d,j=(z-P[i][2])/d
    xy[2*i]=c*a+s*b;xy[2*i+1]=c*b-s*a
    for(let k=0;k<3;k++)xyz[3*i+k]=a*R[4*k]+b*R[4*k+1]+j*R[4*k+2]
 }
 const nuisance=[u,v,u*u,u*v,v*v,u*u*u,v*v*v,u*u*v,u*v*v,t,t*u,t*v]
 const gray=new Uint8Array(w*h)
 for(let i=0,j=0;i<gray.length;i++,j+=4)
    gray[i]=(rgb[j]*9798+rgb[j+1]*19235+rgb[j+2]*3735+16384)>>15
 const light=new Float32Array(729),local=[],flow=[]
 const wide=sampler(gray,w,h,d*.045)
 for(let i=0;i<27;i++)for(let j=0;j<27;j++){
   const a=-1.4+2.8*j/26,b=-1.4+3*i/26
   light[27*i+j]=wide(x+(a*c+b*s)*d,y+(b*c-a*s)*d)
 }
 normalize(light,0)
 const smooth=blur(light,27,27,2)
 const band=light.map((q,j)=>q-smooth[j])
 if(m.forms.includes('flow')||m.detail?.forms.includes('flow')){
    for(let i=0;i<27;i++)for(let j=0;j<27;j++){
      const k=27*i+j
      const a=(band[i===26?k:k+27]-band[i===0?k:k-27])/(i===0||i===26?1:2)
      const b=(band[j===26?k:k+1]-band[j===0?k:k-1])/(j===0||j===26?1:2)
      const l=sqrt(a*a+b*b+.06)
      flow.push(a/l,b/l)
    }
 }
 const small=sampler(gray,w,h,d*.035)
 const patch=new Float32Array(49)
 for(const id of m.indices){
    const [cx,cy]=P[id]
    for(let i=0;i<7;i++)for(let j=0;j<7;j++){
       const a=(j-3)*.34/3,b=(i-3)*.34/3
       patch[7*i+j]=small(cx+(a*c+b*s)*d,cy+(b*c-a*s)*d)
    }
    local.push(...normalize(patch,6))
 }
 const both=(m.forms.includes('both')||m.detail?.forms.includes('both'))?[...xyz,...xy]:undefined
 return {xyz,xy,both,z:xyz.filter((_,i)=>i%3===2),nuisance,local,light,band,flow}
}
function decodePose(m,X){
 const {U,V}=unpack(m),d=m.rank,b=new Float64Array(d)
 let j=0
 for(const k of m.forms)for(const x of X[k]){
    for(let i=0;i<d;i++)b[i]+=x*U[j++]
 }
 if(j!==U.length)throw Error('单图特征数量不匹配')
 for(let i=0;i<d;i++)b[i]*=m.scale[i]
 j=0
 return m.bias.map(a=>{
    for(let i=0;i<d;i++)a+=b[i]*V[j++]
    return a
 })
}
// A continuous reliability estimate. Compare local contrast with the
// variation supported by the light-calibration data. Texture, shadow and
// occlusion typically increase the orthogonal residual. The input value
// is computed from the very same single photo, never its filename.
const projections=new WeakMap()
export function lightingSupport(m,X){
 const doc=m.support
 if(!doc||!m.detail)return 0
 if(!projections.has(doc)){
    const bytes=atob(doc.axes)
    const P=new Int16Array(bytes.length/2)
    for(let i=0;i<P.length;i++)P[i]=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8)
    if(P.length!==doc.center.length*doc.rank)throw Error('局部特征维度不匹配')
    projections.set(doc,P)
 }
 const P=projections.get(doc),A=new Float64Array(doc.rank)
 const x=X[doc.channel]
 let n=0,q=0
 for(let j=0;j<x.length;j++){
   const t=x[j]-doc.center[j]
   q+=t*t
   for(let l=0;l<A.length;l++)A[l]+=t*P[n++]
 }
 for(const y of A)q-=(y/30000)**2
 const distance=sqrt(max(0,q/x.length))
 const a=min(1,max(0,(distance-doc.low)/doc.span))
 return 1-a*a*(3-2*a)
}
export function regress(m,X){
 const a=lightingSupport(m,X)
 if(a>=1)return decodePose(m.detail,X)
 const primary=decodePose(m,X)
 if(a<=0)return primary
 const detail=decodePose(m.detail,X)
 return primary.map((v,i)=>v+a*(detail[i]-v))
}
// Shared with the held-out test of the installed, quantized operator.
// A smaller control error need not improve the final surface. Apply a
// partial residual and leave the visible dimensions to the projection fit.
export function adjustEstimate(keys,y,reference){
 if(!reference?.operator||!(reference.confidence>=.18))return y
 const row={...reference.features,base:y.slice(0,keys.length+1)}
 const delta=regress(reference.operator,row)
 if(delta.length!==keys.length+1||!delta.every(Number.isFinite))return y
 for(let j=0;j<delta.length;j++){
   const key=keys[j]
   const trust=j===keys.length?1:/^(bridge|tip|lipDepth|mentalPad|eyeDepth|chinOut)$/.test(key)?.68:.42
   y[j]+=max(-.42,min(.42,delta[j]))*reference.confidence*trust
 }
 return y
}

export function estimate(m,im){
 if(!m||!im||im.profile||im.synthetic||im.excluded?.strokes?.length)return null
 const old=calculated.get(im)
 if(old&&old.map===m&&old.reference===im.gnmGuide)return old.data
 const x=measurements(m,im)
 if(!x)return null
 const y=regress(m,x)
 if(!y.every(Number.isFinite))return null
 const reference=im.gnmGuide
 adjustEstimate(m.keys,y,reference)
 // The public estimator also predicts the source rig preset. Remove this
 // scalar before indexing the editable surface field.
 const styleMix=m.styleIndex===m.keys.length?y.splice(m.styleIndex,1)[0]:undefined
 const nk=m.keys.length,values={},coeff=[]
 let clipped=0
 for(let i=0;i<nk;i++){
    const q=min(m.hi[i],max(m.lo[i],y[i]))
    clipped+=((q-y[i])/(m.hi[i]-m.lo[i]))**2
    values[m.keys[i]]=q
 }
 for(const k of m.keys)if(k.endsWith('Bias')){
   const h=1-abs(values[k.slice(0,-4)]||0)
   values[k]=min(h,max(-h,values[k]))
 }
 for(let i=nk;i<y.length;i+=3)coeff.push(y.slice(i,i+3).map(x=>min(3,max(-3,x))))
 const data={values,styleMix,warp:{coeff,nodes:m.nodes,radius:m.radius},overflow:sqrt(clipped/nk)}
 calculated.set(im,{map:m,data,reference})
 return data
}
