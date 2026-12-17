import {socketChart,socketPose,lashSet,lashPoints,makeVestibuleData,liningPose} from '../src/surface-contact.js'
import {browData} from '../src/lib/brow.js'
import {smooth}from '../src/rig.js'
import {sideValue}from '../src/cranial.js'
export function secondary(skin,oral,chart){
 const lashes=lashSet(skin.head.edges,chart)
 const B=browData(chart)
 const brows={
  name:'Brows',index:B.idx,jaw:new Float32Array(B.P.length/3),
  get(P,Q,key='',settings={}){
   const out=B.update(P,settings).slice()
   // Cycles sees real tapered blades. Map the shader's per-follicle
   // opacity into the geometric width for the editable offline mesh.
   for(let j=0;j<out.length;j+=6){
    const coverage=smooth(.03,.63,B.uv[j/3*2+1])
    for(let a=0;a<3;a++){
      const i=j+a,c=.5*(out[i]+out[i+3]),v=(out[i]-c)*coverage
      out[i]=c+v;out[i+3]=c-v
    }
   }
   return out
  }
 }
 const D=makeVestibuleData(skin,oral)
 const shell={
   name:'Lining',index:new Uint32Array(D.idx),
   jaw:Float32Array.from(D.bindings,b=>b.w),
   get(P,Q){
    const out=new Float32Array(3*D.bindings.length)
    liningPose(D.bindings,{rest:skin.rest,pos:P},{rest:oral.rest,pos:Q},out)
    return out
   }
 }
 let ix=[]
 for(let k=0;k<lashes.length;k++){
  for(let j=0;j<6;j++)for(let s=0;s<4;s++){
   let a=28*k+4*j+s,b=28*k+4*j+(s+1)%4
   ix.push(a,b,a+4,a+4,b,b+4)
  }
 }
 const hairs={
  name:'Lashes',index:new Uint32Array(ix),jaw:new Float32Array(lashes.length*28),
  get(P,Q,key='',settings={}){
   const out=new Float32Array(3*lashes.length*28)
   for(let [k,h] of lashes.entries()){
     let blink=key===(h.side?'blinkL':'blinkR')?1:0
     let pts=lashPoints(P,h,blink,settings)
     const m=k=>sideValue(settings,k,h.side?1:-1)
     const strength=(1+.61*m('lashWidth'))*smooth(h.roll-.08,h.roll+.08,.76+.41*m('lashDensity'))*smooth(-1,-.81,m('lashDensity'))*(h.lower?smooth(-1,-.52,m('lashLower')):1.)
     for(let [j,p] of pts.entries())for(let s=0;s<4;s++){
      const angle=s*Math.PI/2,r=h.radius*strength*(1-.98*(j/6)**1.6)*.86
      out.set([p.x+Math.sin(angle)*r,p.y+Math.cos(angle)*r,p.z],3*(28*k+4*j+s))
     }
   }
   return out
  }
 }
 const {ix:socketIndices,bindings:socketBindings}=socketChart(skin)
 const socket={
  name:'Conjunctiva',index:new Uint32Array(socketIndices),jaw:new Float32Array(socketBindings.length),
  get(P){
   const out=new Float32Array(3*socketBindings.length)
   socketPose(out,socketBindings,P,skin.scleras)
   return out
  }
 }
 const list=[shell,hairs,socket,brows]
 for(let item of list)item.base=item.get(skin.shape,oral.shape).slice()
 return list
}

