// A choice of preset stays literal. Only automatic fitting gets the extra
// fringe, ear and volume constraints. The readout uses the settings that are actually
// applied, including the state of the independent comparison switches.
import {fitForelock} from './fringe.js'
import {fitLoft} from './loft.js'
const loftKeys=['bulk']
const edgeKeys=['frontEdge','cornerEdge','fringeDrop']
const earKeys=['earReveal','sideTuck']

export function applyLocks(v,base,id,prior,selection,output){
 if(base.synthetic||base.excluded?.pixels)return
 const info=base.appearance
 const score=info.ranked?.find(p=>p.id===id)?.rawScore??0
 const bulk=fitLoft(info,base.pose,id,prior,v,score)
 const volume=Number.isFinite(bulk)
 // Compute the full solution once before masking individual groups, so
 // turning a control off cannot silently change the other fitted values.
 const fitted=volume?{...v,bulk}:v
 const forehead=!info.metrics?.cropped&&fitForelock(info.metrics?.clearance,base.pose,id,prior,fitted,score)
 if(volume&&selection.volume)v.bulk=bulk
 const ears=Number.isFinite(info.match?.earReveal)&&Number.isFinite(info.match?.sideTuck)
 if(forehead&&selection.forehead)Object.assign(v,forehead)
 if(ears&&!selection.ears)for(const k of earKeys)v[k]=prior[k]??0
 if(output&&(forehead||ears||volume))Object.assign(output,{
   forehead:!!forehead,ears,volume,prior,keys:[...(forehead?edgeKeys:[]),...(ears?earKeys:[]),...(volume?loftKeys:[])]
 })
}

export function showLocks(root,info,values,labels){
 const el=id=>root.querySelector(id)
 el('#ph-lock-fit').hidden=!info.keys
 if(!info.keys)return
 let active=0
 const enabled=new Set()
 for(const [control,visible,keys]of [
   ['#ph-forelock-fit',info.forehead,edgeKeys],['#ph-ear-fit',info.ears,earKeys],['#ph-loft-fit',info.volume,loftKeys]
 ]){
   const input=el(control)
   input.parentElement.hidden=!visible
   if(visible&&input.checked){
     active+=keys.length
     for(const k of keys)enabled.add(k)
   }
 }
 el('#ph-lock-state').textContent=active?'匹配 '+active+' 项':'使用预设'
 const body=el('#ph-lock-values')
 const fmt=t=>Math.abs(t)<.0005?'0':Number(t.toFixed(3)).toString()
 const html=info.keys.map(k=>{
   const base=info.prior[k]??0,x=values[k]??0
   const lit=enabled.has(k)&&fmt(x)!==fmt(base)
   return '<tr data-lock="'+k+'"><td>'+labels[k]+'</td><td>'+fmt(base)+'</td><td class="'+
     (lit?'is-adjusted':'')+'">'+fmt(x)+'</td></tr>'
 }).join('')
 if(body.innerHTML!==html)body.innerHTML=html
}
