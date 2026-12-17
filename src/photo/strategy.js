// One configuration shared by the editor, exported replay and evaluation.
// Modes: 0 image prior plus measured corrections, 1 image prior alone,
// 2 conventional projected points on the current rig.
export function strategyFor(method,real=1,precise=true){
 return {spatial:method===2?0:1,learned:method===2?false:method===1?'prediction':true,
   editGain:real>1?.94:.14,field:precise,profileLimit:1,envelope:1}
}
export function finishField(fit,precise=true){
 const views=fit.views
 const single=views.filter(v=>!v.image.synthetic).length===1
 const guided=views.some(v=>v.manualTurn||Object.keys(v.image.edits||{}).length||Object.keys(v.image.headEdits||{}).length)
 const gain=single&&fit.learned&&!guided?.062:undefined
 return [precise&&!fit.learned?.raw,gain]
}
