import {browGroup,screenGuide,guideLines,browDrag}from './lib/brow-ui.js'
import {combPick}from './lib/comb.js'
import {pointerWindow} from './tuning.js'
import {sideValue,isPaired} from './cranial.js'
import * as T from 'three'
import {clamp,smooth,rad,shapeKeys} from './rig.js'
import {v3} from './features.js'
import {labels,parts,$,all,defaultControls,spec,val} from './control.js'
import {points,groups}from './lib/handles.js'
import {responses}from './lib/handle-data.js'
import {projectDrag}from './lib/project-drag.js'
import {nullspaceDrag}from './lib/nullspace-drag.js'
groups[8]=browGroup
const growsUp=['upperLip','bridge','malar','lips','browBone','eyeSize','cheekFill','upperLid','lowerLid','underEye','browInner','browArch','browTail','lipSupport','lipSide','eversion','lowerEversion','mentalPad','jawEdge','ramus','crown','foreheadHeight','earTop','earRim','earBowl','earTilt','maxilla','jowl']
const growsDown=['lowerLip','chin','neckLength','earLobe','submental','columella','noseLength','lipCurve','jawDrop']
const backward=['occiput','occiputHigh','occiputLow','nape','neckDepth','gonialShape']
const forward=['upperDepth','lowerDepth','foreheadDepth','neckFront','throat','tip','chinOut','cornerDepth','wingZ','earForward']
function movement(h,dx,dy,a,key){
 const side=Math.abs(a)>.59
 let k=key||h.key
 if(!key){
  if(h.vertical&&Math.abs(dy)>Math.abs(dx))k=h.vertical
  else if(h.profile&&side)k=h.profile
  else if(h.key==='mouthWidth'&&Math.abs(dy)>Math.abs(dx))k='cornerLevel'
  else if(side&&(h.key==='nasal'||h.key==='chin'))k=h.key==='nasal'?'tip':'chinOut'
 }
 let dl=dx*h.sign
 if(backward.includes(k))dl=side?dx*Math.sign(a):-dy
 else if(forward.includes(k))dl=side?-dx*Math.sign(a):-dy
 else if(growsDown.includes(k))dl=dy
 else if(h.vertical===k||growsUp.includes(k)||k==='cornerLevel')dl=-dy
 else if(k==='nasal')dl=Math.abs(dy)>=Math.abs(dx)?-dy:dx
 return {key:k,dl}
}
export function interactions(app){
 const {stage:s,motion,ui}=app,canvas=s.canvas,markers=$('#markers'),ray=new T.Raycaster()
 const screen=new T.Vector2(),fwd=v3(),normMat=new T.Matrix3()
 let drag=null,active=new Map(),lastDistance=0,handles=[],temp=v3(),tempN=v3(),cLast=''
 function updateMarkers(){
  let current=ui.tool,pg=ui.tab==='shape'?ui.pages.shape:0
  let tag=current+'-'+pg
  if(tag!==cLast){
    cLast=tag;handles=[];markers.replaceChildren()
    if(current==='pinch'){
     let r=s.meshes.skin.userData.rig,R=r.rest
     for(let [key,x,y,z,vertical,profile,point,edge] of (groups[pg]||points))for(let sign of x?[1,-1]:[1]){
      const jac=responses[[groups[pg]?pg:0,key,sign].join(':')]
      let d=1e7,id=jac?.id||0
      for(let i=0;i<R.length;i+=3){
       if(pg===8||jac)break
       let a=(R[i]-x*sign)**2+(R[i+1]-y)**2+(R[i+2]-z)**2
       if(a<d){d=a;id=i}
      }
      const el=document.createElement('button')
      el.className='handle';el.dataset.point=key;el.dataset.sign=sign;el.dataset.title=labels[key];el.setAttribute('aria-label',labels[key]+(x?(sign>0?' · 左':' · 右'):''))
      el.dataset.handle=handles.length
      markers.append(el);handles.push({key,el,id,sign,x,y,z,vertical,profile,point,edge,jac})
     }
    }else if(current==='brush'||current==='comb')markers.innerHTML='<div class="brushcircle" hidden></div>'
  }
  if(current==='pinch'){
   const r=s.meshes.skin.userData.rig
   normMat.getNormalMatrix(s.group.matrixWorld)
   if(pg===8)guideLines(markers,s,ui,app.get().side,ui.browPoint)
   for(let b of handles){
    if(pg===8)screenGuide(s,b,ui,temp,ui.browPoint)
    else temp.fromArray(r.pos,b.id).applyMatrix4(s.group.matrixWorld)
    tempN.fromArray(r.norm,b.id).applyMatrix3(normMat)
    let viewDir=fwd.copy(s.camera.position).sub(temp).normalize()
    let visible=tempN.dot(viewDir)>-.21||b.key==='eyeSize'||b.key==='lips'||b.key==='bridge'
    let angle=(s.cam.yaw-(motion.lastA.yaw||0))*rad
    let lateral=Math.sin(angle)
    if(b.x&&b.sign*lateral<-.59)visible=false
    const back=backward.includes(b.key)&&b.key!=='gonialShape'
    const profile=Math.abs(lateral)>.59
    if(pg===8)visible=Math.cos(angle)>.03&&b.sign*lateral>=-.59&&(!b.edge||b.point===ui.browPoint)
    else if(pg===6){
      if(back)visible=Math.cos(angle)<.15
      else if(b.key==='crown')visible=s.cam.pitch>-13
      else if(b.key==='neckWidth'||b.key==='skullWidth')visible=!b.x||b.sign*lateral>-.44
      else if(Math.cos(angle)>.16&&b.key!=='neckDepth')visible=true
    }else if(pg===7)visible=b.sign*lateral>-.03
    else if(Math.cos(angle)<-.15&&!['ears','masseter','mandible'].includes(b.key))visible=false
    if((pg===1||pg===2||pg===3)&&Math.cos(angle)>.46)visible=true
    if(pg===4&&Math.cos(angle)>.66)visible=true
    if(app.get().side&&isPaired(b.key)&&b.sign!==app.get().side)visible=false
    if(b.key==='ears'&&Math.cos(angle)<-.8)visible=false
    temp.project(s.camera)
    let x=(temp.x+1)*s.width*.5,y=(1-temp.y)*s.height*.5
    if(pg===8&&b.edge)y+=b.edge===1?-12:12
    b.el.hidden=!visible||ui.compare||x<4||y<4||x>s.width-4||y>s.height-4
    b.el.classList.toggle('precision',pg!==0)
    b.el.style.zIndex=(drag?.h===b?'9':b.edge?'3':'1')
    b.el.style.transform='translate3d('+(x-14.5)+'px,'+(y-14.5)+'px,0)'
    let feature=b.key
    if(Math.abs(lateral)>.59){if(feature==='nasal')feature='tip';if(feature==='chin')feature='chinOut'}
    if(b.profile&&profile)feature=b.profile
    b.el.dataset.title=b.vertical&&b.key!==b.vertical?labels[feature]+' ↔ · '+labels[b.vertical]+' ↕':b.key==='mouthWidth'?'嘴角高度 ↕ · 嘴唇宽度 ↔':labels[feature]
   }
  }
 }
 function hit(e){
  let b=canvas.getBoundingClientRect()
  screen.set(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height)
  ray.setFromCamera(screen,s.camera)
  if(ui.tab==='anatomy'&&[1,2,3].includes(ui.mode)&&s.meshes.atlas){
    const bMode=ui.mode===2||(ui.mode===3&&screen.x*.5+.5>=s.options.cut+s.options.span)
    const list=ray.intersectObjects([s.meshes.atlas,s.meshes.oral],false)
    for(const ins of list){
     let id=ins.object.userData.rig.data.ID[ins.face.a]
     if(id>=250&&!s.options.pads)continue
     if(bMode&&!(id<=58||(id>=158&&id<=170)||(id>=231&&id<=237)))continue
     return {id,group:parts.findIndex(q=>q[2].includes(id)),name:ins.object.userData.rig.head.parts.find(q=>q.id===id)?.name||''}
    }
    return null
  }
  return ray.intersectObject(s.meshes.skin,false)[0]
 }
 function pxScale(center){
  let h=center.distanceTo(s.camera.position)
  return 2*h*Math.tan(.5*s.camera.fov*rad)/s.height
 }
 function brushPreview(e){
  if(ui.tool!=='brush'&&ui.tool!=='comb')return
  let c=$('.brushcircle');if(!c)return
  const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top
  const size=ui.tool==='comb'?app.get().values.combRadius:app.get().values.radius
  let d=2*size/(ui.tool==='comb'?2*s.camera.position.distanceTo(s.group.position)*Math.tan(.5*s.camera.fov*rad)/s.height:367/(s.height*s.cam.zoom))
  c.hidden=false;c.style.width=c.style.height=d+'px';c.style.transform='translate('+(x-d/2)+'px,'+(y-d/2)+'px)'
 }
 function down(e){
   if(!app.ready||e.button>2)return
   e.preventDefault();app.close()
   let b=canvas.getBoundingClientRect()
   const x=e.clientX-b.left,y=e.clientY-b.top
   active.set(e.pointerId,{x,y})
   e.currentTarget.setPointerCapture(e.pointerId)
   if(active.size>=2){
     let [a,c]=Array.from(active.values())
     lastDistance=Math.hypot(a.x-c.x,a.y-c.y)
     if(drag?.changed)app.record(drag.old)
     drag=null;return
   }
   let kind=ui.tool,state=app.get(),handle=e.target.closest('[data-handle]'),h
   if(e.button!==0||(e.shiftKey&&kind!=='brush'))kind='pan'
   else if(kind==='pinch'&&handle){h=handles[Number(handle.dataset.handle)]}
   else if(kind==='pinch'&&!handle)kind='orbit'
   drag={x,y,kind,old:structuredClone(state),cam:{...s.cam},h,id:e.pointerId,moved:false,changed:false}
   if(kind==='comb'){
     const skin=hit(e)
     const pick=combPick(s,ray.ray,skin?.distance)
     if(!pick){drag.kind='orbit';return}
     drag.brush={anchor:pick.anchor,vec:[0,0,0],radius:state.values.combRadius,mirror:state.flags.combMirror}
     drag.norm=pick.normal;drag.scale=2*pick.depth*Math.tan(.5*s.camera.fov*rad)/s.height
   }
   if(kind==='brush'){
     const i=hit(e)
     if(!i?.face){drag.kind='orbit';return}
     let center=s.group.worldToLocal(i.point.clone())
     let n=i.normal?.clone()||i.face.normal.clone()
     if(center.y<-191){app.toast('请选择头部或颈部');drag.kind='orbit';return}
     // The brush lives in the neutral pose. Convert the point on the currently
     // speaking face back through the same triangle and its barycentric coordinates.
     const mesh=i.object.userData.rig,ids=[i.face.a,i.face.b,i.face.c].map(j=>mesh.scatter?.[j]??j)
     const posed=ids.map(j=>v3().fromArray(mesh.pos,j*3)),unposed=ids.map(j=>v3().fromArray(mesh.shape,j*3))
     const weights=new T.Triangle(...posed).getBarycoord(center,v3())
     if(weights){
      center.setScalar(0)
      for(let i=0;i<3;i++)center.addScaledVector(unposed[i],weights.getComponent(i))
     }
     const B={center:center.toArray(),vec:[0,0,0],radius:state.values.radius,mirror:state.flags.symmetry}
     drag.brush=B;drag.norm=n.normalize();drag.scale=pxScale(i.point)
   }
   if(h&&h.point!==undefined){
     if(h.point!==ui.browPoint){ui.browPoint=h.point;app.refresh(false)}
     drag.brow=browDrag(s,h,app,drag.old)
   }
   if(h&&!drag.brow){
     const sinYaw=Math.abs(Math.sin((s.cam.yaw-(motion.lastA.yaw||0))*rad))
     if((e.altKey||state.flags.lockFront)&&sinYaw>.34){
       drag.response=nullspaceDrag(s,h,drag.old,ui,app,labels,val)
     }
     if(!drag.response)drag.response=projectDrag(s,h,h.jac,drag.old,ui,app,sinYaw>.59,labels,val)
   }
   if(h)h.el.classList.add('hot')
   canvas.classList.add('held')
 }
 function move(e){
   if(!app.ready)return
   let b=canvas.getBoundingClientRect()
   const x=e.clientX-b.left,y=e.clientY-b.top
   if(active.has(e.pointerId))active.set(e.pointerId,{x,y})
   if(active.size>=2){
    let [a,c]=Array.from(active.values()),d=Math.hypot(a.x-c.x,a.y-c.y)
    if(lastDistance>0)app.zoom(d/lastDistance)
    lastDistance=d;return
   }
   if(ui.tool==='brush'||ui.tool==='comb')brushPreview(e)
   let state=app.get()
   if(!drag||drag.id!==e.pointerId){
    if(state.flags.follow)motion.look={x:(x/b.width-.5)*.53,y:(.45-y/b.height)*.42,until:app.now()+1.1}
    return
   }
   let dx=x-drag.x,dy=y-drag.y
   if(!drag.moved&&Math.hypot(dx,dy)<2)return
   drag.moved=true
   let {cam,old,kind,h}=drag,mult=clamp(780/b.height,.55,2.35)
   if(kind==='orbit'){
    s.cam.yaw=(cam.yaw-dx*.32*mult)%360;s.cam.pitch=clamp(cam.pitch+dy*.27*mult,-55,66)
    app.camera()
   }else if(kind==='pan'){
    let q=378/(s.height*cam.zoom)
    s.cam.panX=clamp(cam.panX-dx*q,-190,190);s.cam.panY=clamp(cam.panY+dy*q,-172,172)
   }else if(kind==='head'){
    app.param('yaw',old.values.yaw+dx*mult*.27,false)
    app.param('nod',old.values.nod+dy*mult*.21,false)
    drag.changed=true
   }else if(kind==='pinch'&&h){
    const a=Math.sin((cam.yaw-(motion.lastA.yaw||0))*rad)
    const response=drag.brow||drag.response
    if(response){response(dx,dy);drag.changed=true;return}
    // The two directions of a landmark are independent. Preserve the same
    // material start value for both, with a small tremor deadband per axis.
    if(h.vertical&&h.vertical!==h.key){
     const horizontal=h.profile&&Math.abs(a)>.59?h.profile:h.key
     const update=(k,x,y)=>{
       const start=sideValue(old.values,k,old.side)
       const {dl}=movement(h,x,y,a,k)
       const [lo,hi,step]=pointerWindow(k,start,ui)
       const v=clamp(start+(Math.abs(dl)>1?dl:0)*mult*(hi-lo)/168,lo,hi)
       const value=Math.abs(dl)>1?+(Math.round((v-lo)/step)*step+lo).toFixed(3):start
       if(Math.abs(dl)>1||drag.changed)app.param(k,value)
       return labels[k]+' '+val(k,value)
     }
     app.pin(update(horizontal,dx,0)+'  ·  '+update(h.vertical,0,dy))
     drag.changed=true;return
    }
    const {key:k,dl}=movement(h,dx,dy,a,drag.locked)
    if(!drag.locked&&Math.hypot(dx,dy)>4)drag.locked=k
    const start=sideValue(old.values,k,old.side),[lo,hi,step]=pointerWindow(k,start,ui),n=clamp(start+dl*mult*(hi-lo)/168,lo,hi)
    app.param(k,+((Math.round((n-lo)/step)*step)+lo).toFixed(3));drag.changed=true
    app.pin(labels[k]+'   '+val(k,n))
   }else if(kind==='comb'&&drag.brush){
    const d=drag.brush
    if(old.combs.length>=64){app.toast('已记录 64 笔，可以退回或清除梳理');return}
    let v=ui.combMode?drag.norm.clone().multiplyScalar(ui.combMode===2?-1:1):v3(dx,-dy,0).applyQuaternion(s.camera.quaternion).transformDirection(s.inv)
    const dist=drag.scale*state.values.combStrength*Math.hypot(dx,dy)
    v.multiplyScalar(d.radius*.589*Math.tanh(dist/(d.radius*.589)))
    if(d.mirror&&Math.abs(d.anchor[0])<2)v.x=0
    d.vec=v.toArray()
    state.combs=[...old.combs,d]
    drag.changed=true;app.dirty()
   }else if(kind==='brush'&&drag.brush){
    const d=drag.brush
    if(old.brushes.length>=48){app.toast('已达到 48 笔，可先撤销或清除推拉');return}
    let a=(e.shiftKey||state.flags.normal)?drag.norm.clone().multiplyScalar(-dy):v3(dx,-dy,0).applyQuaternion(s.camera.quaternion).transformDirection(s.inv).multiplyScalar(Math.hypot(dx,dy))
    a.multiplyScalar(drag.scale*state.values.strength).clampLength(0,d.radius*.235)
    if(d.mirror&&Math.abs(d.center[0])<2)a.x=0
    d.vec=a.toArray()
    state.brushes=[...old.brushes,d]
    drag.changed=true;app.dirty()
   }
   s.changed=true
 }
 function up(e){
   active.delete(e.pointerId)
   if(drag&&drag.id===e.pointerId){
    if(!drag.moved&&ui.tab==='anatomy'&&ui.pages.anatomy===0&&s.meshes.atlas){
     let x=hit(e)
     if(x?.group>=0)app.part(x.group,true)
     else if(x?.name)app.toast(x.name)
    }
    if(drag.h){drag.h.el.classList.remove('hot');app.pin('')}
    if(drag.changed)app.record(drag.old)
    if(drag.changed&&drag.kind==='comb')app.refresh(false)
    drag=null
   }
   if(!active.size)canvas.classList.remove('held')
 }
 markers.addEventListener('keydown',e=>{
   const h=handles[Number(e.target.closest('[data-handle]')?.dataset.handle)]
   if(!h||!e.key.startsWith('Arrow'))return
   e.preventDefault()
   let old=structuredClone(app.get()),delta=e.shiftKey?.1:.02
   const along=e.key==='ArrowUp'||e.key==='ArrowDown'
   const k=along&&h.vertical?h.vertical:h.key
   const [min,max]=pointerWindow(k,sideValue(old.values,k,old.side),ui)
   const v=clamp(sideValue(old.values,k,old.side)+(e.key==='ArrowUp'||e.key==='ArrowRight'?delta:-delta),min,max)
   app.param(k,Math.round(v*100)/100);app.record(old)
   app.pin(labels[k]+'   '+val(k,v),1200)
 })
 for(let el of [canvas,markers]){
  el.addEventListener('pointerdown',down)
  el.addEventListener('pointermove',move)
  el.addEventListener('pointerup',up)
  el.addEventListener('pointercancel',up)
  el.addEventListener('contextmenu',e=>e.preventDefault())
  el.addEventListener('wheel',e=>{e.preventDefault();app.zoom(Math.exp(-e.deltaY*.00125))},{passive:false})
 }
 canvas.addEventListener('dblclick',()=>{if(ui.tool==='head')app.straight();else app.front()})
 canvas.addEventListener('pointerleave',()=>{let c=$('.brushcircle');if(c)c.hidden=true})
 const line=$('#slice')
 let base
 line.onpointerdown=e=>{base=app.stage.options.flowCut?null:structuredClone(app.get());line.setPointerCapture(e.pointerId);e.preventDefault()}
 line.onpointermove=e=>{
  if(line.hasPointerCapture(e.pointerId)){
   let box=canvas.getBoundingClientRect()
   const v=clamp((e.clientX-box.left)/box.width,.08,.92)
   if(app.stage.options.flowCut){ui.guideCut=v;app.setLayer()}
   else app.param('cut',v)
  }
 }
 line.onlostpointercapture=()=>{if(base)app.record(base);base=null}
 line.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault()
    if(app.stage.options.flowCut){ui.guideCut=clamp(ui.guideCut+(e.key==='ArrowRight'?.025:-.025),.08,.92);app.setLayer();return}
    let b=structuredClone(app.get());app.param('cut',clamp(b.values.cut+(e.key==='ArrowRight'?.025:-.025),.08,.92));app.record(b)}}
 return updateMarkers
}
