import {Vector3}from'three'
import {sideValue}from'../cranial.js'
import {clamp}from'../rig.js'
import {pointerWindow}from'../tuning.js'
// Invert two projected columns of the material displacement field local to
// this handle. Conditioning is checked in screen space for the current camera.
export function projectDrag(s,h,jac,state,ui,app,sideways,labels,val){
 if(!jac||!h.vertical||h.key===h.vertical)return null
 const horizontal=sideways&&h.profile?h.profile:h.key,keys=[horizontal,h.vertical]
 if(keys[0]===keys[1]||keys.some(k=>!jac[k]))return null
 const start=new Vector3().fromArray(s.meshes.skin.userData.rig.pos,h.id)
 const screen=p=>p.applyMatrix4(s.group.matrixWorld).project(s.camera)
 const pre=screen(start.clone())
 const [[a,b],[c,d]]=keys.map(k=>{
   const pr=screen(new Vector3().fromArray(jac[k]).add(start))
   return [(pr.x-pre.x)*s.width*.5,(pre.y-pr.y)*s.height*.5]
 })
 const m=a*a+b*b,n=c*c+d*d,f=a*c+b*d
 if(m<1.2||n<1.2||m*n-f*f<.028*m*n)return null
 const initial=keys.map(k=>sideValue(state.values,k,state.side))
 const limits=keys.map((k,i)=>pointerWindow(k,initial[i],ui))
 const M=m+.45,N=n+.45,det=M*N-f*f
 return (dx,dy)=>{
   const u=dx*a+dy*b,v=dx*c+dy*d
   let z=[(N*u-f*v)/det,(M*v-f*u)/det]
   // When one axis reaches a limit, solve the other along its remaining tangent.
   for(let i=0;i<2;i++){
    const restricted=clamp(initial[i]+z[i],limits[i][0],limits[i][1])-initial[i]
    if(Math.abs(restricted-z[i])<1e-7)continue
    z[i]=restricted;z[1-i]=i===0?(v-f*z[0])/N:(u-f*z[1])/M
   }
   const msg=keys.map((k,i)=>{
    const [lo,hi]=limits[i],value=clamp(initial[i]+z[i],lo,hi)
    app.param(k,+value.toFixed(3))
    return labels[k]+' '+val(k,value)
   })
   app.pin(msg.join('   ·   '))
 }
}

