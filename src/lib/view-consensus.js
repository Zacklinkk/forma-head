import {getRegion}from '../photo/model.js'
import {clamp}from '../rig.js'
import {fit,inspect}from '../photo/solver.js'
import {finishField}from '../photo/strategy.js'
import {mergedVolume}from '../photo/field.js'
import {fitAnisotropicSet,anisotropicMergedVolume}from './aniso-multiview.js'
import {refineWithLateralSilhouette,stageVertexEvaluator}from './profile-tangent-solver.js'
import {guardSolution}from './mesh-guard.js'
import {visibleRims}from '../photo/visible-rims.js'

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
 const hasManual=images.some(p=>Object.keys(p.foreheadEdits||{}).length||Object.keys(p.edits||{}).length||Object.keys(p.headEdits||{}).length||Object.keys(p.turnEdits||{}).length||p.excluded?.strokes?.length)
 const real=images.filter(p=>!p.synthetic)
 if(images.length>1&&opts.learned!==false&&!opts.rimOnly&&!hasManual&&real.length>1){
   const frontal=Math.abs(images[0]?.pose?.yaw??90)
   const oblique=images.slice(1).some(p=>!p.synthetic&&!p.profile&&Math.abs(p.pose?.yaw||0)>=19)
   // With a measured oblique view, let the two sets of landmarks refine
   // the shape. Do not force the solution back to a single-view prediction.
   if(opts.learned===true&&frontal<=16&&oblique&&images.every(p=>!p.synthetic&&!p.profile&&Math.abs(p.pose?.yaw||0)<=54)){
     const fitted=fitAnisotropicSet(model,images,old,{...opts,trust:.76*(opts.trust??1),projection:.42*(opts.projection??1)},
       {mobility:.6,wXY:.75,wZ:.85,wTurn:.80,frontalJawSkin:false})
     fitted.merged.oblique=true
     return fitted
   }
   return fitAnisotropicSet(model,images,old,opts)
 }
 const q=fit(model,images,old,opts)
 if(!q.learned||opts.learned!==true||images.length===1||opts.rimOnly||hasManual||images.some(p=>p.profile))return q
 const out=soften(model,q,real.length>1?.09:.044,.062)
 out.merged={n:real.length}
 return out
}

// Unified multi-view 3D RBF volume + lateral ray-tangent silhouette refinement + triangle-fold & expression safety guard
export function solveMultiViewVolume(stage,model,q,images,old,enabled,asymmetry,precise,brushes=[]){
 let warp
 if(q.merged?.n>1&&precise){
   warp=anisotropicMergedVolume(model,q,enabled,asymmetry,q.merged.oblique?{xyFieldGain:.23,zFieldGain:.28,latFieldGain:.20}:{})
 }else{
   warp=mergedVolume(model,q,enabled,asymmetry,...corrections(q,precise))
 }

 // Apply shared-intrinsics lateral ray-tangent silhouette refinement when a real >=55 deg oblique/profile view is present
 const manual=images.some(im=>['edits','headEdits','turnEdits','foreheadEdits'].some(k=>Object.keys(im[k]||{}).length)||im.excluded?.strokes?.length)
 const latIdx=!precise||manual||!enabled.slice(0,4).every(Boolean)?-1:images.findIndex((im,idx)=>idx>0&&!im.synthetic&&(im.profile||Math.abs(im.pose?.yaw||0)>=55)&&!Object.keys(im.edits||{}).length)
 if(latIdx>0&&stage&&q.views?.[0]&&q.post?.[0]){
   const getVertices=stageVertexEvaluator(stage,brushes)
   if(getVertices){
     try{
       const lat=refineWithLateralSilhouette(model,getVertices,old,q.solution,warp,q.views[0],q.post[0],images[latIdx])
       if(lat&&Number.isFinite(lat.profileAfterMM)&&lat.profileAfterMM<lat.profileBeforeMM){
         const proposed={...q.solution,...lat.controls}
         const err=t=>t.averages[4]*t.mag*Math.exp(t.cam[2])
         const oldError=err(inspect(model,q,q.solution,1,warp)[0])
         const newError=err(inspect(model,q,proposed,1,lat.warp)[0])
         if(!(newError<=oldError+Math.max(.18,.04*oldError)))throw Error('侧面更新会拉偏正面')
         Object.assign(q.solution,lat.controls)
         warp=lat.warp
         q.profileSilhouette={beforeMM:lat.profileBeforeMM,afterMM:lat.profileAfterMM,lockedMag:lat.lockedMag}
       }
     }catch(error){if(__FORMA_TEST__)console.warn('profile check',error.message)}
   }
 }

 // Enforce static triangle fold guard, bone support clearance, and blink/jaw expression motionGuard
 if(stage){
   q.volume=warp
   visibleRims(stage,model,q,old,enabled)
   const guarded=guardSolution(stage,old,q.solution,warp,brushes)
   Object.assign(q.solution,guarded.values)
   warp=guarded.warp
   if(guarded.ctrlScale<1||guarded.warpScale<1||guarded.lidScale<1)q.profileSilhouette=null
   q.meshGuard={warpScale:guarded.warpScale,ctrlScale:guarded.ctrlScale,lidScale:guarded.lidScale,checks:guarded.checks}
 }
 q.changed=Object.keys(q.solution).filter(k=>getRegion(k)>=0&&Math.abs((old[k]||0)-q.solution[k])>.0008)
 q.after=inspect(model,q,q.solution,1,warp)
 return warp
}
