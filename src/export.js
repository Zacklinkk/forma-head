import * as T from 'three'
import {onShoulder}from './lib/drape.js'
import {bakeLook}from './photo/color.js'
import {shapeStrands,hairMap,hairUV} from './lib/strand-bake.js'
import {smooth}from './rig.js'
function thinStrand(mesh,a,d){
 if(!(d>.001))return false
 const p=mesh.attributes.position,x=Math.abs(p.getX(a)),y=p.getY(a),z=p.getZ(a)
 const side=1-smooth(48,76,x),front=smooth(-128,-24,z)
 const crown=smooth(-163,-94,z)*smooth(20+.26*x,66+.34*x,y)
 const arch=front*side*smooth(8,44,y)
 const loss=Math.min(.985,.23+.72*Math.max(crown,arch)+.035*side)
 return mesh.attributes.strand.getY(a)<smooth(.05,1,d)*loss
}
export function download(blob,name){
 let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
}
async function pixels(canvas,type='image/png'){
 let blob=await new Promise((r,e)=>canvas.toBlob(b=>b?r(b):e(Error('画布编码失败')),type,.95))
 return blob
}
export async function snapshot(s){
 let w=s.width,h=s.height,b=s.renderer.getPixelRatio(),d=Math.min(3,2432/Math.max(w,h))
 let t=document.createElement('canvas'),g=t.getContext('2d')
 try{
   s.resize(w,h,d);s.renderer.render(s.scene,s.camera)
   t.width=s.canvas.width;t.height=s.canvas.height
   let c=getComputedStyle(document.querySelector('#view'))
   let x=t.width*.48,y=t.height*.39
   let bg=g.createRadialGradient(x,y,0,x,y,Math.max(t.height,t.width)*.883)
   bg.addColorStop(0,c.getPropertyValue('--c1').trim());bg.addColorStop(.44,c.getPropertyValue('--c2').trim());bg.addColorStop(1,c.getPropertyValue('--c3').trim())
   g.fillStyle=bg;g.fillRect(0,0,t.width,t.height);g.drawImage(s.canvas,0,0)
   download(await pixels(t),'Forma-肖像.png')
 }finally{s.resize(w,h,b)}
}
// glTF 2.0 mesh snapshot. Emit actual vertices after deformation, with one PBR material per object.
export async function outputModel(s){
 const gltf={asset:{version:'2.0',generator:'Forma · 相形',copyright:'Anatomical meshes adapted from Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0 / BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan. Adaptations licensed CC BY-SA 4.0. See scene extras.'},scene:0,scenes:[{name:'Forma',nodes:[],extras:{units:'m',mode:s.mode,source:'https://github.com/Z-Anatomy/Models-of-human-anatomy',license:'https://creativecommons.org/licenses/by-sa/4.0/',changes:'Selected, registered, deformed head, muscles, dentition and cranial geometry.'}}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[]}
 const chunks=[];let total=0
 function view(b,target){
  let idx=gltf.bufferViews.length
  gltf.bufferViews.push({buffer:0,byteOffset:total,byteLength:b.byteLength,...(target?{target}:{})})
  chunks.push(b);total+=b.byteLength
  let pad=(4-b.byteLength%4)%4;if(pad){chunks.push(new Uint8Array(pad));total+=pad}
  return idx
 }
 function insert(a,N,index=false,pos=false){
  const vi=view(a,index?34963:34962)
  let obj={bufferView:vi,componentType:a instanceof Uint32Array?5125:5126,count:a.length/N,type:['','SCALAR','VEC2','VEC3','VEC4'][N]}
  if(pos){
    let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
    for(let i=0;i<a.length;i+=3)for(let j=0;j<3;j++){min[j]=Math.min(min[j],a[i+j]);max[j]=Math.max(max[j],a[i+j])}
    Object.assign(obj,{min,max})
  }
  return gltf.accessors.push(obj)-1
 }
 let tex=s.u.complexion.value.image
 if(s.meshes.skin.visible){
  let cv=document.createElement('canvas');cv.width=tex.width;cv.height=tex.height;const ctx=cv.getContext('2d')
  ctx.drawImage(tex,0,0);if(s.u.alternate.value>0){ctx.globalAlpha=s.u.alternate.value;ctx.drawImage(s.u.complexionAlt.value.image,0,0)}
  bakeLook(ctx,s)
  gltf.images=[{bufferView:view(new Uint8Array(await (await pixels(cv,'image/jpeg')).arrayBuffer())),mimeType:'image/jpeg'}]
  gltf.textures=[{source:0}]
 }
 let hairIndex=-1
 if(s.hair.mesh.visible){
  const canvas=hairMap(s.hair.mat.uniforms.fibers.value)
  const bytes=new Uint8Array(await (await pixels(canvas)).arrayBuffer())
  gltf.images??=[];gltf.textures??=[]
  let source=gltf.images.push({bufferView:view(bytes),mimeType:'image/png'})-1
  hairIndex=gltf.textures.push({source})-1
 }
 s.scene.updateMatrixWorld(true)
 s.scene.traverseVisible(o=>{
   if(!o.isMesh||o.userData.noExport)return
   const mesh=o.geometry,n=mesh.attributes.position.count
   if(o.name==='Brows')mesh.computeVertexNormals()
   let p=new Float32Array(3*n),nor=new Float32Array(3*n),rgb=new Float32Array(3*n)
   const q=new T.Vector3(),normal=new T.Matrix3().getNormalMatrix(o.matrixWorld)
   const name=o.name,skin=name==='skin',hair=name==='Parted groom',eye=name.startsWith('Eye.'),lens=name==='Lens',shirt=name==='Soft cotton'
   if(eye&&s.mode===2)return
   let material=o.material.uniforms,indices=[]
   const d=o.userData.rig?.data
   const hairPose=hair?shapeStrands(mesh,s.options,material.sway.value):null
   const alt=mesh.attributes.zone,kind=mesh.userData.kind
   for(let j=0;j<n;j++){
     (hair?q.fromArray(hairPose,j*3):q.fromBufferAttribute(mesh.attributes.position,j)).applyMatrix4(o.matrixWorld)
     const zone=alt?.getX(j)||0
     if(hair&&zone>.5&&kind>2.5){
       const k=j*3
       onShoulder(q,hairPose[k],hairPose[k+1],hairPose[k+2],mesh.attributes.position.getY(j),zone,s.clothVolume)
     }
     q.multiplyScalar(.001).toArray(p,3*j)
     q.fromBufferAttribute(mesh.attributes.normal,j).applyMatrix3(normal).normalize()
     if(q.lengthSq()<.001)q.set(0,1,0)
     q.toArray(nor,3*j)
     let color=[1,1,1]
     if(d?.ID){
       let id=d.ID[j],a=d.ao[j]/255
       if(id>=250)color=[.99,.78,.36]
       else if(id<=21||id>=158&&id<=165)color=[.95,.89,.77]
       else if(id<31||id>=166&&id<=170||id>=231&&id<=237)color=[.57,.81,.8]
       else if(id<=58)color=[.99,.96,.91]
       else if(id>=120&&id<=121)color=[.85,.73,.6]
       else color=[.8,.3,.25]
       color=color.map(x=>x*(.69+.31*a))
     }else if(hair)color=material.hairTint.value.toArray().map(k=>k*(.65+mesh.attributes.strand.getY(j)*.53))
     else if(name==='Brows'){let t=mesh.attributes.uv.getX(j);color=[.071+.145*t,.052+.119*t,.049+.098*t]}
     else if(eye){
      const opt=material.gaze.value,sign=material.eyeSign.value
      const X=mesh.attributes.position.getX(j),Y=mesh.attributes.position.getY(j),Z=mesh.attributes.position.getZ(j)
      const dx=X-(opt.x-.015*sign)*Z,dy=Y-opt.y*Z
      const d=Z>0?Math.hypot(dx,dy)*2.134/material.irisScale.value:3.
      color=d<material.dilation.value?[.045,.027,.023]:d<.884?[.235,.15,.09]:d<1.012?[.125,.088,.06]:[.854,.806,.774]
     }else if(name==='Canthus'||name==='Conjunctiva')color=[.50,.244,.207]
     else if(name==='Oral lining')color=[.236,.077,.083]
     else if(shirt)color=material.shirtColor.value.toArray()
     else if(!skin&&!lens)color=material.tint?.value?.toArray()||[.14,.11,.09]
     for(let k=0;k<3;k++)rgb[3*j+k]=Math.pow(Math.max(0,color[k]),2.2)
   }
   let idx=mesh.index?.array
   for(let j=0;j<(idx?.length||n);j+=3){
    let a=idx?idx[j]:j
    if(hair&&kind===1&&(j<mesh.userData.baseCount||thinStrand(mesh,a,s.options.recession)))continue
    if(name==='Brows'&&mesh.attributes.uv.getY(a)<.08)continue
    if(d?.ID&&d.ID[a]>=250&&!(s.mode===4?s.options.sectionPads:s.options.pads))continue
    if(d?.ID&&s.mode===2){
     const id=d.ID[a];if(id>58&&!(id>=158&&id<=170||id>=231&&id<=237))continue
    }
    indices.push(a,idx?idx[j+1]:j+1,idx?idx[j+2]:j+2)
   }
   let attrs={POSITION:insert(p,3,false,true),NORMAL:insert(nor,3)}
   let pbr={baseColorFactor:[1,1,1,lens?.055:material.rimAlpha?.value??1.],roughnessFactor:eye?.18:hair?.52:.64,metallicFactor:name==='Titanium rim'?.74:0}
   if(skin){
     pbr.baseColorTexture={index:0};attrs.TEXCOORD_0=insert(Float32Array.from(d.UV,x=>x/65535),2)
   }else{
     const factor=s.mode===0?s.u.monochrome.value:0.
     if(factor)for(let j=0;j<rgb.length;j+=3){
       const y=.28*rgb[j]+.56*rgb[j+1]+.16*rgb[j+2]
       for(let k=0;k<3;k++)rgb[j+k]+=factor*(y-rgb[j+k])
     }
     attrs.COLOR_0=insert(rgb,3)
   }
   if(hair){
     pbr.baseColorTexture={index:hairIndex}
     attrs.TEXCOORD_0=insert(hairUV(mesh),2)
   }
   const mat=gltf.materials.push({name,doubleSided:hair||shirt||['Oral lining','Conjunctiva','Lashes','Brows'].includes(name),...(hair?{alphaMode:'MASK',alphaCutoff:.36}:{}),...(lens||pbr.baseColorFactor[3]<.996?{alphaMode:'BLEND'}:{}),pbrMetallicRoughness:pbr})-1
   const im=gltf.meshes.push({name,primitives:[{attributes:attrs,indices:insert(new Uint32Array(indices),1,true),material:mat}]})-1
   gltf.scenes[0].nodes.push(gltf.nodes.push({name,mesh:im})-1)
 })
 gltf.buffers.push({byteLength:total})
 let json=new TextEncoder().encode(JSON.stringify(gltf)),pad=(4-json.length%4)%4
 const bytes=new Uint32Array([0x46546c67,2,12+8+json.length+pad+8+total,json.length+pad,0x4e4f534a])
 download(new Blob([bytes,json,new Uint8Array(pad).fill(32),new Uint32Array([total,0x004e4942]),...chunks],{type:'model/gltf-binary'}),'Forma-静态头部.glb')
}

