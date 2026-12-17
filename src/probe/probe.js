import {plot} from './chart.js'
import {icon} from '../icons.js'
import {download} from '../export.js'
import {hairStyles} from '../lib/groom-styles.js'
import {measure,closest,csv} from './measure.js'
import {overlay} from './overlay.js'

const $=s=>document.querySelector(s)
const one=n=>n.toFixed(1)
const mm=n=>one(n)+' mm'
const diff=n=>(n>=.05?'+':'')+one(Math.abs(n)<.05?0:n)
const views={
 0:[-26,22,1.24,24],1:[48,27,1.25,22],2:[-15,10,1.23,16],
 3:[39,22,1.22,27],4:[-30,18,1.22,28],5:[26,29,1.22,28],
 6:[0,66,1.47,49],7:[41,2,1.06,3],8:[85,1,.98,-22],
 9:[-110,4,.96,-21],10:[-158,4,.93,-23],11:[-130,4,.94,-24],
 12:[-30,23,1.19,19],13:[48,26,1.21,22],14:[-39,15,1.18,26],
 15:[32,6,1.06,9],16:[-42,0,.91,-19],17:[54,5,.92,-12],18:[-54,3,1.03,-17]
}
const titles=['分缝和前发','顶区与两鬓','刘海的落点','前发向侧面梳开','发根抬升','前发分束','旋心向外展开','耳侧与下颌','肩前与肩后','高位扎点','后脑的波浪','低位扎点','侧分的主梳线','后梳走向','额前上扬','短卷层次','大卷弧线','薄刘海与高束','锁骨与发梢转向']
const button=(id,ic,tip,name='')=>'<button id="strand'+id+'" title="'+tip+'" aria-label="'+tip+'">'+icon(ic,18)+(name?'<span>'+name+'</span>':'')+'</button>'
const launch=`
 <div class="strandMain">
  <button id="strandRead" aria-expanded="false" aria-controls="strandData">
   <i>${icon('ruler',20)}</i><div><b id="strandTitle"></b><small id="strandHint"></small></div>
   <span>${icon('chevron-up',15)}</span>
  </button>
  <div class="strandBar"></div>
  ${button('Compare','columns-2','记录当前发束作对照','对照')}
  ${button('View','scan-search','回到这个发型的观察角度','看重点')}
  ${button('Turn','rotate-3d','左右转头','转头')}
  ${button('Clear','x','清除测量')}
 </div>
 <div id="strandData" class="glass" hidden>
  <div class="strandHeader"><strong>发束测量</strong>${button('Fold','chevron-down','收起读数')}</div>
  <div class="strandGuide">
   <div><i></i>发根<i></i>发梢<i></i>发圈</div>
   <p>在旋转工具下轻点头发，拖动画面可以换角度。高亮线显示整束路径，含被挡住的部分。分屏右侧只选择当前显示的引导线。</p>
   <p>点「对照」保留虚线，再调节发长、旋向或用笔刷梳发。共享发根的预设间可以追踪同一束，切换发束组会清空读数。</p>
  </div>
  <div id="strandStats" hidden>
   <div class="strandMetrics">
    <div>沿束弧长<strong id="arc"></strong></div>
    <div>根梢直距<strong id="chord"></strong></div>
    <div id="strandLast"><span id="strandTail"></span><strong id="tip"></strong></div>
   </div>
   <div class="strandVector"><b>发梢相对发根</b><span id="vector"></span></div>
   <canvas id="strandPlot" aria-label="发束在俯视和侧视方向上的形状"></canvas>
   <small>每格 <b id="strandScale"></b>。方向以人物自身为准。<br>青色为发根，橙色为发梢，蓝点为发圈。</small>
   <div class="strandExtra"><span id="deltaText"></span>${button('Save','download','保存当前采样坐标 CSV','坐标 CSV')}</div>
  </div>
  <label class="strandLock"><input type="checkbox" id="strandAuto" checked>切换预设时自动选择观察角度</label>
 </div>`
