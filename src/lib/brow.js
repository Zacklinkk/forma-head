// A reusable follicle chart. An individual brow hair has a lifted shaft,
// a shorter translucent tip and three moving attachment samples.
import {clamp,seeded,smooth} from '../rig.js'
import {buildCurve}from './brow-curve.js'
import {sideValue} from '../cranial.js'
import * as T from 'three'
import {common,custom} from '../shaders.js'
const TAU=Math.PI*2,N=1610,steps=5

function follicles(){
 const rand=seeded(618337),r=()=>2*rand()-1,a=[]
 for(let i=0;i<2*N;i++){
  const side=i<N?-1:1,u=rand()**.909
  let depth=.68*r()+.29*r()+.21*r(),angle=r(),frizz=r()
  const tail=smooth(.51,.97,u),flow=smooth(-.036,.34,u)
  const v=(u+.03*r())
  const len=(.73+.54*rand())*(4.9+1.76*Math.sin(u*3.01))
  const rise=1.13*(1.-flow)+.035*flow-.53*depth+.195*angle
  const soft=rand(),ink=rand()
  a.push({u,v,side,depth,tail,flow,len,rise,frizz,soft,ink,curl:rand(),seed:rand()*TAU,w:.078+.069*rand()})
 }
 return a
}
const strands=follicles()
export function browData(chart){
 const {nodes:I,coeffs:B,head:{dims:[nx,ny]}}=chart
 const grid=new Float32Array(I.length),pts=new Float32Array(9)
 const read=(x,y,s,i)=>{
  const a=clamp(x-chart.head.base[0],0,nx-1.001),b=clamp(y-chart.head.base[1],0,ny-1.001),h=a|0,k=b|0
  const q=3*((s===1?nx*ny:0)+h*ny+k),u=a-h,v=b-k,g=grid
  for(let j=0;j<3;j++){
   let z=q+j,r=z+3*ny
   pts[i+j]=(g[z]*(1-v)+g[z+3]*v)*(1-u)+(g[r]*(1-v)+g[r+3]*v)*u
  }
 }
 const count=strands.length*(steps+1)*2
 const P=new Float32Array(3*count),uv=new Float32Array(2*count),idx=new Uint32Array(strands.length*steps*6)
 let l=0
 for(let n=0;n<count;n+=2)if((n/2)%(steps+1)!==0)idx.set([n-2,n-1,n,n-1,n+1,n],l++*6)
 const handles=[new Float32Array(54),new Float32Array(54)]
 const lines=[new Float32Array(153),new Float32Array(153)]
 function attach(r){
  for(let j=0;j<I.length;j+=3){
   let x=3*I[j],y=3*I[j+1],z=3*I[j+2],a=B[j],b=B[j+1],d=B[j+2]
   for(let t=0;t<3;t++)grid[j+t]=(r[x+t]*a+r[y+t]*b+r[z+t]*d)/65535
  }
 }
 const x0y0=new Float32Array(6),x1y1=x0y0.slice(),mid=x0y0.slice()
 const at=(x,y,s,out)=>{read(x,y,s,0);out[0]=pts[0];out[1]=pts[1];out[2]=pts[2];return out}
 function update(r,c){
  attach(r)
  let ix=0,k=0
  let side0=0,curve,thick,density,fine,light
  for(let h of strands){
   const {u,v,side,depth,tail,flow,len,rise,frizz,soft,ink,curl,seed}=h
   if(side!==side0){
    side0=side;curve=buildCurve(c,side)
    thick=sideValue(c,'browThick',side);density=sideValue(c,'browDensity',side);fine=sideValue(c,'browTailFine',side)
    light=clamp(sideValue(c,'browLight',side),-1,1)
    const [x,y,U,D]=curve.knots,index=side>0?1:0
    for(let i=0;i<6;i++){
      read(x[i],y[i],side,0);read(x[i],y[i]+U[i],side,3);read(x[i],y[i]-D[i],side,6)
      handles[index].set(pts,9*i)
    }
    for(let i=0;i<=50;i++){
      curve.sample(i/50,mid);read(mid[0],mid[1],side,0)
      lines[index].set(pts.subarray(0,3),i*3)
    }
   }
   const a0=clamp(.927*v+.013)
   curve.sample(a0,x0y0)
   const angle=rise+.129*Math.cos(3.7*u)+x0y0[4]
   const projected=len*Math.max(.22,Math.cos(angle)*(.53+.47*flow))
   const dt=projected/curve.length
   const spreadTail=smooth(.72,1.,a0)
   const a1=Math.min(1.-spreadTail*.031*(1.-curl),a0+dt)
   const softenTip=smooth(.78,1.,a1)
   curve.sample(a1,x1y1);curve.sample(.5*(a0+a1),mid)
   const lift=len*Math.sin(angle)*Math.min(1,Math.max(.0,(1.-a0)/dt))
   const x0=x0y0[0],y0=x0y0[1]+depth*(depth>0?x0y0[2]:x0y0[3])*1.19-.91*(1.-flow)
   const y1=x1y1[1]+depth*(depth>0?x1y1[2]:x1y1[3])*1.12+lift*(.79-.31*tail)-.86*(1.-flow)+softenTip*(frizz*.61+.28*Math.cos(seed))
   const dx=x1y1[0]-x0+softenTip*(.78*frizz+.64*Math.sin(seed)),dy=y1-y0
   read(x0,y0,side,0)
   read(mid[0]-frizz*.49,mid[1]+.48*(y0-x0y0[1])+.52*(y1-x1y1[1])+.77*curl+.11*lift,side,3)
   read(x0+dx,y1,side,6)
   const fade=smooth(-.07,.126,u)*(1.-(.64+.19*fine)*smooth(.72,1.02,u))*(1.-.61*smooth(.52,1.09,Math.abs(depth)))
   const local=density+.84*mid[5]
   const on=smooth(ink-.11,ink+.07,.747+local*.46)*smooth(-1.,-.68,local)
   // Preserve per-hair variation. The same pigment coordinate is used
   // by the browser shader and by the GLB vertex-colour exporter.
   const tone=light>=0?soft+1.35*light:soft+(.36+soft*.56)*light
   const a=fade*on*(.58+.25*soft)*(1-.22*Math.max(0,light))
   const radius=h.w*(.725+.18*thick)*(.73+.28*fade)*(1.-.25*softenTip)*Math.min(1,on*6)
   const inv=1/Math.max(1,Math.hypot(dx,dy))
   for(let j=0;j<=steps;j++){
    let f=j/steps,z=1-f,s=f*z*2
    let offset=.085+(.42+.33*curl)*4*z*f+.098*f
    const X=pts[0]*z*z+pts[3]*s+pts[6]*f*f+side*offset*x0*.009
    const Y=pts[1]*z*z+pts[4]*s+pts[7]*f*f+Math.sin(f*5.+seed)*.116
    const Z=pts[2]*z*z+pts[5]*s+pts[8]*f*f+offset
    let rad=radius*(1.-.93*f**1.79),rx=-dy*inv*rad*side,ry=dx*inv*rad
    P[ix++]=X-rx;P[ix++]=Y-ry;P[ix++]=Z;P[ix++]=X+rx;P[ix++]=Y+ry;P[ix++]=Z
    uv[k++]=tone;uv[k++]=a*(1.-.52*f*f);uv[k++]=tone;uv[k++]=a*(1.-.52*f*f)
   }
  }
  return P
 }
 return {P,uv,idx,update,attach,at,handles,lines}
}
export function makeBrows(group,u,r,chart){
 const B=browData(chart),geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(B.P,3).setUsage(T.DynamicDrawUsage))
 geo.setAttribute('uv',new T.BufferAttribute(B.uv,2).setUsage(T.DynamicDrawUsage))
 geo.setIndex(new T.BufferAttribute(B.idx,1))
 geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(B.P.length),3))
 const vs=fiberVertex
 installCoverage(geo)
 const fs=common+feather+`
 void main(){
  if(covered()||tc.y<.005)discard;
  vec3 c=vec3(.071,.052,.049)+tc.x*vec3(.145,.119,.098);
  gl_FragColor=vec4(display(c),tc.y*softCoverage());
 }`
 const m=custom(u,vs,fs,{side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true})
 const mesh=new T.Mesh(geo,m);mesh.name='Brows';mesh.renderOrder=3;mesh.frustumCulled=false;group.add(mesh)
 return {mesh,chart:B,pose(){
  B.update(r.pos,r.settings);strut(geo)
  geo.attributes.position.needsUpdate=true;geo.attributes.uv.needsUpdate=true
 }}
}

