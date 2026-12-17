const modes=['联合拟合','单图预测','标点对照']
const titles=['眉弓','颧部','面颊','下颌']
const rowId=[0,4,6,8]
export function sidePanel(btn){
 return `<div id="ph-volume" hidden>
  <div class="ph-row"><h3>面部立体形态</h3><span class="ph-small" id="ph-activeModel"></span></div>
  <div class="ph-methods" aria-label="求形方式">${modes.map((t,i)=>btn('method:'+i,'',t)).join('')}</div>
  <p class="ph-tip" id="ph-method-hint"></p>
  <div class="ph-perspective">
    <div class="ph-sight">${[0,45,90].map((a,j)=>btn('angle:'+a,'',['正面','斜侧','正侧'][j])).join('')}</div>
    ${btn('fold','spline','转折线','','显示或收起模型的面部转折点')}
  </div>
  <div id="ph-strip" hidden>
    <div class="ph-levels">${titles.map((name,i)=>btn('slice:'+i,'',name)).join('')}</div>
    <div id="ph-section"></div>
    <p class="ph-tip">取曲面转向约 33° 的位置。浅色段标出 25° 到 43° 的范围，可拖动照片上的红点。</p>
    <div class="ph-row"><span class="ph-small">从上方看 · 鼻尖朝下</span>${btn('releaseFold','','还原转折点','plain')}</div>
  </div>
 </div>`
}
export function syncSide(root,fit,im,method,display,loading,enabled){
 const el=q=>root.querySelector(q)
 const b=q=>el('[data-photo="'+q+'"]')
 const btnState=(k,on)=>{b(k).setAttribute('aria-pressed',String(!!on));b(k).classList.toggle('ph-on',!!on)}
 el('#ph-volume').hidden=!fit
 if(!fit)return
 for(let i=0;i<3;i++)btnState('method:'+i,method===i)
 const learned=fit.learned
 el('#ph-activeModel').textContent=learned?'已估计纵深':fit.spatial?'截线求形':'标点求形'
 const hint=el('#ph-method-hint')
 hint.textContent=method===2?'沿用旧版标点解法，使用当前网格作对照。':!learned?'当前使用几何标点。局部排除、仅用主点或过大的转角会停用单图预测。':method===1?'按一张正面照预测静态形状。可切回联合拟合校正轮廓。':'从照片估计深度，再结合可见轮廓和标点调整。实拍侧照能补充纵深。'
 if(learned&&fit.merged&&method===0)hint.textContent=fit.merged.n>1?'正面预测提供基础形状，'+fit.merged.n+' 张实拍照共同校正轮廓。自动侧面修正已减弱。':'使用一张实拍照。生成的侧面只作弱参考。'
 const can=!!fit.spatial&&im&&!im.profile&&!im.synthetic&&enabled[3]&&display.detail<0
 if(!loading)b('fold').disabled=!can
 btnState('fold',can&&display.fold)
 const on=can&&display.fold
 el('#ph-strip').hidden=!on
 if(!on)return
 for(let i=0;i<4;i++)btnState('slice:'+i,display.slice===i)
 if(!loading)b('releaseFold').disabled=!Object.keys(im.turnEdits||{}).length
}
export function drawSection(root,display,view){
 const clip=root.querySelector('#ph-section')
 if(!display.fold||!view.turn||!view.contours)return
 const id=rowId[display.slice]
 const left=view.contours[id],right=view.contours[28-id]
 const a=view.turn[id].site,b=view.turn[28-id].site
 // The plot scale is common across all slices. Preserve aspect ratio.
 const p=([x,,z])=>[145+1.51*x,88+1.51*z]
 const xz=v=>p(v).map(n=>n.toFixed(2)).join(',')
 const outer=[left,right].map(row=>row.reduce((a,b)=>Math.abs(a[0])>Math.abs(b[0])?a:b))
 const ratio=Math.round(100*(b[0]-a[0])/(outer[1][0]-outer[0][0]))
 const paths=[left,right].map((row,j)=>{
   const curve=row.filter(v=>v[2]>-45)
   return `<polyline points="${curve.map(xz).join(' ')}" fill="none" stroke="#216c65" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.7"/>`
 }).join('')
 const marks=[a,b].map(r=>{const [x,y]=p(r);return `<circle cx="${x}" cy="${y}" r="4.3" fill="#d64f3f" stroke="white" stroke-width="1.5"/>`}).join('')
 const ranges=[id,28-id].map(k=>{
   const range=view.turn[k].range
   if(!range)return ''
   const [a,b]=range
   return `<path d="M${xz(a)} L${xz(b)}" stroke="#ed8974" opacity=".35" stroke-linecap="round" stroke-width="7"/>`
 }).join('')
 const title=titles[display.slice]+'转折点间距约占该层宽度的 '+ratio+'%'
 clip.innerHTML=`<svg viewBox="0 0 290 144" role="img" aria-label="${title}"><path d="M145 38V134 M16 88H274 M16 55H274 M16 120H274" stroke="#e3e7ef" stroke-dasharray="3 4"/><path d="M${xz(a)} L${xz(b)}" fill="none" stroke="#df6759" stroke-width="1.5" stroke-dasharray="4 3"/>${ranges}${paths}${marks}<text x="145" y="17" text-anchor="middle" font-size="11" fill="#4b5671">转折间距 / 局部宽度　${ratio}%</text></svg>`
}
