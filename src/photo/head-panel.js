import {hairStyles}from '../lib/groom-styles.js'
import {theta} from './head-surface.js'
export function headPanel(root,h,p,opt){
 const get=id=>root.querySelector('#ph-'+id)
 const control=(act,value)=>{
   const el=root.querySelector('[data-photo="'+act+'"]')
   el.classList.toggle('ph-on',value)
   el.setAttribute('aria-pressed',String(value))
   return el
 }
 get('head').hidden=!h
 if(!h)return
 const {tags:t,obs}=h
 const mask=control('mask',opt.mask)
 mask.disabled=!p.parts
 control('outline',opt.outline)
 control('bare',opt.bare)
 const pen=control('omit',opt.brush)
 const strokes=p.excluded?.strokes.length||0
 pen.querySelector('span').textContent=opt.brush?'完成排除':strokes?'手动排除 · '+strokes+' 笔':'手动排除'
 get('omitTools').hidden=!p.parts
 get('omitEdit').hidden=!opt.brush
 for(let id of ['omitUndo','omitClear'])root.querySelector('[data-photo="'+id+'"]').disabled=!strokes
 const forehead=h.forehead.filter(Boolean)
 const manual=t.edit+forehead.filter(q=>q.edited).length
 root.querySelector('[data-photo="clearHead"]').disabled=!manual
 const points=obs.filter(v=>v.fit)
 const top=points.filter(v=>Math.abs(theta(v.k))<49)
 const apex=top.filter(v=>v.kind==='skin')
 const skin=points.filter(v=>v.kind==='skin')
 const curve=get('head')
 for(let key of Object.keys(t))curve.dataset[key]=t[key]
 curve.dataset.forehead=forehead.filter(q=>!q.far||q.edited).length;curve.dataset.top=apex.length
 curve.dataset.samples=points.length
 const area=(s,pts)=>{
   const visible=pts.filter(v=>v.kind==='skin').length
   const edits=pts.filter(v=>v.kind==='edit').length
   if(!pts.length)return ''
   return '<tr><td>'+s+'</td><td>'+visible+'</td><td>'+(pts.length-visible-edits)+'</td><td>'+edits+'</td></tr>'
 }
 const pr=h.prior
 const ref=get('estimateTools')
 ref.hidden=!!p.synthetic||!!p.profile||!h.enabled||Math.abs(h.L.yaw)>22
 const verified=skin.filter(q=>q.verified).length
 curve.dataset.corrected=verified
 curve.dataset.hairPrior=pr?.hairWeight||0
 curve.dataset.hairSectors=pr?.sections||0
 curve.dataset.hairlineSectors=pr?.inner||0
 curve.dataset.vault=pr?.state||''
 let hint=''
 if(pr){
   const n=pr.spans.filter(Number.isFinite).length
   hint='结合 '+n+' 组可见比例'+(pr.ear.lateral!=null?'和双耳边缘':'')+'，弱约束被遮挡的部分。'
   if(pr.hairWeight){
     hint+='照片里的头发接近「'+hairStyles[pr.style][0]+'」。'
     if(pr.current){
       const inner=pr.inner?'和 '+pr.inner+' 组可见发际线':''
       hint+='用 '+pr.sections+' 组左右对称的头发外缘'+inner+'，区分头形和蓬松度的影响。'
       if(!pr.inner)hint+='缺少可靠的发际线，建议复核橙线。'
     }else hint+='已参考 '+pr.sections+' 组外缘与预设发型的差异。'
   }else if(pr.state==='covered'){
     hint+='这次拟合没有用头发的外缘推算头形。'
   }
   if(pr.state==='sparse')hint+='稀疏发际仍会影响头皮高度。'
 }
 if(verified)hint+='已用邻近肤色与背景对比复核 '+verified+' 处外缘。'
 const topHidden=top.filter(v=>v.kind==='hair').length
 let caption=!h.enabled?'已暂停头形调整。可在拟合强度下重新勾选「头形」。':
   !p.parts?'分区不可用，头形按底模和标点估计。':
   manual?'已采用 '+manual+' 处手动校正。未标记的遮挡处仍按头形估计。':
   p.synthetic?'这张推测图的可见边缘已降权，不能替代实拍。':
   t.crop>3?'画面截断了部分头形，超出画框的部分不参与测量。':
   pr?.state==='bare'&&verified>=3?'头皮可见。已结合相邻方向的肤色变化修正分区。':
   pr?.state==='sparse'?'发际稀疏，头顶高度可信度较低。可拖动橙点校正。':
   pr?.hairWeight?'头顶被遮挡。橙线是参考发型后的头皮估计，可关闭发型参考对比。':
   topHidden>.55*top.length?'头顶大部分被头发遮住。橙色虚线是头皮估计，可拖动校正。':
   t.obstacle>6?'有配饰或其他遮挡。已排除遮挡边缘，橙点可拖动校正。':
   !skin.length?'没有可靠的外露皮肤边缘。按底模推估，可拖动橙点校正。':
   '已对齐可见的皮肤边缘。橙色虚线为推估，可拖动校正。'
 if(opt.mask&&p.parts)caption='紫色是头发，灰色是配饰或衣物。切换显示不影响遮挡排除。'
 if(opt.brush)caption='涂抹被错认成皮肤的头发或配饰。粉红区域不参与自动定位，手动点优先。'
 if(opt.bare)caption+=' 去发只影响预览。'
 get('headSummary').textContent=caption
 const readings=get('headInfo')
 const valid=!!skin.length&&h.enabled&&opt.strength===1
 const measurement=valid?'<p class="ph-tip">可见外缘径向偏差 '+h.original.pixels.toFixed(1)+' → '+h.score.pixels.toFixed(1)+' px</p>':''
 const types=[['顶部',['top']],['额颞',['side','forehead','face']],['耳廓',['ear']],['后脑',['back']]]
 readings.innerHTML='<table><thead><tr><th>区域</th><th>可见</th><th>推估</th><th>手动</th></tr></thead><tbody>'+
   types.map(([s,t])=>area(s,points.filter(v=>t.includes(v.zone)))).join('')+'</tbody></table>'+measurement+
   '<p class="ph-tip">沿头形每 2° 取样，共检查 '+points.length+' 处，其中 '+t.hair+' 处受头发遮挡。'+(t.omit?t.omit+' 处手动排除。':'')+'头发边缘不计入可见皮肤。可见外缘偏差仅统计可见皮肤。</p>'+
   (forehead.length?'<p class="ph-tip">另有 '+curve.dataset.forehead+' 个额头内侧参考点。白心点可拖动，遮挡处不参与自动拟合。</p>':'')+
   (hint?'<p class="ph-tip">'+hint+'</p>':'')+
   '<p class="ph-tip">单张正面无法确定后脑深度。建议补充同一人露出耳根的实拍侧照。生成角度只作低权重参考。</p>'
}
