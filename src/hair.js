import {tieOffset}from './lib/tie.js'
import {reducedHair,reducedFibres}from './lib/hair-preview.js'
import {croppedEdge}from './lib/short-roots.js'
import {inspectGuides}from './lib/hair-guides.js'
import {hairDynamics}from './lib/hair-motion.js'
import {loadGuides,followScalp} from './lib/scalp-follow.js'
import {filaments} from './lib/flyaways.js'
import * as T from 'three'
import {v3,simpleVertex} from './features.js'
import {custom,common} from './shaders.js'
import {smooth,rad,clamp} from './rig.js'
import {hairMaterialSet} from './lib/fibers.js'
const {PI}=Math
const surfNormal=p=>v3(p.x/68,(p.y-12)/101,(p.z+74)/112).normalize()
export function hairGeometry(seed=2254,keepGuides=false,packed=null){
 const curves=loadGuides(packed)
 const NA=128,NB=25
 const length=packed.head.cap+packed.head.samples*2
 const pins=new Uint32Array(length),pos=new Float32Array(length*3),norm=new Float32Array(length*3)
 const tang=new Float32Array(length*3),data=new Float32Array(length*4),uv=new Float32Array(length*2)
 const idx=new Uint32Array(6*(NA*NB+packed.head.samples-packed.head.guides))
 let ix=0,head=0
 function vertex(p,n,t,free,id,depth,slot,u,v){
  let a=head++
  p.toArray(pos,3*a);n.toArray(norm,3*a);t.toArray(tang,3*a)
  data[4*a]=free;data[4*a+1]=id;data[4*a+2]=depth;data[4*a+3]=slot;uv[a*2]=u;uv[a*2+1]=v
 }
 function join(i,j,k,l){idx[ix++]=i;idx[ix++]=k;idx[ix++]=j;idx[ix++]=k;idx[ix++]=l;idx[ix++]=j}
 for(let i=0;i<=NA;i++)for(let j=0;j<=NB;j++){
   const k=head; pins[k]=k
   let p=v3().fromArray(packed.points,3*k).multiplyScalar(.01),n=surfNormal(p)
   let t=v3().fromArray(packed.points,3*(j>0?k-1:k)).sub(v3().fromArray(packed.points,3*(j<NB?k+1:k))).normalize()
   vertex(p,n,t,0.,.3,0,0,i/NA,j/NB)
   if(i&&j)join(k-NB-2,k-1,k-NB-1,k)
 }
 const baseCount=ix
 for(let {pts,width,slot,free,bank,twist,tint,base} of curves){
  let last
  for(let k=0;k<pts.length;k++){
   let p=pts[k],t=k/(pts.length-1),n=surfNormal(p)
   let tangent=pts[Math.min(pts.length-1,k+1)].clone().sub(pts[Math.max(0,k-1)]).normalize()
   let h=v3().crossVectors(tangent,n).normalize()
   if(last&&last.dot(h)<0)h.negate()
   if(last)h.lerp(last,.32).normalize()
   h.applyAxisAngle(tangent,bank+twist*(t-.5))
   last=h
   const draped=packed.head.kind>=2&&pts.length>=25
   let w=width*(.73+.21*Math.sin(t*PI))*(1-.76*t*t*t)*smooth(0.,.096,t)
   if(draped)w*=1+(.56+(pts.length>=40?1.14:0))*smooth(.48,.91,t)
   for(let i of [-1,1]){
    let q=p.clone().addScaledVector(h,w*i)
    let ns=n.clone().addScaledVector(h,.16*i).normalize()
    pins[head]=base+k
    vertex(q,ns,tangent,free*t,tint,packed.lift[base+k-packed.head.cap]*.01,slot,(i+1)/2,t)
   }
   if(k){let m=head;join(m-4,m-3,m-2,m-1)}
  }
 }
 let geo=new T.BufferGeometry()
 for(let [name,d,k] of [['position',pos,3],['normal',norm,3],['direction',tang,3],['strand',data,4],['uv',uv,2]])geo.setAttribute(name,new T.BufferAttribute(d,k))
 if(head!==length||ix!==idx.length)throw Error('发束采样格式不匹配')
 geo.setIndex(new T.BufferAttribute(idx,1));geo.userData.baseCount=baseCount;geo.userData.pin=pins
 if(keepGuides)geo.userData.guides=curves
 return geo
}
export function makeHair(group,u,renderer,packed,skin) {
 const {body:mat,fine,individual}=hairMaterialSet(u,renderer)
 const container=new T.Group(),geo=hairGeometry(2254,true,packed),mesh=new T.Mesh(geo,mat),edge=new T.Mesh(geo,fine)
 mesh.name='Parted groom';edge.name='Fiber fringe';edge.renderOrder=4;edge.userData.noExport=true
 const wisps=new T.Mesh(filaments(geo.userData.guides,packed.head.kind===1?.57:packed.head.kind>1?.795:1,packed.head.kind||0),individual)
 wisps.name='Loose strands';wisps.renderOrder=5;wisps.userData.noExport=true
 geo.userData.count=geo.userData.guides.length
 const physics=hairDynamics(packed,[geo,wisps.geometry],geo.userData.guides)
 mat.uniforms.motionTex.value=physics.texture
 mat.uniforms.follicleTex.value=physics.roots.texture
 const updateGeometry=followScalp(packed,skin,[geo,wisps.geometry]);delete geo.userData.guides
 container.add(mesh,edge,wisps);group.add(container)
 let tie
 if(packed.head.tie){
  const band=custom(u,simpleVertex,common+`
  void main(){
    if(covered())discard;
    vec3 n=normalize(N);
    vec3 c=shade(vec3(.13,.076,.079),n,.96,.23,.34,.19);
    gl_FragColor=vec4(display(c),1.);
  }`,{side:T.DoubleSide})
  tie=new T.Mesh(new T.TorusGeometry(14.6,3.78,11,56),band)
  tie.name='Hair Tie';tie.position.fromArray(packed.head.tie);tie.rotation.x=packed.head.kind===5?2.616:-2.325
  container.add(tie)
 }
 const kind=packed.head.kind||0,edgeProfile=croppedEdge(packed);mat.uniforms.cutKind.value=kind
 let overlay,preview,thin
 return {mesh:container,body:mesh,mat,wisps,kind,tie,physics,data:packed,edgeProfile,
 get overlay(){return overlay},
 preview(render){
   preview??=reducedHair(geo,packed)
   const filaments=wisps.geometry
   thin??=reducedFibres(filaments,kind===1)
   try{
     mesh.geometry=edge.geometry=preview
     wisps.geometry=thin
     render()
   }finally{
     mesh.geometry=edge.geometry=geo
     wisps.geometry=filaments
   }
 },
 dispose(){thin?.dispose();preview?.dispose();edgeProfile?.dispose();overlay?.dispose();physics.roots.texture.dispose();physics.texture.dispose();container.removeFromParent();geo.dispose();mat.uniforms.fibers.value.dispose();mat.dispose();fine.dispose();individual.dispose();wisps.geometry.dispose();tie?.geometry.dispose();tie?.material.dispose()},
 bind(volume,c,skin,combs=[]){
  edgeProfile?.update(c)
  const delta=updateGeometry(skin,c,combs)
  physics.refit(delta)
  if(delta)overlay?.sync()
  if(tie){
   const a=packed.head.tie,t=volume.point(...a)
   const [dy,dz]=tieOffset(kind,c.ponyHeight||0)
   tie.position.set(t[0],t[1]+dy,t[2]+dz)
  }
 },
 update(A,dt,opt){
   physics.roots.update(skin)
   const active=physics.solve(A,dt)
   mat.uniforms.spring.value=opt.spring??1;mat.uniforms.bulk.value=opt.bulk??0
   for(let k of ['parting','fringeLen','disorder','sweep'])mat.uniforms[k].value=opt[k]||0
   mat.uniforms.recomb.value=Math.hypot(opt.combAcross||0,opt.combBack||0)
   mat.uniforms.cropLength.value=opt.hairLength||0
   mat.uniforms.hairShine.value=opt.hairShine??1
   mat.uniforms.fiberDensity.value=opt.fiberDensity??1;wisps.visible=mat.uniforms.fiberDensity.value>0
   const density=opt.flowDensity??1
   if(opt.flowView&&overlay?.density!==density){
    overlay?.dispose()
    overlay=inspectGuides(packed,geo,mat.uniforms,density)
    container.add(overlay.item)
   }
   overlay?.update(opt.flowView,dt,opt.live)
   mat.visible=fine.visible=individual.visible=!opt.flowView||!!opt.flowCut
   return active
 }}
}
