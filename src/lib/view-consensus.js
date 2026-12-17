import {getRegion}from '../photo/model.js'
import {clamp}from '../rig.js'
import {fit,inspect}from '../photo/solver.js'
import {finishField}from '../photo/strategy.js'

// Geometry from real side cameras helps constrain the frontal prior.
// Reprojection residuals also contain errors of correspondence and camera
// pose. Only apply a conservative fraction on automatic multi-view fits.
// Keep authored edits and explicitly traced profiles on the full path.
export function soften(model,q,amount,local=.062){
 if(!q.learned||amount==null)return q
 const edited={...q,solution:{...q.solution},alignedVolume:local}
 const v=edited.solution
 for(const k of q.vars){
    const g=getRegion(k)
    if(g<0||g>=4||!(k in q.learned.values))continue
    const init=q.learned.values[k]||0
    const a=typeof amount==='number'?amount:amount(k,g)
    v[k]=+(init+a*(v[k]-init)).toFixed(4)
 }
 for(const k of q.vars)if(k.endsWith('Bias')){
    const r=Math.max(0,1-Math.abs(v[k.slice(0,-4)]||0))
    v[k]=clamp(v[k],-r,r)
 }
 edited.changed=Object.keys(v).filter(k=>getRegion(k)>=0&&Math.abs((edited.start[k]||0)-v[k])>.001)
 edited.after=inspect(model,edited,v,1,q.learned.warp)
 return edited
}
export function corrections(q,precise=true){
 if(q.alignedVolume!==undefined)return [precise,q.alignedVolume]
 return finishField(q,precise)
}
export function fitSet(model,images,old,opts){
 const q=fit(model,images,old,opts)
 if(!q.learned||opts.learned!==true||images.length===1||opts.rimOnly)return q
 if(images.some(p=>p.profile||Object.keys(p.edits||{}).length||Object.keys(p.headEdits||{}).length||Object.keys(p.turnEdits||{}).length||p.excluded?.strokes?.length))return q
 const real=images.filter(p=>!p.synthetic)
 // An invented second view cannot override the observed primary face.
 const out=soften(model,q,real.length>1?.09:.044,.062)
 out.merged={n:real.length}
 return out
}