export function installCoverage(geo){
 const n=geo.attributes.position.count
 geo.setAttribute('radial',new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage))
}
export function strut(geo){
 const a=geo.attributes.position.array,d=geo.attributes.radial.array
 for(let j=0;j<a.length;j+=6)for(let k=0;k<3;k++)d[j+3+k]=d[j+k]=.5*(a[j+k+3]-a[j+k])
 geo.attributes.radial.needsUpdate=true
}
export const fiberVertex=`
attribute vec3 radial;
varying vec2 diameterPx;
varying vec2 tc;varying vec3 V,N,R,local;uniform float aspectPX;
void main(){
 tc=uv;vec4 p=modelViewMatrix*vec4(position,1.);
 V=-p.xyz;N=normalMatrix*normal;R=position;local=position;
 gl_Position=projectionMatrix*p;
 float px=2.*gl_Position.w/(aspectPX*projectionMatrix[0][0]);
 vec2 axis=(normalMatrix*radial).xy;
 float radius=length(axis)/px;
 float signSide=(gl_VertexID%2)==0?-1.:1.;
 float inset=.78;
 gl_Position.xy+=signSide*normalize(axis+vec2(.0000001))*inset*px*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
 diameterPx=vec2(radius,signSide*(radius+inset));
}`
export const feather=`
varying vec2 diameterPx;
float softCoverage(){
 return clamp(min(1.52*diameterPx.x,.55+diameterPx.x-abs(diameterPx.y)),.0,1.);
}`
