import {intervals,updateSpan} from './lib/chord.js'
import {evaluateSection,draftSection,crossSections,positionOverlay} from './section.js'
import {measures} from './lib/section-data.js'
import {action,choice,toggle,field,$} from './control.js'
import {clamp} from './rig.js'
export function sectionPanel(ui,state){
 let ref=measures[ui.section],f=ref.muscle
 const opts=[0,1,2].map(m=>'<optgroup label="'+(['深层至皮肤间距','肌束长度','软垫厚度'][m])+'">'+measures.map((t,i)=>(t.pad?2:t.muscle?1:0)===m?'<option value="'+i+'" '+(ui.section===i?'selected':'')+'>'+t.label+'</option>':'').join('')+'</optgroup>').join('')
 return `<section>
 <div class="pair-choose">`+choice('study:0','深层至皮肤',!f&&!ref.pad)+choice('study:1','肌束走向',!!f)+choice('study:2','软垫',!!ref.pad)+`</div>
 <div class="station"><button data-act="prevStudy" aria-label="上一测点">‹</button><select aria-label="测量位置" id="probeSelect">`+opts+`</select><button data-act="nextStudy" aria-label="下一测点">›</button></div>
 <div class="caliper"><div><span>`+(f?'两端间距':ref.pad?'软垫厚度':'组织间距')+`</span><strong id="probeVal">—</strong></div>
 <dl><dt>初始间距</dt><dd id="probeInitial">—</dd><dt>`+(f?'近端':ref.pad?'内层':'深层')+`位移</dt><dd id="probeA">—</dd><dt>`+(f?'远端':ref.pad?'外层':'皮肤')+`位移</dt><dd id="probeB">—</dd></dl></div>
 <p class="detail">`+(ref.pad?'蓝线连接同一块推定软垫的内外层，数值取自当前网格。':f?'蓝线连接选定肌肉上的两个参考点。改变表情，可观察两端如何靠近或分开。':'蓝线连接皮肤和深层网格的同一对锚点。移动滑杆可观察两层各自的位移。')+`</p>
 `+(!f?'<section class="chord"><strong>蓝线穿过的组织 · mm</strong><div id="chordPlot"></div><small>按闭合截线估算。灰色表示未细分区域，可能包含结缔组织等。</small></section>':'')+`
 </section><section><div class="groupHead"><h3>`+(f?'肌肉驱动':'结构调节')+`</h3>`+action('clearStudy','rotate-ccw','还原','plain','还原这一组参数',14)+`</div>`+ref.controls.map(k=>field(k,state)).join('')+`</section>
 <section><div class="groupHead"><h3>切面角度</h3><span id="angleVal">`+ui.sliceAngle+`°</span></div>
 <input id="sliceAngle" type="range" min="-85" max="85" step="1" aria-label="切面绕测量线旋转" value="`+ui.sliceAngle+`">
 `+toggle('sectionPads','截面显示推定软垫',state)+toggle('live','自然动态',state)+`
 <p class="detail">滚轮缩放截面，拖动平移，双击回正。距离单位是模型毫米。图谱在单张正面参考图上配准，内部结构与厚度为推定值。</p>
 </section>`
}
export function makeStudy(stage,ui,state){
 const area=$('#sectionBox'),plot=$('#draft'),pin=$('#probeMark'),view=$('#view')
 area.querySelector('.line').innerHTML=action('scaleDown','minus','','square','缩小切面',16)+action('scaleUp','plus','','square','放大切面',16)+action('centerSection','focus','','square','切面回正',16)
 function compact(){return view.clientWidth<762||view.clientHeight<540}
 function layout(){
  const show=ui.mode===4,small=compact()
  view.classList.toggle('cross',show);view.classList.toggle('mobileCut',small&&show)
  view.classList.toggle('plotOnly',show&&small&&ui.detailOpen)
  area.hidden=!show||(small&&!ui.detailOpen)
  pin.hidden=!show
  $('#toggleStudy').hidden=!show||!small
  $('#toggleStudy').textContent=ui.detailOpen?'看三维':'看切面'
  stage.changed=true
 }
 function focus(){
  ui.stZoom=1.08;ui.stPan=[0,0];ui.sliceAngle=0
  if($('#sliceAngle')){$('#sliceAngle').value=0;$('#angleVal').textContent='0°'}
  stage.changed=true
 }
 function zoom(scale){
  ui.stZoom=clamp(ui.stZoom*scale,.39,3.5);stage.changed=true
 }
 function change(n){
  ui.section=(n+measures.length)%measures.length;focus();ui.detailOpen=true
  if(measures[ui.section].pad)state().flags.sectionPads=true
  layout()
 }
 let drag=null
 plot.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-140,140)*.0019))},{passive:false})
 plot.onpointerdown=e=>{drag=[e.clientX,e.clientY,...ui.stPan];plot.setPointerCapture(e.pointerId)}
 plot.onpointermove=e=>{
  if(!drag)return
  const [x,y,a,b]=drag
  ui.stPan=[clamp(e.clientX-x+a,-.32*plot.clientWidth,.32*plot.clientWidth),clamp(e.clientY-y+b,-.33*plot.clientHeight,.33*plot.clientHeight)]
  stage.changed=true
 }
 plot.onlostpointercapture=()=>drag=null;plot.ondblclick=focus
 new ResizeObserver(layout).observe(view)
 new ResizeObserver(()=>stage.changed=true).observe(plot)
 const set=(id,v)=>{const d=$(id);if(d&&d.textContent!==v)d.textContent=v}
 const number=v=>v.toFixed(1)+' mm'
 let last=0,lastKey='',shapes=null
 function draw(){
   if(stage.mode!==4||!stage.meshes.atlas)return
   const q=evaluateSection(stage,ui)
   stage.u.slicePlane.value.copy(q.plane)
   stage.u.padStudy.value=state().flags.sectionPads?1:0
   if(!view.classList.contains('plotOnly'))positionOverlay(pin,stage,q)
   let time=performance.now()
   let sectionData=null
   if(!area.hidden||$('#chordPlot')){
    // On a moving head the section is in head coordinates. Reuse contours for camera-only changes.
    let tag=[stage.revision,ui.section,ui.sliceAngle,...Object.values(stage.action).map(v=>Math.round(v*100))].join('_')
    if(tag!==lastKey||!shapes){
     shapes=crossSections(stage,q);last=time;lastKey=tag
    }
    if(!q.ref.muscle){
     sectionData=intervals(shapes,q,true)
     updateSpan($('#chordPlot'),sectionData,q.span)
    }
    if(!area.hidden)draftSection(plot,shapes,q,ui.stZoom,ui.sliceAngle,state().flags.sectionPads,ui.stPan)
    set('#studyName',q.ref.label)
   }
   set('#probeVal',number(q.span));set('#probeA',number(q.inner));set('#probeB',number(q.outer));set('#probeInitial',number(q.base))
   stage.section={materials:sectionData,a:q.a.toArray(),b:q.b.toArray(),span:q.span,outer:q.outer,inner:q.inner,base:q.base,loops:shapes?.length||0,normal:q.normal.toArray()}
 }
 return {layout,draw,change,zoom,focus}
}
