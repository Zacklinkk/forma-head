import {makeBrows,feather,fiberVertex,installCoverage,strut}from './lib/brow.js'
// Tissue returns at the oral vestibule, inner canthi and hairs attached to the moving lids.
// Anchors index the same welded craniofacial mesh as the structural solver.
import * as T from 'three'
import {sideValue}from './cranial.js'
import {v3,simpleVertex} from './features.js'
import {seeded,mix,clamp,smooth} from './rig.js'
import {custom,common} from './shaders.js'
function surface(group,u,name,count,index,uv,fs,params={}){
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(index)
 geo.computeVertexNormals()
 let object=new T.Mesh(geo,custom(u,name==='Lashes'?fiberVertex:simpleVertex,common+(name==='Lashes'?feather:'')+fs,{side:T.DoubleSide,...params}))
 object.name=name;object.frustumCulled=false;group.add(object)
 return {object,out:geo.attributes.position.array,update(){geo.attributes.position.needsUpdate=true;geo.computeVertexNormals()}}
}
function point(P,a,out){
 for(let k=0;k<3;k++)out.setComponent(k,P[a[0]*3+k]*a[3]+P[a[1]*3+k]*a[4]+P[a[2]*3+k]*a[5])
 return out
}
export function lashSet(edge,chart){
 const rng=seeded(251),bunch=[]
 for(let side of [0,1])for(let lower of (chart?[0,1]:[0])){
  const marks=chart?Array.from({length:chart.head.count},(_,i)=>{
    let off=6*((side*2+lower)*chart.head.count+i);return chart.lashes.subarray(off,off+6)
  }):edge.lashes[side]
  const count=lower?81:142
  for(let i=0;i<count;i++){
   const t=(i+rng())/count,s=t*(marks.length-1),j=Math.min(marks.length-2,~~s)
   const length=(lower?1.71+1.56*Math.sin(t*2.80):3.29+4.42*Math.sin(t*2.69))*(.77+rng()*.31)
   const bias=(.64*(t-.21)+.11*(rng()-.5)+.09*Math.sin(i*.81))*(side?1:-1)
   const tilt=(lower?-.34:-.16)+rng()*.21,curvature=(lower?-.36:.47)+rng()*.25
   const radius=(lower?.06:.087)*(.69+.65*rng())*smooth(-.119,.27,t)
   bunch.push({i,t,s:s-j,bias,length,side,A:marks[j],B:marks[j+1],tilt,curvature,radius,lower,roll:rng()})
  }
 }
 return bunch
}
export function lashPoints(points,g,blink=0,settings={}){
 let base=point(points,g.A,v3()).lerp(point(points,g.B,v3()),g.s)
 const {bias,length,tilt,curvature,lower}=g
 const sign=g.side?1:-1,ctrl=k=>sideValue(settings,k,sign)
 const size=(1.+.58*ctrl('lashLength'))*(lower?1.+.49*ctrl('lashLower'):1.)
 const curl=ctrl('lashCurl')*(lower?-.22:.49)
 let p=[]
 for(let j=0;j<=6;j++){
   let f=j/6,d=f*length*size
   let bend=tilt+((curvature+curl)*(1.-blink*.83))*f*.97+(lower?.13:-.83)*blink
   p.push(base.clone().add(v3(bias*d*(.75+.34*f),.024+bend*d,d*(1.-.30*blink-.22*Math.abs(bend)*f)-.085)))
 }
 return p
}
function eyelashes(group,u,R,chart){
 const bunch=lashSet(R.head.edges,chart),idx=[],uv=[]
 let offset=0
 for(let g of bunch)for(let j=0;j<=6;j++){
  uv.push(0,j/6,1,j/6)
  if(j)idx.push(offset-2,offset,offset-1,offset-1,offset,offset+1)
  offset+=2
 }
 let D=surface(group,u,'Lashes',offset,idx,uv,`
 void main(){
  if(covered())discard;
  gl_FragColor=vec4(display(vec3(.115,.069,.058)+tc.y*.057),(.88-.31*tc.y)*softCoverage());
 }`,{transparent:true,depthWrite:false,forceSinglePass:true})
 installCoverage(D.object.geometry)
 D.object.renderOrder=3
 return {mesh:D.object,pose(A){
   let i=0
   for(let g of bunch){
    let blink=g.side?(A.blinkL||0):(A.blinkR||0),pts=lashPoints(R.pos,g,blink,R.settings)
     const sign=g.side?1:-1,setting=k=>sideValue(R.settings,k,sign)
     const strength=(1+.61*setting('lashWidth'))*smooth(g.roll-.08,g.roll+.08,.76+.41*setting('lashDensity'))*smooth(-1,-.81,setting('lashDensity'))*(g.lower?smooth(-1.,-.52,setting('lashLower')):1.)
    for(let j=0;j<=6;j++){
     const p=pts[j],radius=g.radius*strength*(1.-.98*(j/6)**1.6)
     D.out[i++]=p.x-radius;D.out[i++]=p.y;D.out[i++]=p.z
     D.out[i++]=p.x+radius;D.out[i++]=p.y+radius*.46;D.out[i++]=p.z
    }
   }
   strut(D.object.geometry);D.update()
 }}
}
export function makeVestibuleData(R,oral){
 const loop=R.head.edges.lipLoop,n=loop.length
 const uv=[],idx=[],bindings=[]
 // Infer coordinates around the actual inner lip loop. Each longitudinal section
 // follows a pair of dental, gingival or tongue-base vertices, with soft interpolation.
 const points=R.rest
 const rings=[
   [25.4,-69.7,1.,21.2,5.8],[25.9,-70.,1.8,20.,5.3],
   [27.5,-69.,7.3,18.72,7.8],[31.,-68.,10.6,13.3,7.15],
   [34.4,-68.,12.8,4.5,6.2],[35.6,-68.,13.2,-8.,3.1],
   [34.3,-66.,12.4,-20.6,2.2],[29.3,-66.,12.5,-31.,0.],
   [23.5,-65.5,11.2,-38.,0.],[.2,-65.5,.18,-42.,0.],[0,-65.5,0,-42.2,0]
 ]
 // Cached pairing avoids a nearest-neighbour query per frame.
 let pool=[[],[]]
 for(let i=0;i<oral.n;i+=6){
  let k=oral.data.ID[i]
  if(k<=44||k===59)pool[0].push(i)
  if(k>=45&&k<=58||k===60)pool[1].push(i)
 }
 const nearest=(x,y,z,j)=>{
  let best=1e9,k=0,P=oral.rest
  for(let e of pool[j]){
   const d=(P[3*e]-x)**2+(P[3*e+1]-y)**2+(P[3*e+2]-z)**2
   if(d<best){best=d;k=e}
  }
  return k
 }
 for(let r=0;r<rings.length;r++)for(let j=0;j<n;j++){
   let a=loop[j],i=a*3
   const w=R.jaw[a],s=clamp(points[i]/25.03,-.986,.986)
   let [width,y0,dy,z0,curve]=rings[r]
   let x=s*width,y=y0+dy*(1-2*w)*Math.sqrt(Math.max(.1,1-.62*s*s)),z=z0-curve*s*s
   let k=r*n+j,m=r*n+(j+1)%n
   if(r>0)idx.push(k-n,m-n,k,m-n,m,k)
   const alpha=smooth(.22,3.7,r)
   if(r===0){x=points[i];y=points[i+1];z=points[i+2]}
   if(r===1){x=points[i]*1.004;y=points[i+1]+.37*(1-2*w);z=points[i+2]-1.38}
   bindings.push({x,y,z,i,w,alpha,upper:nearest(x,y,z,0)*3,lower:nearest(x,y,z,1)*3})
   uv.push(r/(rings.length-1),j/n)
 }
 return {bindings,uv,idx}
}
export function liningPose(bindings,R,oral,out){
 let k=0,B=oral.pos,b=oral.rest,P=R.pos,p=R.rest
 for(let {x,y,z,i,w,alpha,upper,lower} of bindings){
   for(let c=0;c<3;c++){
    const d=mix(B[upper+c]-b[upper+c],B[lower+c]-b[lower+c],w)
    out[k++]=(c===0?x:c===1?y:z)+mix(P[i+c]-p[i+c],d,alpha)
   }
 }
}
function vestibule(group,u,R,oral){
 const {bindings,uv,idx}=makeVestibuleData(R,oral)
 let D=surface(group,u,'Oral lining',bindings.length,idx,uv,`
 void main(){
  if(covered())discard;
  float t=tc.x;
  vec3 c=mix(vec3(.315,.115,.114),vec3(.094,.018,.029),smoothstep(0.,.64,t));
  c*=.64+.31*max(0.,dot(normalize(N),normalize(lightDir)));
  gl_FragColor=vec4(display(c),1.);
 }`)
 return {mesh:D.object,pose(){
  liningPose(bindings,R,oral,D.out)
  D.update()
 }}
}
// Continuous conjunctival lining from each lid boundary to a small ring
// inside the globe. Its edges remain joined when moving either canthus independently.
export function socketChart(R){
 const ix=[],uv=[],bindings=[]
 for(const ring of R.head.edges.lids){
  const count=ring.length
  const sign=Math.sign(R.rest[ring[0]*3])
  const start=bindings.length
  for(let j=0;j<5;j++)for(let i=0;i<count;i++){
    const id=ring[i],k=bindings.length,b=start+j*count+(i+1)%count
    bindings.push({offset:3*id,row:j,sign})
    if(j)ix.push(k-count,b-count,k,b-count,b,k)
    uv.push(j*.25,sign*R.rest[3*id]<28.?0:1)
  }
 }
 return {ix,uv,bindings}
}
export function socketPose(out,bindings,p,centers){
 let i=0
 for(let {offset:k,row,sign} of bindings){
   const e=centers[sign>0?1:0],x=p[k]-e[0],y=p[k+1]-e[1]+.07,z=p[k+2]-e[2]+12.27
   const u=[1.,.965,.861,.65,.18][row],v=[1.,.896,.686,.445,.101][row]
   out[i++]=e[0]+u*x
   out[i++]=e[1]-.07+u*y
   out[i++]=e[2]-12.27+v*z-.16*row
 }
}
function sockets(group,u,R){
 const {bindings,uv,ix}=socketChart(R)
 let S=surface(group,u,'Conjunctiva',bindings.length,ix,uv,`
 void main(){
  if(covered())discard;
  vec3 n=normalize(N);
  vec3 c=mix(vec3(.563,.295,.255),vec3(.19,.058,.05),smoothstep(.012,.54,tc.x));
  c*=1.-.22*tc.y;
  gl_FragColor=vec4(display(shade(c,n,.62,.033,.44,.17)),1.);
 }`)
 return {pose(show){
   S.object.visible=show
   if(show){socketPose(S.out,bindings,R.pos,R.scleras);S.update()}
 }}
}
function corners(group,u,R,eyes){
 const corners=[]
 for(let globe of eyes.eyes)for(let inside of [true,false]){
  let side=globe.material.uniforms.eyeSign.value
  let g=new T.SphereGeometry(1,20,14)
  let m=new T.Mesh(g,custom(u,simpleVertex,common+`
   void main(){
    if(covered())discard;
    vec3 n=normalize(N);
    vec3 color=mix(vec3(.39,.162,.145),vec3(.56,.31,.259),smoothstep(-.4,1.,n.z));
    float soft=dot(n,normalize(lightDir));
    gl_FragColor=vec4(display(shade(color,n,.61,.083,.13,.5)),1.);
   }`))
  // Use a short span of the actual inner lid boundary. Track the displacement,
  // not only the globe centre, so the lacrimal tissue follows corner sculpting.
  const R0=R.rest
  const ring=R.head.edges.lids.find(L=>Math.sign(R0[L[0]*3])===side)
  const section=[...ring].sort((a,b)=>(inside?1:-1)*side*(R0[a*3]-R0[b*3])).slice(0,9).map(j=>j*3)
  const neutral=v3(side*(31.62+(inside?-11.53:12.81)),inside?-2.17:-.74,inside?8.54:5.41)
  m.name='Canthus';group.add(m);corners.push({m,globe,side,inside,section,neutral})
 }
 return {pose(A,show){
  for(let {m,globe,side,inside,section,neutral} of corners){
   m.visible=show
   let blink=(side===1?A.blinkL:A.blinkR)||0
   const e=sideValue(R.settings,'eyeSize',side)
   m.position.copy(neutral)
   const p=R.pos,r=R.rest
   for(let i of section){
    m.position.x+=(p[i]-r[i])/section.length
    m.position.y+=(p[i+1]-r[i+1])/section.length
    m.position.z+=(p[i+2]-r[i+2])/section.length
   }
   m.scale.set((inside?2.11:1.43)+Math.max(0,e)*.35,(inside?1.83:1.03)*(1-.54*blink),inside?2.28:1.21)
  }
 }}
}
export function overlayParts(stage){
 let skin=stage.meshes.skin.userData.rig,oral=stage.meshes.oral.userData.rig
 let brows=makeBrows(stage.group,stage.u,skin,stage.chart),lashes=eyelashes(stage.group,stage.u,skin,stage.chart),cavity=vestibule(stage.group,stage.u,skin,oral),tears=corners(stage.group,stage.u,skin,stage.eyes),fold=sockets(stage.group,stage.u,skin)
 stage.brow=brows.chart
 return function pose(A){
  const show=stage.meshes.skin.visible&&stage.mode!==4
  brows.mesh.visible=lashes.mesh.visible=cavity.mesh.visible=show
  if(show){brows.pose();lashes.pose(A);cavity.pose()}
  tears.pose(A,show);fold.pose(show)
 }
}

