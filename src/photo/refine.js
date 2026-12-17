import {correctRender}from './residual.js'
import {at} from './head-scan.js'
import {traces,primary,assigned,regions}from './model.js'
import {fit,calibrate}from './solver.js'
import {damped,evaluateStep,gainFactors}from './correction.js'
// Verify the actual rendered face. Similarity alignment removes only roll,
// translation and uniform image scale. A yaw or pitch mismatch still counts.
const allAnchors=[...new Set([...traces.flat(),...primary])]
const anchorsFor=im=>allAnchors.filter(i=>im.edits?.[i]||![1,4,6].includes(at(im,...im.points[i])))
export function distances(input,rendered,offsets,projection){
 const anchors=anchorsFor(input)
 const a=rendered.points,b=input.points,n=anchors.length
 if(n<22)throw Error('可见的面部标点过少，暂时不能复测')
 let ax=0,ay=0,bx=0,by=0
 for(let i of anchors){
  ax+=a[i][0]/n;ay+=a[i][1]/n;bx+=b[i][0]/n;by+=b[i][1]/n
 }
 let d=0,s=0,h=0
 for(let i of anchors){
   const x=a[i][0]-ax,y=a[i][1]-ay,u=b[i][0]-bx,v=b[i][1]-by
   d+=x*u+y*v;s+=x*v-y*u;h+=x*x+y*y
 }
 if(!Number.isFinite(h)||h<1)throw Error('模型标记不足')
 if(projection)Object.assign(projection,{anchors,ax,ay,bx,by,d:d/h,s:s/h})
 if(offsets){
   for(let i=0;i<478;i++){
    const x=a[i][0]-ax,y=a[i][1]-ay
    offsets.push([b[i][0]-bx-(d*x-s*y)/h,b[i][1]-by-(s*x+d*y)/h])
   }
 }
 const per=[0,0,0,0,0],counts=[0,0,0,0,0]
 for(let i of anchors){
   const x=a[i][0]-ax,y=a[i][1]-ay,u=b[i][0]-bx,v=b[i][1]-by
   const dist=Math.hypot((d*x-s*y)/h-u,(s*x+d*y)/h-v)
   for(let t of [4,assigned[i]]){per[t]+=dist;counts[t]++}
 }
 if(counts.some(n=>n<2))throw Error('部分五官被遮住，暂时不能按部位复测。')
 return per.map((x,i)=>x/counts[i])
}
// Apply only the common image similarity. Never move any individual
// point so that it coincides with a target.
export function registered(input,rendered){
 const T={}
 distances(input,rendered,null,T)
 const {ax,ay,bx,by,d,s}=T
 return rendered.points.map(([x,y])=>[bx+d*(x-ax)-s*(y-ay),by+s*(x-ax)+d*(y-ay)])
}
export async function checkFit({model,first,current,old,settings,views,baseline,capture,amount,adapt}){
 const front=views[0]
 const before=distances(front,baseline)
 const seen=await capture(current,1)
 const initial=distances(front,seen)
 let after=initial,chosen=first,kept=true,attempts=[initial],acceptedImage=seen
 // An intermediate that helps several areas may still miss a regional
 // tolerance. It can guide a local correction, but cannot be returned
 // unless the corrected, re-rendered result passes the original guards.
 let guide=first,guideScore=initial,guideImage=seen
 // A second pass uses the render's observed residual instead of assuming that
 // landmark response is linear far from the reference mesh. A single oblique
 // camera cannot judge this step, so retain the multi-view solution as given.
 if(views.length===1&&amount===1&&Math.abs(front.pose.yaw)<=8&&Math.abs(front.pose.pitch)<=11){
   const offsets=calibrate(model,current,seen,0,1)
   const refined=fit(model,[{...front,offsets}],old,{...settings,regions:[...settings.enabled.slice(0,4),true]})
   if(adapt)adapt(refined)
   const compare=sample=>distances(front,sample)
   const trial=async step=>{
     if(adapt&&step.head?.snapshot!==step.post)adapt(step)
     const {score:actual,actual:image}=await evaluateStep(model,old,step,settings,capture,compare,attempts.length+1)
     attempts.push(actual)
     const loss=actual.slice(0,4).some((x,j)=>x>initial[j]*1.12+.11)
     if(actual[4]<guideScore[4]&&actual.slice(0,4).every((x,j)=>x<=initial[j]*1.32+.14)){
       guide=step;guideScore=actual;guideImage=image
     }
     if(!loss&&initial[4]-actual[4]>Math.max(.02,.02*initial[4])&&actual[4]<after[4]){
      after=actual;chosen=step;kept=false;acceptedImage=image
     }
     return actual
   }
   const measured=await trial(refined)
   if(guide===first&&measured[4]<initial[4]*1.18){
     const weights=gainFactors(initial,measured,settings.enabled)
     await trial(damped(model,first,refined,weights))
   }
   for(let round=0;round<2;round++){
     const d=[],proj={}
     const working=guide
     distances(front,guideImage,d,proj)
     const gaps=guideScore.map((v,j)=>v/(initial[j]*1.12+.11))
     const corrected=correctRender(model,old,first,working,guideImage,settings,proj,d,gaps,round)
     if(!corrected)break
     const tested=await trial(corrected)
     if(working===guide){
       if(!round&&(kept||tested[4]<after[4]*1.1)){
         await trial(damped(model,working,corrected,[.5,.5,.5,.5,.5]))
       }
       break
     }
     if(guideScore[4]<.44)break
   }
 }
 const aligned={original:registered(front,baseline),final:registered(front,acceptedImage)}
 return {before,after,original:initial,chosen,kept,attempts,count:anchorsFor(front).length,aligned}
}
export function checkTable(q){
 const {before,after,kept,yaw,pitch}=q
 const title=yaw||pitch?'同角度复测':'正面渲染复测'
 const pose=yaw||pitch?'两次渲染共用相同机位，水平 '+Math.abs(yaw)+'°、俯仰 '+Math.abs(pitch)+'°。':''
 const hint=after[4]>before[4]+.015?'当前整体偏差增大，建议回看标点或减小拟合强度。':''
 return '<div class="ph-verification" data-passes="'+q.attempts.length+'"><div class="ph-row"><h3>'+title+'</h3><span class="ph-small">'+(kept?'保留本次拟合':'已按复测调整')+'</span></div>'+
 '<table><thead><tr><th>部位</th><th>原样</th><th>拟合后</th></tr></thead><tbody>'+
 after.map((v,k)=>'<tr><td>'+(k===4?'整体':regions[k])+'</td><td>'+before[k].toFixed(2)+'</td><td class="'+(v<before[k]-.015?'ph-lower':v>before[k]+.015?'ph-higher':'')+'">'+v.toFixed(2)+'</td></tr>').join('')+'</tbody></table>'+
 '<p class="ph-tip">'+hint+pose+'以正面图像像素为单位，越小越接近。用原模型和拟合后的真实渲染按可见部分复测 '+q.count+' 个面部标点，不含头形外缘。点「叠线」看渲染标点，只校正平移、缩放和画面倾斜。</p></div>'
}
