import {preserveSurface} from './lib/triangle-care.js'
import {registration}from './lib/registration.js'
import {earArea}from './lib/ear-area.js'
import {pinna}from './lib/auricular.js'
import {advectNeck,neckWeight}from './lib/cervical.js'
import {neckRig,throatKeys}from './lib/larynx.js'
import {lipCorners}from './lib/talk-contact.js'
import {trimKeys,sideValue,canthalKeys,vaultKeys,auricleKeys,orbitKeys,noseKeys,lipKeys,borderKeys,dentalKeys,broad,broadControls,jawDepth,pairs} from './cranial.js'
// Shared, deterministic geometry kernel. Scene axes +X screen right, +Y superior, +Z anterior.
export const pi = Math.PI, rad = pi / 180, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t
export function smooth(a,b,x){let f=clamp((x-a)/(b-a));return f*f*(3-2*f)}
export function seeded(n=16){return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0; return n/4294967296}}
const F=Float32Array
export function decodeData(buf){
 const len=new DataView(buf).getUint32(0,true), {head,arrays}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len))),out={head}
 const types={u1:Uint8Array,u2:Uint16Array,i2:Int16Array,u4:Uint32Array,i4:Int32Array,i1:Int8Array,f4:Float32Array}
 for(let [key,[start,type,N]] of Object.entries(arrays)){
   let a=new types[type](buf,start+4+len,N);out[key]=a
   if(key==='F'||key.endsWith('I')){for(let i=1;i<a.length;i++)a[i]+=a[i-1]}
 }
 return out
}
export async function asset(key){
 if (globalThis.FORMA_ASSETS?.[key]) {
   const bytes=atob(globalThis.FORMA_ASSETS[key]),b=new Uint8Array(bytes.length)
   for(let i=0;i<b.length;i++)b[i]=bytes.charCodeAt(i)
   return b.buffer
 }
 const r=await fetch('./assets/'+key)
 if(!r.ok)throw Error(key+' · '+r.status)
 return r.arrayBuffer()
}
export async function getData(key){
 let b=await asset(key+'.bin')
 if(new Uint8Array(b)[0]===31)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return decodeData(b)
}
export class Volume {
 constructor({B,W,head:m}){
  this.layout=W
  this.m=m;this.keys=m.keys;this.n=m.dims[0]*m.dims[1]*m.dims[2]*3;this.data=B;this.def=new F(this.n);this.active=false
 }
 solve(ctrl){
   let {data:b,n,def,keys}=this, factors={orbit:0.82,spacing:1.24,chin:1.16,malar:1.04}
   this.character=registration(ctrl.character)
   this.body=this.layout?clamp(ctrl.feminine||0):0
   this.neckBody=(!this.body&&this.layout)?clamp(ctrl.photoFeminine||0):0
   this.active=false;def.fill(0)
   const broadC=broadControls(ctrl)
   this.posterior=Object.values(broadC).some(x=>x!==0)?broadC:null
   this.asym=keys.some(k=>!!ctrl[k+'Bias'])
   if(this.asym){this.other??=new F(n);this.other.fill(0)}
   for(let i=0;i<keys.length;i++){
     let k=keys[i],w=(ctrl[k]||0)*(factors[k]||1)*this.m.scale
     let bias=(ctrl[k+'Bias']||0)*(factors[k]||1)*this.m.scale
     if(!w&&!bias)continue
     this.active=true
     if(this.asym){
      for(let j=0,t=i*n;j<n;j++){
       def[j]+=(w+bias)*b[t+j]
       this.other[j]+=(w-bias)*b[t+j]
      }
     }else for(let j=0,t=i*n;j<n;j++)def[j]+=w*b[t+j]
   }
 }
 // Shared trilinear evaluation in a reflected half-space, including jaw pivot and eye centres.
 add(x,y,z,o,j=0){
   if(this.body||this.neckBody){
    const bodyAmt=this.body||(this.neckBody*smooth(-82,-122,y))
    if(bodyAmt>1e-4){
    // Carry the narrow shoulders below the collar into the whole bust.
    // Skin, cotton and the contact surface all query this displacement.
    if(y< -130&&this.body){
       const shoulder=this.body*smooth(130,227,-y)
       o[j]-=.097*shoulder*x
       o[j+2]-=.144*shoulder*(z+94)
    }
    let {off,dims:d,step}=this.m.body
    let u=Math.abs(x)/step,v=(y-off[1])/step,w=(z-off[2])/step
    if(u>=0&&u<d[0]-1&&v>=0&&v<d[1]-1&&w>=0&&w<d[2]-1){
     const i=u|0,l=v|0,k=w|0,sy=d[2]*3,sx=sy*d[1],t=i*sx+l*sy+3*k,D=this.layout
     u-=i;v-=l;w-=k
     for(let c=0;c<3;c++){
      const a=t+c,b=a+sx
      const val=mix(mix(mix(D[a],D[a+3],w),mix(D[a+sy],D[a+sy+3],w),v),mix(mix(D[b],D[b+3],w),mix(D[b+sy],D[b+sy+3],w),v),u)
      o[j+c]+=.01*bodyAmt*(c===0&&x<0?-val:val)
     }
    }}
   }
   if(this.character)this.character(x,y,z,o,j)
   if(this.posterior)broad(this.posterior,x,y,z,o,j)
   if(!this.active)return
   let {dims:d,off:a,step:h}=this.m
   let X=(Math.abs(x)-a[0])/h,Y=(y-a[1])/h,Z=(z-a[2])/h
   if(X<0||X>=d[0]-1||Y<0||Y>=d[1]-1||Z<0||Z>=d[2]-1||!this.active)return
   const i=X|0,l=Y|0,k=Z|0,sy=d[2]*3,sx=d[1]*sy,t=i*sx+l*sy+3*k,D=this.asym&&x<0?this.other:this.def
   X-=i;Y-=l;Z-=k
   for(let c=0;c<3;c++){
    let u=t+c,w=u+sx
    let v=mix(mix(mix(D[u],D[u+3],Z),mix(D[u+sy],D[u+sy+3],Z),Y),
            mix(mix(D[w],D[w+3],Z),mix(D[w+sy],D[w+sy+3],Z),Y),X)
    if(this.asym&&Math.abs(x)<8){
     const a=x<0?this.def:this.other
     let other=mix(mix(mix(a[u],a[u+3],Z),mix(a[u+sy],a[u+sy+3],Z),Y),
            mix(mix(a[w],a[w+3],Z),mix(a[w+sy],a[w+sy+3],Z),Y),X)
     v=mix(other,v,.5+.5*smooth(0,8,Math.abs(x)))
    }
    o[j+c]+=c===0&&x<0?-v:v
   }
 }
 point(x,y,z){let o=[x,y,z];this.add(x,y,z,o);return o}
}
function applyMorphs(rig,p,amounts,settings=null) {
 let {data,head}=rig
 for(let k in amounts){
   let w=amounts[k]*head.morphs[k]
   const bias=settings?.[k+'Bias']*head.morphs[k]||0
   if(!w&&!bias)continue
   const indices=data[k+'I'], d=data[k+'D']
   for(let i=0,h=0;i<indices.length;i++){
    let j=indices[i]*3,a=w
    if(bias){let x=rig.rest[j];a+=bias*Math.sign(x)*smooth(0.,10.,Math.abs(x))}
    p[j]+=a*d[h++];p[j+1]+=a*d[h++];p[j+2]+=a*d[h++]
   }
 }
}
export const tissueKeys=[...auricleKeys,...orbitKeys,...noseKeys,...lipKeys,...borderKeys,'malarPad','buccalPad','mentalPad','browPad','cheekFill','masseter','temple','ears','lips','lipSide','cornerLevel','lipCurve','eversion','lowerEversion','lipPeak','lipDepth','mouthWidth','philtrum','eyeSize','slant']
const earChannels=[...auricleKeys,'ears']
const deepKeys=['nasal','bridge','tip','alar','rotation','malar','zygoma','browBone','orbit','spacing','maxilla','mandible','jawDrop','chin','chinWidth','jawArc','chinOut','lowerFace','width']
export const shapeKeys=['feminine','photoFeminine',...throatKeys,...trimKeys,...deepKeys,...tissueKeys,...vaultKeys,...dentalKeys,'eyeDepth','irisSize']
export const actionKeys=['joyPull','lipRaise','eyeOpen','innerRaise','cheekRaise','openSoft','lowerCover','speechRise','blinkL','blinkR','smile','wide','round','part','bite','press','sneer','flare','squint','lookLift','raise','knit','larynx']
export function sculpt(p,brush,layer,ids) {
  const {center:[cx,cy,cz],radius:r,vec:[a,b,c],mirror}=brush
  const r2=r*r, sym=mirror&&Math.abs(cx)>2
  for(let i=0,j=0;i<p.length;i+=3,j++){
    if(layer!=='skin'&&(ids[j]<68||ids[j]>=116&&ids[j]<250))continue
    let x=p[i],y=p[i+1],z=p[i+2], flip=sym&&x*cx<0
    let q=((x-(flip?-cx:cx))**2+(y-cy)**2+(z-cz)**2)/r2
    if(q>1)continue
    let w=(1-q)**3*(1+2*q)*(layer==='skin'?1:ids[j]>=250?.83:.44)
    let atten=sym?smooth(0,Math.min(r*.4,Math.abs(cx)),Math.abs(x)):1
    p[i]+=w*a*(flip?-atten:atten);p[i+1]+=w*b;p[i+2]+=w*c
  }
}
export class Rig{
 constructor(data){
  let {P,F:indices,V,head}=data
  this.head=head;this.data=data;this.kind=head.mesh
  this.rest=F.from(P,x=>x*.01);if(this.kind==='skin')pinna(this.rest,data)
  this.shape=this.rest.slice();this.pos=this.rest.slice()
  this.laryngeal=neckRig(this)
  this.norm=new F(P.length); this.n=P.length/3
  this.conn= V ? Uint32Array.from(indices,i=>V[i]):new Uint32Array(indices)
  this.neck=new F(this.n);this.eyes=new F(this.n)
  this.jaw=F.from(data.jaw,x=>x/255)
  for(let i=0;i<this.n;i++){
   let x=Math.abs(this.rest[3*i]),y=this.rest[3*i+1],z=this.rest[3*i+2]
   // Transition follows the underside of the mandible. Shoulder girdle remains stationary.
   this.neck[i]=neckWeight(x,y,z)
   this.eyes[i]=smooth(28,14,Math.abs(x-32))*smooth(21,5,Math.abs(y))*smooth(-17,8,z)
  }
  this.scatter=V
  this.tris=new Uint32Array(indices)
  this.vertexOut=V?new F(3*V.length):this.pos;this.normalOut=V?new F(3*V.length):this.norm
  this.volume=null; this.settings={}
 }
 bind(vol,C,sculpts=[]){
   this.settings={...C};this.volume=vol;this.sculpted=!!sculpts.length
   const {rest:R,shape:S}=this
   S.set(R)
   this.scleras=[-1,1].map(sign=>{
    const c=vol.point(sign*31.62,-.04,15.7)
    c[2]+=sideValue(C,'eyeDepth',sign)*2.77
    return c
   })
   if(vol.active||vol.body||vol.neckBody||vol.posterior||vol.character||C.eyeDepth||C.eyeDepthBias){
    for(let i=0,j=0;i<R.length;i+=3,j++){
     let x=R[i],y=R[i+1],z=R[i+2];vol.add(x,y,z,S,i)
     // Keep the lid margin close to the same globe even as the surrounding orbital rim changes.
     let w=this.eyes[j]*.84
     if(w>0&&(this.kind==='skin'||this.data.ID[j]>67)){
      let [ex,ey,ez]=this.scleras[x>0?1:0]
      let shift=ex-31.62*Math.sign(x)
      S[i]=mix(S[i],x+shift,w*.74)
      S[i+1]=mix(S[i+1],y+ey+.04,w)
      S[i+2]=mix(S[i+2],z+ez-15.7,w)
     }
    }
   }
   let a={};for(let k of tissueKeys)a[k]=C[k]||0
   if(this.kind==='skin'&&earChannels.some(k=>a[k]||C[k+'Bias'])){
    const ears={}
    for(let k of earChannels){ears[k]=a[k];delete a[k]}
    applyMorphs(this,S,a,C)
    this.earArea??=earArea(this,earChannels)
    this.earArea.save(S)
    applyMorphs(this,S,ears,C)
    this.earTravel=this.earArea.guard(S)
   }else{
    applyMorphs(this,S,a,C)
    this.earTravel=null
   }
   if(this.kind==='oral'&&(C.incisors||C.toothDepth||C.biteDepth)){
     for(let j=0;j<this.n;j++){
      let i=j*3,off=jawDepth(C,R[i],R[i+1],R[i+2],this.data.ID[j])
      S[i+1]+=off[0];S[i+2]+=off[1]
     }
   }
   if(this.kind==='skin'){
    // Pre-compute all lid opening changes once; only their vertical component is
    // cancelled at blink, while the inner and outer corner displacements remain.
    this.opening??=new Float32Array(this.n);this.opening.fill(0.)
    this.changedLids=false
    for(const k of canthalKeys){
     if(!C[k]&&!C[k+'Bias'])continue
     const I=this.data[k+'I'],D=this.data[k+'D'],scale=this.head.morphs[k]
     if(!I)continue
     this.changedLids=true
     for(let i=0;i<I.length;i++){
      let j=I[i];this.opening[j]+=sideValue(C,k,Math.sign(R[j*3]))*scale*D[i*3+1]
     }
    }
   }
   this.laryngeal?.bind(C,S)
   for(const b of sculpts)sculpt(S,b,this.kind,this.data.ID)
   if(this.kind==='skin')this.repair=C.character?preserveSurface(this):null
   const pivot=vol.point(47.1,-18.2,-64.7)
   this.pivot=[0,pivot[1],pivot[2]]
   this.sclera=this.scleras[1]
 }
 followLids(surface){
  const {lidNodes:j,lidMix:w}=this.data
  if(!surface||!j)return
  // Transfer the motion of each dermal triangle to the muscle beneath it.
  // The deep orbit keeps its own deformation. Only the mobile rims are coupled.
  const p=surface.pos,r=surface.rest,out=this.pos
  for(let k=0;k<j.length;k+=4){
   const dest=j[k]*3,a=j[k+1]*3,b=j[k+2]*3,c=j[k+3]*3
   for(let u=0;u<3;u++){
    const shift=(p[a+u]-r[a+u])*w[k]+(p[b+u]-r[b+u])*w[k+1]+(p[c+u]-r[c+u])*w[k+2]
    out[dest+u]=mix(out[dest+u],this.rest[dest+u]+shift,w[k+3])
   }
  }
 }
 pose(A,inverse=null,skin=null,skipNormals=false){
  let {shape:S,pos:P,rest:R,jaw,neck,pivot}=this
  P.set(S)
  let action={}
  for(const k of actionKeys)action[k]=A[k]||0
  action.openSoft=clamp(A.jaw||0)
  if(this.kind!=='oral'){
    applyMorphs(this,P,action)
    // Eyelid gap changes cancel at closure. Corrective stays attached to the canthi.
    let bL=action.blinkL,bR=action.blinkR
    if((bL||bR)&&this.changedLids){
     const K=this.opening
     for(let i=0,j=0;i<K.length;i++,j+=3)if(K[i])P[j+1]-=K[i]*(R[j]>0?bL:bR)
    }
  }
  this.laryngeal?.animate(P,A,this.settings)
  let [_,py,pz]=pivot
  const open=clamp(A.jaw||0), theta=open*.285, sn=Math.sin(theta),cs=Math.cos(theta)-1
  const protrude=2.65*open*open,drop=.7*open,side=(A.jawSide||0)*3.2
  const tongue=A.tongue||0
  let shapeSkin=this.kind==='skin'
  if(open||side||tongue) for(let i=0,j=0;i<P.length;i+=3,j++){
   let w=jaw[j]
   if(w&&(open||side)){
    let y=P[i+1]-py,z=P[i+2]-pz
    P[i]+=side*w
    P[i+1]+=(cs*y-sn*z-drop)*w
    P[i+2]+=(sn*y+cs*z+protrude)*w
    if(shapeSkin&&w>.26&&open>0){
      let b=smooth(-94,-76,R[i+1])*smooth(-59,-72,R[i+1])*smooth(34,15,Math.abs(R[i]))*smooth(4,19,R[i+2])
      P[i+2]+=b*w*open*1.9
    }
   }
   if(tongue&&!shapeSkin&&this.data.ID[j]===61){
     let u=smooth(-25,2,R[i+2]);P[i+1]+=u*tongue*6;P[i+2]+=u*tongue*3.1
   }
  }
  lipCorners(this,P,A)
  if(inverse)advectNeck(P,R,neck,inverse,this.settings)
  if(shapeSkin&&this.sclera){
    // Enforce eyelid contact after all edits, including brushes. Slide over the spherical cap.
    const eyes=this.scleras
    for(let j=0;j<P.length;j+=3){
     if(R[j+2]<1||Math.abs(R[j+1])>21||Math.abs(Math.abs(R[j])-32)>23)continue
     const ctr=eyes[R[j]>0?1:0]
     const dx=P[j]-ctr[0],dy=P[j+1]-ctr[1]+.07,dz=P[j+2]-ctr[2]+12.27
     const inv=dx*dx/(12.46*12.46)+dy*dy/(12.02*12.02)+dz*dz/(12.27*12.27)
     if(inv<1.006&&inv>.03){
      const t=1.003/Math.sqrt(inv)-1
      P[j]+=dx*t;P[j+1]+=dy*t;P[j+2]+=dz*t
     }
    }
  }
  if(skin&&this.kind==='atlas')this.followLids(skin)
  if(!skipNormals)this.normals()
 }
 normals(){
  let p=this.pos,n=this.norm,q=this.conn
  n.fill(0)
  for(let i=0;i<q.length;i+=3){
   const a=q[i]*3,b=q[i+1]*3,c=q[i+2]*3
   const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2],x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2]
   let s=v*z-w*y,t=w*x-u*z,r=u*y-v*x
   n[a]+=s;n[a+1]+=t;n[a+2]+=r;n[b]+=s;n[b+1]+=t;n[b+2]+=r;n[c]+=s;n[c+1]+=t;n[c+2]+=r
  }
  for(let j=0;j<n.length;j+=3){
   let inv=1/Math.sqrt(n[j]*n[j]+n[j+1]*n[j+1]+n[j+2]*n[j+2]+1e-22)
   n[j]*=inv;n[j+1]*=inv;n[j+2]*=inv
  }
  if(this.scatter){
   let V=this.scatter,vp=this.vertexOut,vn=this.normalOut
   for(let i=0,j=0;i<V.length;i++,j+=3){
    const h=V[i]*3
    vp[j]=p[h];vp[j+1]=p[h+1];vp[j+2]=p[h+2]
    vn[j]=n[h];vn[j+1]=n[h+1];vn[j+2]=n[h+2]
   }
  }
 }
}
