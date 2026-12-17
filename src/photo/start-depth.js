// Keep every edited control by default. A frontal portrait alone does not
// determine these five projection values. Interpolate only their starting
// values towards the generic rest geometry, before estimating the cameras.
export const depthSets={
 nose:['bridge','tip'],maxilla:['maxilla'],chin:['chinOut','mentalPad']
}
export function depthStart(current,amount=0,enabled=[],sets=Object.keys(depthSets)){
 const q={...current}
 for(const g of sets){
   const a=Math.min(1,Math.max(0,Number(typeof amount==='object'?amount?.[g]:amount)||0))
   if(!a)continue
   if(enabled[g==='nose'?1:3]===false)continue
   for(const k of depthSets[g])if(k in current)q[k]=(1-a)*current[k]
 }
 return q
}
