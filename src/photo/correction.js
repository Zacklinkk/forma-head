import {getRegion}from './model.js'
import {mixFit,inspect}from './solver.js'

// Refit the projection with a damped, per-region step in parameter space.
// Never move anatomical layers independently or displace a mesh in screen space.
export function damped(model,base,step,amount){
 const mix=(x,y,t)=>x+(y-x)*t
 const c={...base.solution}
 for(const k of new Set([...base.changed,...step.changed])){
   const g=getRegion(k)
   if(g<0)continue
   c[k]=+mix(c[k]||0,step.solution[k]||0,amount[g]??1).toFixed(3)
 }
 const weight=amount.slice(0,4).reduce((a,b)=>a+b,0)*.25
 const post=base.post.map((a,i)=>a.map((x,j)=>mix(x,step.post[i][j],weight)))
 const result={...base,post,solution:c,changed:Object.keys(c).filter(k=>getRegion(k)>=0&&Math.abs((base.start[k]||0)-c[k])>.00051)}
 result.after=inspect(model,result,c)
 return result
}
export async function evaluateStep(model,old,step,settings,capture,compare,i){
 const c=mixFit(old,step,1,settings.enabled)
 const actual=await capture(c,i)
 return {step,c,actual,score:compare(actual)}
}
export function gainFactors(start,next,enabled){
 const out=[]
 for(let j=0;j<4;j++){
   const diff=(start[j]-next[j])/Math.max(.18,start[j])
   out[j]=!enabled[j]?0:diff>-.015?.91:diff>-.076?.52:.105
 }
 // Mouth and lids also depend on expression, in particular the jaw.
 out.push(enabled[4]?Math.min(out[2],out[0]):0)
 return out
}
