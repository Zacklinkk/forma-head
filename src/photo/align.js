import {drawGuide}from './gnm-guide.js'
import {pins,turnName}from './turn.js'
import {sets}from './checkpoints.js'
import{primary,traces,profileSteps}from './model.js'
import{clamp}from '../rig.js'
import {dragPoint,at} from './head-scan.js'
import {exclusions} from './exclude.js'
import {baseId,browId,paintHead,pointsFor,description,showMask}from './head-overlay.js'

const hi='#ffcc69',blue='#283bf0',green='#007975'
const names=['右瞳孔','左瞳孔','右外眼角','左外眼角','右内眼角','左内眼角','右上眼睑','右下眼睑','左上眼睑','左下眼睑','右眉尾','右眉峰','右眉头','左眉头','左眉峰','左眉尾','鼻根','鼻尖','鼻底','右鼻翼','左鼻翼','右嘴角','左嘴角','上唇缘','唇缝','下唇缘','右颧部','左颧部','右下颌角','左下颌角','右下颌','左下颌','颏底']
const ids=Array.from({length:10},(_,i)=>i)
export function alignImage(el,announce,onEdit){
 let pen=null,display={outline:true,mask:false},im,plot=null,visible=true,overlay=false,zoom=1,dx=0,dy=0,hot=-1,auto=false
 const g=el.getContext('2d'),w=()=>el.clientWidth,h=()=>el.clientHeight
 const scale=()=>im&&Math.min(w()/im.w,h()/im.h)*zoom
 const screen=([x,y])=>[(x-im.w*.5)*scale()+w()*.5+dx,(y-im.h*.5)*scale()+h()*.5+dy]
 const back=(x,y)=>[clamp((x-w()*.5-dx)/scale()+im.w*.5,0,im.w),clamp((y-h()*.5-dy)/scale()+im.h*.5,0,im.h)]
 const local=()=>!im?.profile&&sets[display.detail]
 const markers=()=>im.profile?ids.slice(0,im.points.length):local()?.points||primary
 const head=()=>display.outline&&!local()?plot?.head:null
 const foldID=3000
 const folding=()=>display.fold&&!im?.profile&&!im?.synthetic&&!local()&&!!plot?.turn
 const targets=()=>folding()?pins.filter(j=>!plot.turn[j].hidden):[]
 const spot=k=>k>=foldID?(im.turnEdits?.[k-foldID]||plot?.turn?.[k-foldID]?.p):k>=browId?(im.foreheadEdits?.[k-browId]||im.points[k-browId]):k>=baseId?pointsFor(im,head(),k-baseId):im.points[k]
 const label=i=>i>=foldID?turnName(i-foldID)+'转折':i>=browId?'额头参考点':i>=baseId?description(im,head(),i-baseId):im.profile?profileSteps[i]:names[primary.indexOf(i)]||(local()?.name||'标点')+' · '+i
 // Use the solved camera scale and pupils to frame the reference just like
 // the 3D view. This changes the display transform only, never the observations.
 function match(){
   const p=im?.frame
   if(!p||!w()||!h()||im.profile)return
   const mag=Math.min(w()/231,h()/327)
   zoom=clamp(mag/p.mag/Math.min(w()/im.w,h()/im.h),.39,8)
   const [u,v]=im.points[468],[x,y]=im.points[473]
   dx=mag*63.7*Math.sin(p.yaw)-((u+x-im.w)/2)*scale()
   dy=-12*mag-((v+y-im.h)/2)*scale()
 }
 function resize(){
  const dpr=Math.min(3,window.devicePixelRatio||1)
  el.width=Math.round(w()*dpr);el.height=Math.round(h()*dpr)
  g.setTransform(dpr,0,0,dpr,0,0);if(auto)match();paint()
 }
 function paint(){
  g.clearRect(0,0,w(),h())
  if(!im)return
  let [ox,oy]=screen([0,0])
  g.drawImage(im.image,ox,oy,scale()*im.w,scale()*im.h)
  if(display.reference&&im.gnmGuide){drawGuide(g,im,screen);return}
  if(display.mask)showMask(g,im,screen)
  if(!visible&&!im.profile&&!head()&&!folding())return
  const p=im.points
  const dot=(q,r,fill,border,b=1)=>{
   if(!q)return
   const [x,y]=screen(q);g.beginPath();g.arc(x,y,r,0,2*Math.PI)
   if(fill){g.fillStyle=fill;g.fill()}
   if(border){g.strokeStyle=border;g.lineWidth=b;g.stroke()}
  }
  const line=(seq,points,col,width)=>{
   if((points===p||plot?.measured&&points===plot.xy)&&!im.profile&&im.parts){
     let old=null
     g.beginPath()
     for(const k of seq){
       const t=points[k];if(!t)break
       const masked=[1,4,6].includes(at(im,...p[k]))&&!im.edits?.[k]
       if(masked){old=null;continue}
       const q=screen(t)
       if(old)g.lineTo(...q);else g.moveTo(...q)
       old=q
     }
     g.lineWidth=width;g.strokeStyle=col;g.stroke()
     return
   }
   g.beginPath()
   for(let i of seq){if(!points[i])break;g.lineTo(...screen(points[i]))}
   g.lineWidth=width;g.strokeStyle=col;g.stroke()
  }
  g.lineJoin='round';g.lineCap='round'
  if(im.profile){
   line(ids.slice(0,7),p,green,1.2)
  }else if(visible){
   for(let q of traces){
    line(q,p,'#ffffffbe',2.3)
    line(q,p,green,1.1)
   }
   if(zoom>1.6&&!local())for(let j=0;j<468;j++)if(![1,4,6].includes(at(im,...p[j])))dot(p[j],.95,'#f6fffa99')
  }
  if(plot&&overlay&&(visible||im.profile)){
    if(!im.profile){
     for(let q of traces)line(q,plot.xy,blue,1.45)
    }else line(ids.slice(0,7).map(i=>i+478),plot.xy,blue,1.45)
    for(let j of markers()){
     if(plot.measured&&[1,4,6].includes(at(im,...p[j]))&&!im.edits?.[j])continue
     const q=plot.xy[j+(im.profile?478:0)]
     if(q){line([0,1],[p[j],q],'#24318abe',1);dot(q,2.55,blue,'white')}
    }
  }
  if(head())paintHead({g,image:im,h:head(),screen,hot,dot,lines:overlay,display,compact:w()<285,drag})
  if(visible||im.profile)for(let j of markers()){
    let edit=!!im.edits?.[j],active=j===hot
    const blocked=!im.profile&&[1,4,6].includes(at(im,...p[j]))&&!edit
    if(blocked&&!active){dot(p[j],2.7,'#fcad46','#ffe5bf',1);continue}
    dot(p[j],active?6:im.profile?7:edit?4.5:3.35,active||edit?hi:green,active||edit?'#4a3425':'white',1.25)
    if(im.profile){
     const [x,y]=screen(p[j]);g.font='bold 9.5px sans-serif';g.textAlign='center';g.textBaseline='middle'
     g.fillStyle=active||edit?'#231600':'#fff';g.fillText(j+1,x,y+.8)
    }
  }
  if(folding()){
    const row=plot.turn
    g.save();g.lineJoin='round'
    for(const [width,color]of [[3.4,'#fffdf3cb'],[1.85,'#d23d31']]){
      g.beginPath()
      const pts=row.map((p,j)=>p.hidden?null:screen(spot(j+foldID)))
      for(let j=0;j<row.length;j++){
        const a=pts[j-1],q=pts[j]
        if(!q)continue
        if(!a){g.moveTo(...q);continue}
        // Pass through the dragged anchors. Limit each tangent by its
        // segment length so that a manual corner does not overshoot.
        const knot=(x,y,z)=>{
          const dx=z[0]-x[0],dy=z[1]-x[1]
          const len=Math.hypot(a[0]-q[0],a[1]-q[1])
          const s=Math.min(1/6,.42*len/Math.max(.001,Math.hypot(dx,dy)))
          return [y[0]+s*dx,y[1]+s*dy]
        }
        g.bezierCurveTo(...knot(pts[j-2]||a,a,q),...knot(pts[j+1]||q,q,a),...q)
      }
      g.strokeStyle=color;g.lineWidth=width;g.stroke()
    }
    for(let j of targets()){
       const p=spot(j+foldID),sel=hot===j+foldID,edit=im.turnEdits?.[j]
       dot(p,sel?6.3:edit?5:3.8,edit?'#ffb54e':'#d23d31',sel?'#331417':'#fffefa',1.35)
       if(edit){dot(row[j].p,2.4,'white','#bd3c32');line([0,1],[p,row[j].p],'#cb3b26',1)}
    }
    g.restore()
  }
  if(display.brush&&pen){
   g.beginPath();g.arc(...pen,display.radius,0,Math.PI*2)
   g.lineWidth=3;g.strokeStyle='#ffffffc9';g.stroke()
   g.lineWidth=1.5;g.fillStyle='#e24c7627';g.fill();g.strokeStyle='#e24c76';g.stroke()
  }
  if(hot>=0&&(hot>=foldID?spot(hot):hot<baseId?p[hot]:head())){
   const name=label(hot),[px,py]=screen(spot(hot)),y=py<51?py+30:py-29
   g.font='600 12px sans-serif'
   const width=g.measureText(name).width+17,x=clamp(px,width*.5+3,w()-width*.5-3)
   g.fillStyle='#1a2539';g.beginPath();g.roundRect(x-width*.5,y-12,width,24,6);g.fill()
   g.fillStyle='white';g.textAlign='center';g.textBaseline='middle';g.fillText(name,x,y+.5)
  }
 }
 const position=e=>{const r=el.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 function hit(x,y,finger=false){
  if(display.reference&&im.gnmGuide)return -1
  let m=-1,b=finger?17:11
  const list=visible||im.profile?[...markers()]:[]
  if(head()?.enabled)list.push(...(head().rendered||[]).map(k=>baseId+k),...(head().upper||[]).map(k=>browId+k))
  if(folding())list.push(...targets().map(k=>k+foldID))
  for(let j of list){
   let [u,v]=screen(spot(j)),d=Math.hypot(x-u,y-v)
   if(d<b){m=j;b=d}
  }
  return m
 }
 function center(k=1,x=w()*.5,y=h()*.5){
  if(!im)return
  if(k===0){
    auto=!auto&&!!im.frame&&!im.profile
    zoom=1;dx=dy=0
    if(auto)match()
    paint();return
  }
  auto=false
  const old=zoom
  zoom=clamp(zoom*k,.39,local()?19:8)
  dx=clamp((x-w()/2)*(1-zoom/old)+dx*zoom/old,-.5*im.w*scale(),.5*im.w*scale())
  dy=clamp((y-h()/2)*(1-zoom/old)+dy*zoom/old,-.5*im.h*scale(),.5*im.h*scale())
  paint()
 }
 let drag=null
 el.onwheel=e=>{if(im){e.preventDefault();center(Math.exp(-clamp(e.deltaY,-200,200)*.0028),...position(e))}}
 el.onpointerdown=e=>{
  if(!im||e.button!==0||drag)return
  const [x,y]=position(e)
  if(display.brush&&im.parts&&!e.shiftKey){
    const c=back(x,y)
    if(c[0]<=0||c[1]<=0||c[0]>=im.w||c[1]>=im.h)return
    const mask=exclusions(im)
    if(!mask.begin(c,display.radius/scale()))return announce('已标记 48 笔，可先撤回部分笔迹。')
    hot=-1;pen=[x,y];drag={brush:true,p:e.pointerId,mask}
    el.setPointerCapture(e.pointerId);paint();return
  }
  const id=visible||im.profile||head()||folding()?hit(x,y,e.pointerType!=='mouse'):-1
  // Sequential profile picks may be closer together than the normal drag radius.
  const placing=im.profile&&im.points.length<10&&!e.shiftKey
  hot=placing?-1:id
  drag={id:hot,x,y,ox:dx,oy:dy,placing,p:e.pointerId,pt:hot<0?null:spot(hot)?.slice()}
  el.setPointerCapture(e.pointerId);paint()
 }
 el.onpointermove=e=>{
  if(!im)return
  let [x,y]=position(e)
  if(display.brush&&im.parts&&!e.shiftKey&&(!drag||drag.brush)){
    hot=-1;pen=[x,y];el.style.cursor='crosshair'
    if(drag?.p===e.pointerId)drag.mask.move(back(x,y))
    paint();return
  }
  if(!drag){
   const n=visible||im.profile||head()||folding()?hit(x,y):-1
   if(n!==hot){hot=n;paint()}
   el.style.cursor=im.profile&&im.points.length<10?'crosshair':n<0?zoom>1?'grab':'default':'move';return
  }
  const d=drag
  if(d.p!==e.pointerId||d.brush)return
  if(!d.moved&&Math.hypot(x-d.x,y-d.y)<2.5)return
  d.moved=true
  if(d.id>=0){
   let [px,py]=screen(d.pt)
   if(d.id>=foldID&&folding()){
     const k=d.id-foldID
     ;(im.turnEdits??={})[k]=back(px+x-d.x,py+y-d.y)
   }else if(d.id>=browId&&head()){
     const k=d.id-browId,p=im.points[k],q=back(px+x-d.x,py+y-d.y)
     const t=Math.min(1,head().L.mag*16/Math.max(.1,Math.hypot(q[0]-p[0],q[1]-p[1])))
     ;(im.foreheadEdits??={})[k]=q.map((v,j)=>p[j]+t*(v-p[j]))
   }else if(d.id>=baseId&&head()){
     const k=d.id-baseId
     ;(im.headEdits??={})[k]=dragPoint(im,head(),k,...back(px+x-d.x,py+y-d.y))
   }else if(d.id<baseId){
     im.points[d.id]=[...back(px+x-d.x,py+y-d.y),d.pt[2]||0]
     ;(im.edits??={})[d.id]=true
   }
   paint()
  }else{
   auto=false;dx=clamp(d.ox+x-d.x,-.5*im.w*scale(),.5*im.w*scale())
   dy=clamp(d.oy+y-d.y,-.5*im.h*scale(),.5*im.h*scale());paint()
  }
 }
 function finish(e){
  if(!drag||e.pointerId!==drag.p||!im)return
  const d=drag;drag=null;hot=-1
  if(d.brush){
   pen=null
   if(e.type==='pointercancel')d.mask.back()
   else{d.mask.end();onEdit('exclude')}
   paint();return
  }
  let commit=d.moved&&d.id>=0
  if(d.placing&&!d.moved&&e.type!=='pointercancel'&&im.points.length<10){
    let p=back(d.x,d.y)
    if(p[0]>0&&p[0]<im.w&&p[1]>0&&p[1]<im.h){
     im.points.push(p);commit=true
    }else announce('请在照片内部标点')
  }
  paint();if(commit)onEdit(d.id>=foldID?'fold':d.id>=baseId&&d.id<foldID?'head':'face')
 }
 el.onpointerup=el.onpointercancel=finish
 el.onpointerleave=()=>{if(!drag&&(hot>=0||pen)){hot=-1;pen=null;paint()}}
 return {
  choose(photo){pen=null;drag=null;plot=null;im=photo;hot=-1;dx=dy=0;zoom=1;auto=true;resize()},
  frame(){auto=true;match();paint()},
  focus(points){
    hot=-1;drag=null;pen=null
    if(!im)return
    if(!points?.length){zoom=1;dx=dy=0;auto=true;match();paint();return}
    const group=points.map(k=>im.points[k]).filter(q=>q&&q[0]>=0&&q[0]<=im.w&&q[1]>=0&&q[1]<=im.h)
    if(!group.length)return
    const bounds=k=>[Math.min(...group.map(t=>t[k])),Math.max(...group.map(t=>t[k]))]
    const [l,r]=bounds(0),[t,b]=bounds(1)
    const factor=Math.min(w()/Math.max(r-l,12),h()/Math.max(b-t,12))
    auto=false;zoom=clamp(.71*factor/Math.min(w()/im.w,h()/im.h),1.35,19)
    dx=(im.w-l-r)*.5*scale();dy=(im.h-t-b)*.5*scale();paint()
  },
  clearPoints(points){
    if(!im?.original||!im.edits||!points?.length)return
    let changed=false
    for(const k of points)if(im.edits[k]){im.points[k]=[...im.original[k]];delete im.edits[k];changed=true}
    if(changed){hot=-1;paint();onEdit('face')}
  },
  show(frame,dots,compare,opt=display){
    plot=frame;display=opt;visible=dots;overlay=compare
    if(hot>=foldID?!folding():hot>=baseId&&!head())hot=-1
    paint()
    if(typeof __FORMA_TEST__!=='undefined'&&__FORMA_TEST__)el.probe=()=>({fold:targets().map(j=>[j,...screen(spot(j+foldID))]),active:display.detail,points:(im?markers():[]).map(k=>[k,...screen(spot(k)),!!im.edits?.[k]]),head:head()?{points:head().points,handles:(head().rendered||[]).map(k=>[k,...screen(spot(baseId+k))]),obs:head().obs}:null})
  },resize,zoom:center,
  undo(){im.turnEdits={};im.headEdits={};im.foreheadEdits={};if(im.profile){im.points.pop();im.edits={}}else{im.points=structuredClone(im.original);im.edits={}}hot=-1;paint();onEdit()}
 }
}
