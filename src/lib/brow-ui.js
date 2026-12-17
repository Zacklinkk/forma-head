import {controls,browStyles,browNames,browChannel,columns,browPreset}from './brow-curve.js'
import {bilateral,sideValue}from '../cranial.js'
import {Vector3}from 'three'
import {clamp}from '../rig.js'

function example(i){
 const [x,y,a,b]=controls(browPreset(i),1)
 const path=(p,q)=>'M'+p.map((r,k)=>r.toFixed(2)+','+(36-y[k]-q[k]).toFixed(2)).join(' L')
 const outline=path(x,a)+' '+x.map((u,j)=>'L'+u.toFixed(2)+','+(36-y[j]+b[j]).toFixed(2)).reverse().join(' ')+'Z'
 return '<svg viewBox="0 0 70 34" aria-hidden="true" width="55" height="25"><path d="'+outline+'" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
}
export function browPanel(ui,state,fields,action,choice){
 const j=ui.browPoint??5
 const styles=browStyles.map(([name],i)=>{
   const v=browPreset(i),checked=Object.keys(v).every(k=>Math.abs((sideValue(state.values,k,state.side)||0)-v[k])<.002)
   return '<button type="button" data-act="browStyle:'+i+'" aria-pressed="'+checked+'" class="'+(checked?'active':'')+'">'+example(i)+'<span>'+name+'</span></button>'
 }).join('')
 return '<div class="browPresets">'+styles+'</div><div class="browPick">'+action('browEdit',ui.tool==='pinch'?'check':'pinch',ui.tool==='pinch'?'完成拖动':'在眉毛上拖动','secondary')+action('browReset','rotate-ccw','还原眉线','plain')+'</div>'+
 '<div class="browSelector">'+browNames.map((s,i)=>choice('browPoint:'+i,s,j===i)).join('')+'</div>'+
 '<p class="detail browHelp">蓝点移动弧线，橙点分别控制上、下缘。滑杆可微调选中的位置。</p>'+
 fields(...columns.map(d=>browChannel(j,d)))
}
export const browGroup=Array.from({length:6},(_,i)=>['X','Up','Down'].map((d,j)=>[
 browChannel(i,d),10.+i*8.9,17.,14.,j?null:browChannel(i,'Y'),null,i,j
])).flat()
export function screenGuide(s,b,view,project,active){
 const chart=s.brow
 project.fromArray(chart.handles[b.sign>0?1:0],9*b.point+3*b.edge)
 project.applyMatrix4(s.group.matrixWorld)
 b.el.classList.add('browPoint')
 b.el.classList.toggle('selected',b.point===active)
 b.el.classList.toggle('edge',b.edge>0)
 b.el.dataset.browPoint=b.point
 b.el.dataset.browEdge=b.edge
}
export function guideLines(container,s,ui,side,point){
 let svg=container.querySelector('.browPaths')
 if(!svg){
  svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.classList.add('browPaths');svg.setAttribute('aria-hidden','true')
  container.prepend(svg)
 }
 const p=new Vector3()
 function coords(a,i){
   p.fromArray(a,i).applyMatrix4(s.group.matrixWorld).project(s.camera)
   return [(p.x+1)*.5*s.width,(1.-p.y)*.5*s.height].map(t=>t.toFixed(2)).join(',')
 }
 let body=''
 const r=s.brow
 for(let j=0;j<2;j++){
   const h=r.handles[j],l=r.lines[j],d=j?1:-1
   let view=Math.sin(s.cam.yaw*Math.PI/180)*d
   if((side&&side!==d)||view<-.59||Math.cos(s.cam.yaw*Math.PI/180)<.03||ui.compare)continue
   const curve=Array.from({length:51},(_,k)=>coords(l,3*k)).join(' L')
   const bar=[3,6].map((k,e)=>{
    let [x,y]=coords(h,9*point+k).split(',').map(Number)
    return x+','+(y+(e?1:-1)*12)
   }).join(' L')
   body+='<path d="M'+curve+'" class="centerLine"/><path d="M'+bar+'" class="crossLine"/>'
 }
 if(svg.dataset.d!==body){svg.innerHTML=body;svg.dataset.d=body}
}
// The on-screen motion of a tail depends on skull curvature and camera angle.
// Invert the local projection, recomputing the two axes together after each step.
export function browDrag(s,h,app,start){
 const p=new Vector3(),v=new Float32Array(3)
 const j=h.point,e=h.edge,sign=h.sign
 const keys=e?[h.key]:[h.key,h.vertical]
 const coord=arr=>{
   let c={...start.values}
   for(let i=0;i<keys.length;i++)bilateral(c,keys[i],start.side,arr[i])
   const [x,y,a,b]=controls(c,sign)
   const ht=y[j]+(e===1?a[j]:e===2?-b[j]:0)
   s.brow.at(x[j],ht,sign,v)
   p.fromArray(v).applyMatrix4(s.group.matrixWorld).project(s.camera)
   return [p.x*s.width*.5,-p.y*s.height*.5]
 }
 const ini=keys.map(k=>sideValue(start.values,k,start.side))
 return (dx,dy)=>{
  const target=coord(ini);target[0]+=dx;target[1]+=dy
  const values=ini.slice()
  for(let iter=0;iter<6;iter++){
   const xy=coord(values),ux=target[0]-xy[0],uy=target[1]-xy[1]
   if(Math.hypot(ux,uy)<.27)break
   const J=keys.map((k,i)=>{
     const a=values.slice(),d=a[i]>.98?-.009:.009
     a[i]+=d;const q=coord(a);return [(q[0]-xy[0])/d,(q[1]-xy[1])/d]
   })
   const [[a,b],[c,d]]=[J[0],J[1]||[0,0]]
   const M=a*a+b*b+1.8,N=c*c+d*d+1.8,L=a*c+b*d
   const left=a*ux+b*uy,right=c*ux+d*uy
   const delta=[(left*N-right*L)/(M*N-L*L),(right*M-left*L)/(M*N-L*L)]
   for(let i=0;i<keys.length;i++)values[i]=clamp(values[i]+clamp(delta[i],-.45,.45),-1,1)
  }
  keys.forEach((k,i)=>app.param(k,+values[i].toFixed(3)))
  app.pin(browNames[j]+' · '+(e===1?'上缘 ':e===2?'下缘 ':'')+values.map(v=>Math.round(v*100)).join(' / '))
 }
}
