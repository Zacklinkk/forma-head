import {hairKeys} from './lib/groom-styles.js'
const independent=new Set([...hairKeys,'combRadius','combStrength'])
import {overlayParts} from './surface-contact.js'
import {hairDensity}from './lib/hair-shadow.js'
import {clothVolume}from './lib/cloth-volume.js'
import {knitRig}from './lib/knit.js'
import {makeShirt} from './wardrobe.js'
import {makeHair} from './hair.js'
import * as T from 'three'
import {getData,Rig,Volume,asset,clamp,smooth,rad} from './rig.js'
import {uniforms,custom,vertex,skinShader,internalShader} from './shaders.js'
import {makeEyes,makeGlasses,v3} from './features.js'
function attr(a,n,normalized=false){return new T.BufferAttribute(a,n,normalized)}
function meshFor(rig,U){
 const g=new T.BufferGeometry(),D=rig.data
 g.setAttribute('position',attr(rig.vertexOut,3).setUsage(T.DynamicDrawUsage))
 g.setAttribute('normal',attr(rig.normalOut,3).setUsage(T.DynamicDrawUsage))
 g.setIndex(attr(rig.tris,1))
 let face=rig.kind==='skin',n=rig.vertexOut.length/3
 const c=new Float32Array(n*4),r=new Float32Array(n*3),f=new Float32Array(n*2)
 for(let j=0;j<n;j++){
   let i=face?D.V[j]:j
   r[j*3]=rig.rest[i*3];r[j*3+1]=rig.rest[i*3+1];r[j*3+2]=rig.rest[i*3+2]
   if(face){c[j*4]=D.ao[i]/255}
   else {
     c[j*4]=D.ID[i]; c[j*4+1]=D.ao[i]/255;c[j*4+2]=(D.ID[i]<60?D.root[i]:D.tendon[i])/255
     f[2*j]=D.uv[2*i]/64;f[2*j+1]=D.uv[2*i+1]/64
   }
 }
 g.setAttribute('rest',attr(r,3));g.setAttribute('attribs',attr(c,4));g.setAttribute('fiber',attr(f,2))
 if(face)g.setAttribute('uv',attr(D.UV,2,true))
 let material=custom(U,vertex,face?skinShader:internalShader)
 let mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.name=rig.kind;mesh.userData.rig=rig
 return mesh
}
async function texture(file='complexion.webp'){
 let data=await asset(file)
 const source=await createImageBitmap(new Blob([data],{type:'image/webp'}),{colorSpaceConversion:'none',imageOrientation:'none'})
 const tex=new T.Texture(source)
 tex.flipY=false;tex.needsUpdate=true;tex.anisotropy=4;return tex
}
export class Stage {
 constructor(canvas){
  this.canvas=canvas;this.u=uniforms();this.scene=new T.Scene()
  this.camera=new T.PerspectiveCamera(13.4,1,80,5200)
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
  this.renderer.setClearColor(0x000000,0)
  const gl=this.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
  this.lite=ext&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
  this.group=new T.Group();this.group.name='Cervical pivot';this.group.matrixAutoUpdate=false;this.scene.add(this.group)
  this.meshes={};this.mode=0;this.cam={yaw:0,pitch:0,zoom:1,panX:0,panY:0}
  this.ctrl={};this.combs=[];this.options={hair:true,specs:true,cut:.5,span:.18,opacity:1};this.brushes=[]
  this.m=new T.Matrix4();this.inv=new T.Matrix4()
  this.revision=0;this.sculpted=false;this.changed=true
 }
 async init(startHair=0){
  const [field,face,oral,tex,groom,other,chart]=await Promise.all([getData('fields'),getData('face'),getData('oral'),texture(),getData(startHair?'style'+startHair:'groom'),texture('complexion-alt.webp'),getData('brows')])
  this.field=new Volume(field);this.u.complexion.value=tex;this.u.complexionAlt.value=other;this.chart=chart
  this.cloud=hairDensity()
  this.u.hairCloud={value:this.cloud.texture};this.u.headPose={value:this.m}
  this.add(face);this.add(oral)
  this.eyes=makeEyes(this.group,this.u);this.glasses=makeGlasses(this.group,this.u)
  this.u.clothProfile={value:null}
  this.hair=makeHair(this.group,this.u,this.renderer,groom,this.meshes.skin.userData.rig)
  this.shirt=makeShirt(this.scene,this.u)
  this.shirtRest=this.shirt.geometry.attributes.position.array.slice()
  this.shirtBound=this.shirtRest.slice()
  this.knit=knitRig(this.shirtRest)
  this.clothVolume=clothVolume(this.shirt.geometry.index.array)
  this.u.clothProfile.value=this.clothVolume.map
  this.drapeDirty=true
  this.knitTransform=null
  this.contacts=overlayParts(this)
  this.resize()
  return this
 }
 async useHair(request){
  const kind=Math.max(0,Math.min(5,Math.round(request||0)))
  if(kind===this.waitHair?.kind)return this.waitHair.promise
  const token={}
  this.cutRequest=token
  if(kind===this.hair.kind){this.waitHair=null;return}
  const promise=(async()=>{
   let data=await getData(kind?'style'+kind:'groom')
   if(this.cutRequest!==token)return
   const prev=this.hair
   const hair=makeHair(this.group,this.u,this.renderer,data,this.meshes.skin.userData.rig)
   hair.mat.uniforms.hairTint.value.copy(prev.mat.uniforms.hairTint.value)
   const rig=this.meshes.skin.userData.rig
   // A ponytail also needs the volume transform at the elastic. A direct
   // style link can request a swap before the first skin bind has run.
   try{if(rig.volume)hair.bind(this.field,this.ctrl,rig,this.combs)}
   catch(e){hair.dispose();throw e}
   this.hair=hair;prev.dispose();this.changed=true
  })()
  this.waitHair={kind,promise}
  try{await promise}finally{if(this.cutRequest===token)this.waitHair=null}
 }
 async internals(){
   if(this.meshes.atlas)return
   if(!this.loading)this.loading=getData('atlas').then(a=>{this.add(a);this.bind(this.ctrl,this.brushes,this.combs);this.changed=true}).catch(e=>{this.loading=null;throw e})
   return this.loading
 }
 add(data){
  let rig=new Rig(data),m=meshFor(rig,this.u);this.meshes[rig.kind]=m;this.group.add(m)
 }
 bind(c,brushes=[],combs=[]){
  // Styling and inspection leave the supporting face and body intact.
  // Cache by value because a brush array can be modified in place.
  const key=JSON.stringify([!!this.meshes.atlas,brushes,Object.entries(c).filter(([k])=>!independent.has(k))])
  this.combs=combs;this.ctrl={...c};this.brushes=brushes
  if(key===this.supportKey){
   this.hair.bind(this.field,c,this.meshes.skin.userData.rig,combs)
   this.changed=true;return
  }
  this.supportKey=key
  this.revision++;this.field.solve(c);this.u.alternate.value=Math.max(c.feminine||0,c.photoFeminine||0)
  for(let mesh of Object.values(this.meshes)){
   let r=mesh.userData.rig
   r.bind(this.field,c,brushes)
   if(r.kind==='skin'){
    const a=mesh.geometry.attributes.attribs
    for(let i=0;i<r.scatter.length;i++){
     let j=r.scatter[i]*3
     a.array[i*4+1]=Math.hypot(r.shape[j]-r.rest[j],r.shape[j+1]-r.rest[j+1],r.shape[j+2]-r.rest[j+2])
    }
    a.needsUpdate=true
   }
  }
  this.eyes.bind(this.field,c);this.glasses.bind(this.field,c,this.meshes.skin.userData.rig)
  this.hair.bind(this.field,c,this.meshes.skin.userData.rig,combs)
  const attr=this.shirt.geometry.attributes.position
  attr.array.set(this.shirtRest)
  if(this.field.posterior||this.field.body||this.field.character){
   const p=attr.array
   for(let j=0;j<p.length;j+=3)this.field.add(p[j],p[j+1],p[j+2],p,j)
  }
  this.shirtBound.set(attr.array)
  this.knitTransform=null
  attr.needsUpdate=true;this.shirt.geometry.computeVertexNormals()
  this.changed=true
 }
 resize(w,h,dpr){
   let box=this.canvas.getBoundingClientRect()
   w=w||Math.max(1,box.width);h=h||Math.max(1,box.height)
   this.width=w;this.height=h
   let d=dpr||Math.min(window.devicePixelRatio||1,2,Math.sqrt(3200000/(w*h)))
   this.renderer.setPixelRatio(d);this.renderer.setSize(w,h,false)
   this.u.aspectPX.value=this.canvas.width
   this.camera.aspect=w/h;this.frame()
 }
 frame(){
  let {yaw,pitch,zoom,panX,panY}=this.cam,c=this.camera
  // Reserve headroom for both tool trays without changing perspective when dragging a divider.
  const compact=smooth(630,338,this.height)
  const testing=this.mode===4
  const style=this.options.hair&&this.mode===0?this.hair.kind:0
  const tall=style===3||style===5,pony=style===4
  let height=Math.max((testing?365:tall?552:pony?475:405)+31*compact,(testing?235:pony?366:tall?339:266)/c.aspect)/zoom
  const sn=Math.sin(yaw*rad)
  if(this.fitProfile&&Math.abs(sn)>.12){
     const arc=smooth(.12,.83,Math.abs(sn)),cs=Math.cos(yaw*rad)
     const shift=pony?38:tall?24:0
     let lo=Infinity,hi=-Infinity
     function bounds(A,step){
       if(!A)return
       for(let j=0;j<A.length;j+=step){
          if(A[j+1]<-121)continue
          const x=A[j]*cs-(A[j+2]+48+shift)*sn
          if(x<lo)lo=x
          if(x>hi)hi=x
       }
     }
     bounds(this.meshes.skin?.userData.rig?.shape,27)
     if(this.options.hair)bounds(this.hair.body?.geometry.attributes.position.array,99)
     if(hi>lo){
       const w=Math.max(327*c.aspect,231)+.235*(63.7+shift*cs)*c.aspect
       height*=1.+arc*Math.max(0,(hi-lo)/(.908*w)-1.)
       panX+=arc*clamp((lo+hi)*.5-panX,-79,79)
     }
  }
  let dist=height*.5/Math.tan(.5*c.fov*rad)
  const center=v3(0,(testing?-24:tall?-64:pony?1:-9)+compact*2,pony?-86:tall?-72:-48),offset=v3(0,0,dist).applyEuler(new T.Euler(-pitch*rad,yaw*rad,0,'YXZ'))
  c.position.copy(center).add(offset);c.lookAt(center)
  c.translateX(panX);c.translateY(panY)
  c.updateProjectionMatrix();c.updateMatrixWorld(true)
 }
 setMode(mode){
   this.mode=mode;this.changed=true
   if([1,2,3,4].includes(mode))return this.internals()
   return Promise.resolve()
 }
 updateLayer(){
   let {mode:m,u,options:o}=this
   u.mode.value=m;u.cut.value=o.cut;u.span.value=o.span
   let anatomy=!!this.meshes.atlas
   const show=m===0||m===3||m===4||m===5||!anatomy
   this.meshes.skin.visible=show
   if(anatomy)this.meshes.atlas.visible=[1,2,3,4].includes(m)
   let a=anatomy&&m===3?o.opacity:1
   u.surfaceAlpha.value=a
   if(this.meshes.skin.material.transparent!==(a<1)){
    let mat=this.meshes.skin.material
    mat.transparent=a<1;mat.depthWrite=a>=1;mat.needsUpdate=true
   }
   this.glasses.frame.visible=show&&o.specs&&m!==5&&m!==4
   u.showSpecs.value=this.glasses.frame.visible?1:0
   u.hairBoundary.value=o.flowView?(o.flowCut||0):1
   u.hairShade.value=show&&o.hair&&u.hairBoundary.value>0&&m!==5&&m!==4?1:0
   this.hair.mesh.visible=show&&o.hair&&m!==5&&m!==4
   this.shirt.visible=show&&m!==4
   this.eyes.eyes.forEach(g=>g.visible=m!==2)
   this.frame()
 }
 draw(A={},dt=.016,preview=false){
  const U=this.u
  const pivot=v3(0,-49,-78)
  const q=new T.Quaternion().setFromEuler(new T.Euler((A.nod||0)*rad,(A.yaw||0)*rad,(A.roll||0)*rad,'YXZ'))
  this.m.makeRotationFromQuaternion(q)
  const v=pivot.clone().applyQuaternion(q)
  this.m.setPosition(-v.x,pivot.y-v.y+(A.breathe||0)*.33,pivot.z-v.z)
  this.inv.copy(this.m).invert()
  this.group.matrix.copy(this.m);this.group.matrixWorldNeedsUpdate=true
  this.updateLayer()
  if(A.fixate){
    // The target lives outside the moving head. Map the ray into local
    // eye space, including the moving head pivot, roll and camera offset.
    const eye=this.eyes.eyes[0].position.clone().lerp(this.eyes.eyes[1].position,.5).applyMatrix4(this.m)
    const axis=this.camera.position.clone().sub(eye).normalize()
    const steer=new T.Euler(-(A.aimPitch||0)*rad,(A.aimYaw||0)*rad,0,'YXZ')
    axis.applyEuler(steer).transformDirection(this.inv)
    const lock=A.fixate*Math.min(1,Math.max(0,(axis.z-.25)/.39))
    const horizontal=Math.atan2(axis.x,Math.max(.02,axis.z)),vertical=Math.asin(Math.max(-1,Math.min(1,axis.y)))
    // Soft mechanical end stops. The shader supplies binocular convergence.
    const soft=(x,a,b)=>Math.sign(x)*(Math.min(a,Math.abs(x))+(b-a)*Math.tanh(Math.max(0,Math.abs(x)-a)/(b-a)))
    const x=soft((A.gazeX||0)+lock*Math.tan(Math.min(1,Math.max(-1,horizontal))),.245,.409)
    const y=soft((A.gazeY||0)+lock*vertical,.146,.224)
    A={...A,gazeX:x,gazeY:y,lookLift:(1-Math.max(A.blinkL||0,A.blinkR||0))*y*3.9}
  }
  let S=this.meshes.skin
  if(!S.visible&&this.meshes.atlas?.visible&&this.mode!==2)S.userData.rig.pose(A,this.inv.elements,null,true)
  for(let mesh of Object.values(this.meshes))if(mesh.visible){
    let r=mesh.userData.rig;r.pose(A,this.inv.elements,this.mode!==2?S.userData.rig:null)
    let g=mesh.geometry
    g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true
    if(r.kind==='skin')g.boundingSphere=new T.Sphere(v3(0,-52,-60),348)
  }
  if(this.shirt.visible&&!this.knitTransform?.equals(this.m)){
    const cloth=this.shirt.geometry,pos=cloth.attributes.position
    this.knit(this.shirtBound,pos.array,this.m.elements,this.inv.elements,this.ctrl)
    pos.needsUpdate=true;cloth.computeVertexNormals()
    this.knitTransform??=new T.Matrix4()
    this.knitTransform.copy(this.m)
    this.drapeDirty=true
  }
  if(this.drapeDirty&&this.hair.kind>2){
    this.clothVolume.refit(this.shirt.geometry.attributes.position.array)
    this.drapeDirty=false
  }
  this.action=A;this.drawStudy?.()
  this.contacts(A)
  U.pads.value=this.options.pads?1:0;U.oralGap.value=clamp((A.jaw||0)*4.9+(A.part||0)*1.18+(A.sneer||0)*.32)
  U.blink.value=((A.blinkL||0)+(A.blinkR||0))*.5
  U.expression.value=Math.max(A.smile||0,A.raise||0)
  this.eyes.animate(A,this.options.pupil||0)
  U.hairEdge.value.set(this.options.frontEdge||0,this.options.cornerEdge||0,this.options.centerPeak||0,this.options.sideburns||0)
  U.backEdge.value=this.options.napeEdge||0
  U.shortProfile.value=this.hair.edgeProfile?.image||null;U.taperHeight.value=this.options.taperHeight||0
  U.rootTone.value.copy(this.hair.mat.uniforms.hairTint.value)
  U.recession.value=this.hair.kind===1?this.options.recession||0:0;U.styleType.value=this.hair.kind;U.style.value.set(this.options.parting||0,this.options.sweep||0,this.options.fringeLen||0,this.options.bulk||0)
  this.settling=this.hair.update(A,dt,this.options)
  if(U.hairShade.value&&this.hair.kind>=2){
    this.cloud.update(this.hair.kind,this.hair.physics,this.options.spring??1,this.m,this.clothVolume)
  }
  if(preview&&U.hairShade.value)this.hair.preview(()=>this.renderer.render(this.scene,this.camera))
  else this.renderer.render(this.scene,this.camera)
  this.changed=false;this.hasFrame=true
 }
}
