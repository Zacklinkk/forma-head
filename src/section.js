import {Vector3,Vector4} from 'three'
import {measures} from './lib/section-data.js'
import {clamp,rad} from './rig.js'
const vec=(...p)=>new Vector3(...p)
const PALETTE={
 skin:['#ffdec7','#99563e'],bone:['#f7e3bb','#805c3d'],cart:['#7fdad6','#287b82'],muscle:['#df7966','#873933'],oral:['#b45661','#68292c'],tooth:['#fffcef','#977863'],pad:['#ffd774','#b47c22'],fascia:['#f1c6b7','#b67972'],eye:['#e1e9f4','#4f6881']
}
const KIND=id=>id===-1?'skin':id<22||id>=158&&id<=165?'bone':id<31||id>=166&&id<=170||id>=231&&id<=237?'cart':id<=58?'tooth':id<=61?'oral':id>=250?'pad':id===120||id===121?'fascia':'muscle'
const V=()=>vec()
function anchor(stage,data,m='pos'){
 let [key,index,weight]=data
 let P=stage.meshes[key].userData.rig[m],a=V(),q=V()
 for(let j=0;j<index.length;j++)a.addScaledVector(q.fromArray(P,3*index[j]),weight[j])
 return a
}
export function evaluateSection(s,ui){
 const ref=measures[ui.section]
 const a=anchor(s,ref.origin),b=anchor(s,ref.end)
 const ar=anchor(s,ref.origin,'rest'),br=anchor(s,ref.end,'rest')
 const line=b.clone().sub(a).normalize()
 let normal=ref.axis?vec(0,1,0):vec(1,0,0)
 if(Math.abs(normal.dot(line))>.97)normal=vec(0,0,1)
 normal.addScaledVector(line,-line.dot(normal)).normalize().applyAxisAngle(line,(ui.sliceAngle||0)*rad)
 let up=ref.axis?vec(0,0,1):vec(0,1,0)
 if(Math.abs(normal.dot(up))>.965)up=vec(1,0,0)
 const right=vec().crossVectors(normal,up).normalize()
 up.crossVectors(right,normal)
 const mid=a.clone().lerp(b,.5)
 const plane=new Vector4(normal.x,normal.y,normal.z,-normal.dot(mid))
 return {ref,mid,normal,up,right,plane,a,b,span:a.distanceTo(b),outer:b.distanceTo(br),inner:a.distanceTo(ar),base:ar.distanceTo(br)}
}
// Intersect every triangle with the material plane containing the two moving anchors.
// Identify contour vertices by their shared undirected edge. An open chain is drawn
// unfilled so that small anatomical openings do not create fictional compartments.
const scratch=new WeakMap()
export function crossSections(s,q){
 let out=[]
 for(let {userData:{rig:r}} of Object.values(s.meshes)){
  const v=r.pos,idx=r.conn,n=r.n,N=q.normal,U=q.right,V=q.up,M=q.mid
  let dd=scratch.get(r)
  if(!dd){dd=new Float64Array(n);scratch.set(r,dd)}
  for(let i=0,j=0;i<n;i++,j+=3){
   dd[i]=(v[j]-M.x)*N.x+(v[j+1]-M.y)*N.y+(v[j+2]-M.z)*N.z+1e-6
  }
  const groups=r.head.parts||[{id:-1,fs:0,fe:idx.length/3}]
  for(let part of groups){
   const id=part.id,lines=[],edges=new Map()
   function hit(i,j){
    let key=i<j?i*n+j:j*n+i
    if(edges.has(key))return edges.get(key)
    let f=dd[i]/(dd[i]-dd[j]),o=i*3,b=j*3
    let x=v[o]+f*(v[b]-v[o])-M.x,y=v[o+1]+f*(v[b+1]-v[o+1])-M.y,z=v[o+2]+f*(v[b+2]-v[o+2])-M.z
    let x0=U.x*x+U.y*y+U.z*z,y0=V.x*x+V.y*y+V.z*z
    let p={x:x0,y:-y0,links:[],used:false}
    edges.set(key,p);return p
   }
   const end=part.fe*3
   for(let j=part.fs*3;j<end;j+=3){
    let a=idx[j],b=idx[j+1],c=idx[j+2],A=dd[a]>0,B=dd[b]>0,C=dd[c]>0
    if(A===B&&A===C)continue
    let p=A!==B?hit(a,b):hit(b,c)
    let v=A!==C?hit(a,c):hit(b,c)
    p.links.push(v);v.links.push(p)
   }
   if(!edges.size)continue
   function path(start){
    let p=start,pts=[]
    while(!p.used){
     p.used=true;pts.push(p.x,p.y)
     let next=p.links.find(b=>!b.used)
     if(!next)break
     p=next
    }
    const closed=p.links.includes(start)&&pts.length>5
    if(pts.length>3)lines.push({closed,pts})
   }
   for(let p of edges.values())if(!p.used&&p.links.length===1)path(p)
   for(let p of edges.values())if(!p.used)path(p)
   if(lines.length)out.push({kind:KIND(id),id,lines})
  }
 }
 // Eye spheres are independent meshes with their own rotations. The scleral section
 // is evaluated as an ellipsoid, using the same centre and radii as the web rig.
 for(const eye of s.eyes.eyes){
  let R=eye.scale,C=eye.position
  let nx=q.normal.clone().multiply(R),d=nx.length(),edge=q.normal.dot(C.clone().sub(q.mid))
  if(Math.abs(edge)>=d)continue
  nx.normalize()
  let x=q.right.clone().divide(R).normalize(),y=vec().crossVectors(nx,x).normalize()
  x.crossVectors(y,nx)
  const center=nx.clone().multiplyScalar(-edge/d)
  let size=Math.sqrt(1-(edge/d)**2)
  let pts=[]
  for(let j=0;j<80;j++){
   let t=j*Math.PI/40
   let pt=center.clone().addScaledVector(x,size*Math.cos(t)).addScaledVector(y,size*Math.sin(t)).multiply(R).add(C).sub(q.mid)
   pts.push(pt.dot(q.right),-pt.dot(q.up))
  }
  out.push({kind:'eye',id:-2,lines:[{closed:true,pts}]})
 }
 return out
}
function text(ctx,str,x,y,size=12,color='#505f74',align='left',bold=500){
 ctx.textAlign=align;ctx.textBaseline='middle'
 ctx.font=bold+' '+size+'px -apple-system, BlinkMacSystemFont, "Microsoft Yahei", "Noto Sans CJK SC", sans-serif'
 ctx.fillStyle=color;ctx.fillText(str,x,y)
}
function seg(ctx,a,b,c,d,color,width=1){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke()
}
function dot(ctx,x,y,color,r=4){
 ctx.fillStyle=color;ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath()
 ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.stroke()
}
function box(ctx,x,y,w,h,color,r=6){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill()
}
function fitCanvas(c){
 const d=Math.min(2,Math.max(1,window.devicePixelRatio||1)),w=c.clientWidth,h=c.clientHeight
 if(c.width!==Math.round(d*w)||c.height!==Math.round(d*h)){c.width=Math.round(d*w);c.height=Math.round(d*h)}
 const ctx=c.getContext('2d')
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h)
 return [ctx,w,h]
}
function contour(ctx,obj,unit,chosen){
 let [bg,stroke]=PALETTE[obj.kind]
 let closed=new Path2D(),open=new Path2D()
 for(let row of obj.lines){
   let {pts,closed:isLoop}=row
   let p=isLoop?closed:open
   p.moveTo(pts[0],pts[1])
   for(let j=2;j<pts.length;j+=2)p.lineTo(pts[j],pts[j+1])
   if(isLoop)p.closePath()
 }
 ctx.save()
 ctx.lineJoin='round';ctx.lineCap='round'
 if(obj.kind==='skin'){
   for(let p of [closed,open]){
     ctx.strokeStyle=stroke;ctx.lineWidth=1.12+1/unit;ctx.stroke(p)
     ctx.strokeStyle=bg;ctx.lineWidth=1.1;ctx.stroke(p)
   }
 }else{
  ctx.fillStyle=bg;ctx.fill(closed,'evenodd')
  ctx.lineWidth=(chosen?1.45:.79)/unit;ctx.strokeStyle=chosen?'#3045d8':stroke
  ctx.stroke(closed);ctx.stroke(open)
  if(obj.kind==='muscle'||obj.kind==='bone'||obj.kind==='pad'){
    ctx.clip(closed,'evenodd');ctx.beginPath()
    const step=obj.kind==='muscle'?5:9
    const lim=Math.min(360.,1100./unit);
    for(let i=-lim*1.5;i<=lim*1.5;i+=step/unit*2.75){
     ctx.moveTo(i-lim,-lim);ctx.lineTo(i+lim,lim)
    }
    ctx.strokeStyle=obj.kind==='muscle'?'rgba(136,38,22,.23)':'rgba(136,93,52,.105)'
    ctx.lineWidth=.64/unit;ctx.stroke()
  }
 }
 ctx.restore()
}
const order=['bone','cart','tooth','oral','eye','muscle','fascia','pad','skin']
export function draftSection(canvas,shapes,q,zoom,angle,showPads=true,offset=[0,0]){
 let [ctx,w,h]=fitCanvas(canvas)
 if(w<1||h<1)return
 let k=(q.ref.muscle?124:96)/zoom
 let scale=Math.min(w,h*1.03)/k
 const project=p=>{let t=p.clone().sub(q.mid);return [t.dot(q.right)*scale,-t.dot(q.up)*scale]}
 let [u,v]=project(q.b)
 let cx=w*.50+clamp(u*1.5,-w*.14,w*.14)+offset[0],cy=h*.5+clamp(v,-h*.18,h*.18)+offset[1]
 ctx.fillStyle='#fcfdff';ctx.fillRect(0,0,w,h)
 for(let i=cx%(scale*5);i<w;i+=scale*5)seg(ctx,i,0,i,h,'#eaf0f7',.91)
 for(let i=cy%(scale*5);i<h;i+=scale*5)seg(ctx,0,i,w,i,'#eaf0f7',.91)
 ctx.save();ctx.translate(cx,cy);ctx.scale(scale,scale)
 for(const kind of order){
  if(kind==='pad'&&!showPads)continue
  for(let s of shapes)if(s.kind===kind)contour(ctx,s,scale,q.ref.pid===s.id)
 }
 ctx.restore()
 const [m,n]=project(q.a)
 let start=[cx+m,cy+n],end=[cx+u,cy+v]
 ctx.setLineDash([5,3]);seg(ctx,...start,...end,'white',3);ctx.setLineDash([])
 seg(ctx,...start,...end,'#2e49e2',1.8)
 dot(ctx,...start,'#1b2c55',4.8);dot(ctx,...end,'#3455ee',4.8)
 const left=q.ref.muscle?'近端':q.ref.pad?'内层':'深层',right=q.ref.muscle?'远端':q.ref.pad?'外层':'皮肤'
 let dx=u-m,dy=v-n,d=Math.max(Math.hypot(dx,dy),.01)
 for(let [a,b,t,side] of [[...start,left,-1],[...end,right,1]]){
   let x=clamp(a+side*dx/d*31,28,w-28),y=clamp(b+side*dy/d*23,16,h-16)
   box(ctx,x-20,y-11,40,22,'rgba(255,255,255,.93)',5)
   text(ctx,t,x,y,12,'#27334f','center',600)
 }
 let qx=clamp(cx-dy/d*32,48,w-48),qy=clamp(cy+dx/d*32,40,h-24)
 box(ctx,qx-38,qy-13,76,26,'#263eac',7)
 text(ctx,q.span.toFixed(1)+' mm',qx,qy,13,'#fff','center',600)
 let dist=scale<4.3?20:scale<10?10:5
 const bar=dist*scale
 box(ctx,10,h-46,bar+26,37,'#ffffffdf')
 seg(ctx,21,h-20,21+bar,h-20,'#263049',1.5)
 for(let x of [21,21+bar])seg(ctx,x,h-24,x,h-16,'#263049',1.45)
 text(ctx,dist+' mm',21+bar/2,h-33,10.5,'#394566','center')
 const label=Math.abs(angle)<.1?(q.ref.axis?'近横断位':'近矢状位'):'斜切 '+angle+'°'
 box(ctx,10,9,105,27,'#fffffff2')
 text(ctx,label,20,23,12,'#33435c')
}
export function positionOverlay(canvas,s,q){
 const [ctx,w,h]=fitCanvas(canvas)
 if(w<1||h<1)return
 function screen(p){
  let t=p.clone().applyMatrix4(s.m).project(s.camera)
  return [(t.x+1)*w/2,(1-t.y)*h/2]
 }
 let a=screen(q.a),b=screen(q.b)
 seg(ctx,...a,...b,'#fff',4);seg(ctx,...a,...b,'#2d49d7',2)
 dot(ctx,...a,'#121e46',5);dot(ctx,...b,'#3355ff',4.3)
 let dir=b[0]<w/2?-1:1,x=clamp(b[0]+dir*72,64,w-64),y=clamp(b[1]-39,69,h-90)
 let label=q.ref.title
 let len=label.length*14+21
 seg(ctx,...b,x,y,'#354ee9',1.2)
 box(ctx,x-len/2,y-14,len,28,'#fff',9)
 text(ctx,label,x,y,13,'#3048c1','center',600)
}