function component(v,s){
 if(Math.abs(v)<.05)return '0'
 return s[v>0?0:1]+one(Math.abs(v))
}
function set(el,t){if(el.textContent!==t)el.textContent=t}
export function mount(app){
 const {ui,stage:s}=app,view=$('#view')
 const tray=document.createElement('section')
 tray.id='strandTray';tray.className='glass';tray.hidden=true
 tray.setAttribute('aria-label','发束测量')
 tray.innerHTML=launch;view.append(tray)
 const show=overlay(s)
 const B=name=>$('#strand'+name)
 const locked=B('Auto'),title=B('Title'),hint=B('Hint'),read=B('Read')
 const contrast=B('Compare'),clear=B('Clear'),info=B('Data'),stats=B('Stats')
 const guide=info.querySelector('.strandGuide')
 const panel=$('#panel')
 function relocate(){
   if(info.hidden||document.body.classList.contains('focus')){
     if(info.parentNode!==tray)tray.append(info)
   }else if(info.parentNode!==panel)panel.prepend(info)
 }
 let selected=null,previous=null,current=null,kind=null,id=6
 function expand(v){
   info.hidden=!v;read.setAttribute('aria-expanded',String(v))
   relocate()
   if(v)panel.scrollTop=0
 }
 function reset(){
   selected=previous=current=kind=null;expand(false);show(null)
 }
 function snap(){
   const [yaw,pitch,zoom,panY]=views[id]
   const compact=s.width<470||s.height<505
   Object.assign(s.cam,{yaw,pitch,zoom:compact?zoom*.92:zoom,panX:0,panY})
   if(s.hair.kind>=2)app.frameHair()
   app.camera();s.changed=true
 }
 function look(i){
   if(ui.tab!=='hair'||s.waitHair||s.hair.kind!==(hairStyles[i][1].cutStyle||0))return
   id=i
   if(kind!==null&&s.hair.kind!==kind)reset()
   if(locked.checked)snap()
   s.changed=true
 }
 function draw(){
   const active=!!ui.measure&&ui.tab==='hair'&&!ui.compare&&s.mode===0&&s.options.hair&&ui.tool!=='head'
   if(tray.hidden===active){
     tray.hidden=!active;view.classList.toggle('strandMode',active)
     if(!active){show(null);expand(false)}
   }
   if(!active)return
   relocate()
   if(s.waitHair){show(null);set(title,'正在梳理发束');set(hint,'加载三维曲线');return}
   if(kind!==null&&s.hair.kind!==kind)reset()
   if((hairStyles[id][1].cutStyle||0)!==s.hair.kind)id=[0,6,7,8,9,11][s.hair.kind]
   current=selected===null?null:measure(s,selected)
   show(current,previous)
   guide.hidden=!!current
   stats.hidden=clear.hidden=contrast.hidden=!current
   tray.classList.toggle('measuring',!!current)
   tray.classList.toggle('baseline',!!previous)
   if(!current){
     const brush=ui.tool==='comb'
     set(title,brush?'梳发中':'轻点头发，测量一束')
     set(hint,brush?'点「完成」后可以选择发束':titles[id]+' · 拖动旋转')
     return
   }
   const m=current,d=m.delta
   const tip=previous?m.pts.at(-1).distanceTo(previous.pts.at(-1)):0
   set(title,mm(m.length)+'  ·  #'+(m.id+1))
   set(hint,previous?'发梢移位 '+mm(tip):m.tail===null?'直距 '+mm(m.chord)+' · 详情':'扎点以下 '+mm(m.tail))
   const hintText=previous?'取消发束对照':'记录当前发束作对照'
   if(contrast.title!==hintText){
     contrast.title=hintText;contrast.setAttribute('aria-label',hintText)
     set(contrast.querySelector('span'),previous?'已对照':'对照')
   }
   contrast.setAttribute('aria-pressed',String(!!previous))
   if(info.hidden)return
   set(B('Scale'),(plot(B('Plot'),m,previous)||0)+' mm')
   set($('#arc'),one(m.length));set($('#chord'),one(m.chord))
   set(B('Tail'),m.tail===null?'采样点':'扎点以下')
   set($('#tip'),m.tail===null?String(m.pts.length):one(m.tail))
   set($('#vector'),[component(d.x,'左右'),component(d.y,'上下'),component(d.z,'前后')].join('　'))
   set($('#deltaText'),previous?'弧长 '+diff(m.length-previous.length)+' · 发梢移位 '+one(tip):'发束 #'+(m.id+1))
 }
 function sample(x,y,touch){
   const hit=closest(s,x,y,touch?14:8)
   if(hit===null){app.toast('请点在发丝或可见的引导线上',1700);return}
   if(hit!==selected)previous=null
   kind=s.hair.kind;selected=hit;draw()
 }
 let down=null
 const cvs=s.canvas
 cvs.addEventListener('pointerdown',e=>{
   down=(!tray.hidden&&e.isPrimary&&!e.button&&!e.shiftKey&&ui.tool==='orbit')?
     {x:e.clientX,y:e.clientY,id:e.pointerId}:null
 })
 cvs.addEventListener('pointermove',e=>{
   if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>4)down=null
 })
 cvs.addEventListener('pointercancel',()=>{down=null})
 cvs.addEventListener('pointerup',e=>{
   const d=down;down=null
   if(!d||e.pointerId!==d.id||Math.hypot(e.clientX-d.x,e.clientY-d.y)>4||s.waitHair||tray.hidden)return
   const b=cvs.getBoundingClientRect()
   sample(e.clientX-b.left,e.clientY-b.top,e.pointerType==='touch')
 })
 read.onclick=()=>{expand(info.hidden||info.parentNode===panel&&panel.scrollTop>45);draw()}
 B('Fold').onclick=()=>expand(false)
 B('Turn').onclick=()=>{expand(false);app.press(null,'turn')}
 B('View').onclick=()=>{expand(false);snap()}
 clear.onclick=()=>{reset();draw()}
 contrast.onclick=()=>{
   if(!current||s.waitHair)return
   previous=previous?null:current
   draw()
   if(previous)app.toast('虚线保留这一刻的发束，可以继续梳理',2350)
 }
 B('Save').onclick=()=>{
   if(!current||s.waitHair)return
   download(new Blob([csv(current,kind)],{type:'text/csv;charset=utf-8'}),'Forma-发束-'+kind+'-'+(current.id+1)+'.csv')
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false)})
 return {draw,look,reset}
}
