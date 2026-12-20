import {Vector3} from 'three'
import {measures2D as M} from './lib/landmarks.js'
import {clamp} from './rig.js'
const V=()=>new Vector3()
// Each measurement is made in the standardized frontal camera, not from the current orbit.
export const ratios=[
 {id:'eyeWidth',name:'单眼宽',pairs:[[33,133],[362,263]],key:'eyeSize'},
 {id:'innerEyes',name:'内眼角距',pairs:[[133,362]],key:'spacing'},
 {id:'eyeHeight',name:'眼裂高度',pairs:[[159,145],[386,374]],axis:1,key:'eyeSize'},
 {id:'alarWidth',name:'鼻翼宽',pairs:[[98,327]],key:'alar'},
 {id:'mouthWidth',name:'口裂宽',pairs:[[61,291]],key:'mouthWidth'},
 {id:'lipHeight',name:'唇部高度',pairs:[[0,17]],axis:1,key:'lips'},
 {id:'faceWidth',name:'面颊宽',pairs:[[234,454]],key:'zygoma'},
 {id:'contour72',name:'下颌区宽',pairs:[['l72','r72']],key:'jawArc'},
 {id:'contour88',name:'颏部宽',pairs:[['l88','r88']],key:'chinWidth'},
 {id:'browNose',name:'眉线至鼻底',pairs:[[105,2],[334,2]],axis:1,key:'nasal'},
 {id:'noseChin',name:'鼻底至颏下',pairs:[[2,152]],axis:1,key:'chin'},
 {id:'philtrum',name:'人中长度',pairs:[[2,0]],axis:1,key:'philtrum'}
]
const center=new Vector3(...M.camera[0])
function attach(p,k){
 const [I,W]=M.marks[k],out=V()
 for(let i=0;i<I.length;i++)out.addScaledVector(V().fromArray(p,I[i]*3),W[i])
 return out
}
function project(p){
 const q=p.clone().sub(center),s=M.camera[1]/-q.z
 return [q.x*s,-q.y*s]
}
export function valuesFor(rig,ipd){
 const map=(p,k)=>project(attach(p,k))
 let ret=[]
 for(let item of ratios){
  const {pairs,id,axis=0}=item
  const calc=p=>pairs.reduce((a,[x,y])=>a+Math.abs(map(p,x)[axis]-map(p,y)[axis]),0)/pairs.length
  const initial=calc(rig.rest),live=calc(rig.shape)
  const current=live*63.24/(ipd||63.24)
  ret.push({ref:initial*100/64,now:current*100/64,actual:live,initial})
 }
 return ret
}
export function ratioTable(ui){
 return '<div class="metrix"><div><span>以瞳距为 100</span><span>中性底模</span><span>当前</span></div>'+
 ratios.map((d,j)=>'<button type="button" aria-label="比较'+d.name+'" data-act="metric:'+j+'" class="'+(ui.metric===j?'chosen':'')+'"><span>'+d.name+'</span><span id="rest'+j+'">—</span><span id="measure'+j+'">—</span></button>').join('')+'</div>'
}
export function makeTraces(s,ui,state){
 const canvas=document.querySelector('#traces')
 const g=canvas.getContext('2d')
 let last=-1
 const screen=p=>{let t=p.clone().applyMatrix4(s.m).project(s.camera);return [(t.x+1)*s.width/2,(1-t.y)*s.height/2]}
 function draw(){
   const showing=ui.tab==='shape'&&ui.pages.shape===5&&ui.mode===0
   canvas.hidden=!showing
   if(!showing)return
   const rig=s.meshes.skin.userData.rig
   const ipd=2*s.eyes.eyes[1].position.x
   if(s.revision!==last||!s.metrics){
    s.metrics=valuesFor(rig,ipd);last=s.revision
   }
   for(let [i,k] of s.metrics.entries()){
    const cell=document.getElementById('rest'+i)
    if(cell && cell.textContent!==k.ref.toFixed(1))cell.textContent=k.ref.toFixed(1)
    let node=document.getElementById('measure'+i)
    let value=k.now.toFixed(1)
    if(node&&node.textContent!==value)node.textContent=value
   }
   const d=Math.min(2,Math.max(1.5,devicePixelRatio))
   let w=s.width,h=s.height
   if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
   g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h)
   if(ui.compare)return
   let cur=ratios[ui.metric]
   const point=k=>screen(attach(rig.pos,k))
   const eyes=s.eyes.eyes.map(o=>screen(o.position.clone().add(V().set(0,0,o.scale.z))))
   let cx=(eyes[0][0]+eyes[1][0])/2,cy=(eyes[0][1]+eyes[1][1])/2
   let ax=(eyes[1][0]-eyes[0][0])/64,ay=(eyes[1][1]-eyes[0][1])/64
   const y0=project(V())[1]
   const ref=k=>{const [x,h]=project(attach(rig.rest,k)),y=h-y0;return [cx+x*ax-y*ay,cy+y*ax+x*ay]}
   const plot=(fn,ids,color,width,dash=[])=>{
    g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.beginPath()
    for(let [i,k]of ids.entries()){let p=fn(k);if(i===0)g.moveTo(...p);else g.lineTo(...p)}
    g.stroke();g.setLineDash([])
   }
   g.lineJoin='round';g.lineCap='round'
   let simple=Math.abs(s.cam.yaw-(s.action.yaw||0))<9&&Math.abs(s.cam.pitch+(s.action.nod||0))<9
   if(state().flags.trace){
    if(simple){
     for(let mark of M.lines)plot(ref,mark,'#187975',1.6,[3.5,3.8])
     plot(i=>i,[ [cx-ax*75,cy-ay*75],[cx+ax*75,cy+ay*75] ],'#ffffffdf',1,[6,5])
     plot(i=>i,[ [cx+ay*80,cy-ax*80],[cx-ay*125,cy+ax*125] ],'#ffffffdf',1,[6,5])
    }
    for(let mark of M.lines)plot(point,mark,'#f4f6ffda',1.16)
   }
   const plotDot=([x,y])=>{g.fillStyle='#374ada';g.strokeStyle='#fff';g.lineWidth=1.6;g.beginPath();g.arc(x,y,w>500?4.15:3.15,0,Math.PI*2);g.fill();g.stroke()}
   let label=''
   for(let [j,pair]of cur.pairs.entries()){
    let coords=pair.map(point)
    let line=coords.map(p=>p.slice())
    let axis=cur.axis||0
    let offset=axis?(coords[0][0]+coords[1][0])*.5:(coords[0][1]+coords[1][1])*.5
    if(axis&&cur.id!=='eyeHeight')offset=cx+Math.min(w*.31,84*ax)*(j===0?-1:1)
    for(let p of line)p[1-axis]=offset
    for(let j=0;j<2;j++)plot(v=>v,[coords[j],line[j]],'#f7f8ffec',1.2,[4,3])
    plot(v=>v,line,'#ffffffed',4.1)
    plot(v=>v,line,'#354ee9',2.04)
    coords.forEach(plotDot)
    if(!j)label=cur.name+'  '+s.metrics[ui.metric].now.toFixed(1)
   }
   const y=(h<510?66:92)
   const txt=label+'  ·  中性 '+s.metrics[ui.metric].ref.toFixed(1)
   g.font='600 '+(s.width<500?12:14)+'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'
   g.textBaseline='middle';g.textAlign='center'
   let box=g.measureText(txt).width+32
   g.fillStyle='#1d2a47e6';g.beginPath();g.roundRect(w*.5-box*.5,y-15,box,31,9);g.fill()
   g.fillStyle='#fff';g.fillText(txt,w*.5,y)
 }
 return draw
}
