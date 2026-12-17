// Keep scriptable links, the contact sheet and the editor on the same scale.
// A level changes only the outer volume slider. No face or scalp is swapped.
export const liftLevels=[
 {key:'low',bulk:-.64,name:'贴服'},
 {key:'normal',bulk:0,name:'自然'},
 {key:'high',bulk:.76,name:'丰盈'}
]
export const liftFor=key=>liftLevels.find(item=>item.key===key)
export function salonLink(hash){
 if(hash==='#sidepart')return {index:12}
 const match=/^#cut=(\d{1,2})(?:&lift=(low|normal|high))?$/.exec(hash)
 return match?{index:Number(match[1]),lift:liftFor(match[2])}:{}
}
// Equal steps on either side of the natural cut. These are also the exact
// controls written to the editable Blender curve file (in slider units).
export const liftKnots=Object.freeze(Array.from({length:17},(_,j)=>
 (j<8?liftFor('low').bulk:liftFor('high').bulk)*Math.abs(j-8)/8))
