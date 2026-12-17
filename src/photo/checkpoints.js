// Fitting diagnostics operate on a view's active correspondences, with
// the user's occlusion mask and edits. No identity or arbitrary "likeness" score.
import {primary,leftEye,rightEye,brows,nose,gap,mouth,oval,getRegion,isRim}from'./model.js'
import {icon}from '../icons.js'
import {labels,esc}from '../control.js'
import {commonBand}from '../tuning.js'
const spread=[50,280,101,330,205,425,116,345,123,352,32,262,57,287,212,432]
const unique=a=>[...new Set(a)]
const opts=[
 ['右眼',[...leftEye,468]],['左眼',[...rightEye,473]],
 ['右眉',brows.slice(0,2).flat()],['左眉',brows.slice(2).flat()],
 ['鼻梁与鼻翼',nose.flat()],['上唇外缘',mouth.slice(0,11)],['下唇外缘',mouth.slice(10)],
 ['上唇内缘',gap.slice(0,11)],['下唇内缘',gap.slice(10)],
 ['右颊',spread.filter((_,i)=>i%2===0)],['左颊',spread.filter((_,i)=>i%2===1)],
 ['下颌与颏部',[...oval,199,175,18,200]]
]
export const sets=opts.map(([name,points])=>({name,points:unique(points)}))
export const tagged=new Set([...primary,...sets.flatMap(d=>d.points)])
export function chart(phase,view,observation,opened,highlight,showBound=true){
 if(!view||view.profile)return ''
 const data=view.image
 const total=view.ids.filter(i=>view.importance[i*2]>0)
 const detail=total.filter(i=>!isRim(i)).length
 const extra=total.filter(i=>!isRim(i)&&data.edits?.[i]).length
 const counts='<p class="ph-tip" id="ph-participating" data-active="'+total.length+'" data-extra="'+extra+'">当前求形用 '+total.length+' 个点，其中主点和轮廓 '+(total.length-detail)+' 个'+(detail?'，辅助点 '+detail+' 个':'')+(extra?'（手动 '+extra+' 个）':'')+'。'+(view.rimOnly?'拖动未启用的辅助点可单独加入。':'')+'</p>'
 const rows=sets.map((s,k)=>{
    const visible=s.points.filter(j=>view.importance[j*2]>0&&observation.xy[j])
    const e=visible.map(j=>Math.hypot(...observation.xy[j].slice(0,2).map((v,c)=>v-data.points[j][c])))
    const avg=e.length?e.reduce((x,y)=>x+y,0)/e.length:null
    const fixed=s.points.filter(j=>data.edits?.[j]).length
    const b='<span>'+s.name+(fixed?' · 已调 '+fixed:'')+'</span>'
    return '<button class="ph-local" type="button" data-photo="local:'+k+'" aria-pressed="'+(highlight===k)+'">'+b+
       '<span>'+visible.length+' / '+s.points.length+'</span><b>'+(avg==null?(view.rimOnly&&s.points.every(i=>!isRim(i))?'未启用':'待校正'):avg.toFixed(2))+'</b><span aria-hidden="true">'+icon('focus',14)+'</span></button>'
 })
 let saturated=[]
 if(showBound)for(const k of new Set(phase.vars)){
   const plain=k.replace(/Bias$/,'')
   if(!phase.changed.includes(k)||getRegion(k)<0||getRegion(k)>3)continue
   const [a,b]=k.endsWith('Bias')?[-.39,.39]:commonBand(k)
   const z=phase.solution[k],old=phase.start[k]||0
   if(Math.min(Math.abs(Math.min(a,old)-z),Math.abs(Math.max(b,old)-z))<.001)
     saturated.push(esc((labels[plain]||plain)+(plain===k?'':'侧差')))
 }
 let note='前后深度需要不同角度的实拍参考。'
 const real=phase.views.filter(t=>!t.image.synthetic)
 if(real.length>1&&real.some(t=>Math.abs(t.yaw)>22))note='多张参考尽量保持表情、拍摄距离一致。'
 if(phase.views.some(t=>t.image.synthetic))note+='生成视角只作弱约束。'
 const actions='<div class="ph-local-actions"><button class="plain" data-photo="local:-1">回到全脸</button><button class="plain" data-photo="localClear" '+(highlight<0||!sets[highlight]?.points.some(j=>data.edits?.[j])?'disabled':'')+'>还原本组标点</button></div>'
 return '<details id="ph-check" '+(opened?'open':'')+'><summary>检查与校正各部位</summary>'+
  '<p class="ph-tip">点击部位放大。拖动照片上的绿点校正。上下唇内缘分开选取，闭嘴时也能调整。</p>'+counts+
  '<div class="ph-local ph-local-key"><span>部位</span><span>参与 / 全部</span><span>偏差 px</span><span></span></div>'+
  rows.join('')+actions+
  '<p class="ph-tip">当前视角各组参与点的平均距离，自动排除受遮挡的点。'+(observation.measured?'根据复测渲染的标点统计。':'根据模型投影统计。')+'标点与投影重合也可能存在深度误差。'+note+'</p>'+
  (saturated.length?'<p class="ph-tip ph-warning">本次求解已到调节边界的有 '+saturated.slice(0,5).join('、')+(saturated.length>5?'等 '+saturated.length+' 项':'')+'。先复核标点位置，再决定是否手动改形。</p>':'')+'</details>'
}

