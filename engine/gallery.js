const $=id=>document.getElementById(id),$$=s=>[...document.querySelectorAll(s)]
const {titles,directions,shots,counts}=BOOK,order=[6,1,0,4,3,5,2,7,8,10,9,11]
const notes=[
 '看头顶分缝向两侧展开，经过耳上方后向后收拢。',
 '顶区短发朝前偏斜，太阳穴上方逐渐剪短。侧面适合比较短碎和寸头的长度。',
 '额前发束向下并略微偏斜，发梢分开落在眉毛上方。',
 '额发横向偏梳，耳上发束沿太阳穴向后，下缘贴近耳廓。',
 '分缝周围先抬高再自然下落。可在编辑器调整发根支撑和发束间距。',
 '顶部的发束向侧方散开，鬓角和颈后各自收短。',
 '从俯视看发旋向四周展开。侧面可检查耳廓上方的渐淡，背面可看后颈收口。',
 '偏分从额前斜向后展开。发束在耳侧拱起，下颌附近向内收，颈后剪得比两侧短。',
 '脸侧发束向下垂，接近肩膀时前后分开。颈侧的短层落在两者之间。可以在编辑器调整分开的位置。',
 '头顶与颈后向同一发圈收拢。发圈前的发束受两端约束，发圈以下的马尾可以自由摆动。',
 '相邻发束有不同的弯曲起点和波长。可以在背面比较波浪与过肩长发的末端分布。',
 '两侧绕过耳廓，在颈后汇合。发圈附近较紧，向下逐渐散开。'
]
const extra=['above','below','top','quarter','jaw','temple']
const tilt=['上方 35°','下方 24°','头顶','斜上方','下颌缘','鬓角']
const refs=['left1','left2','left3','right1','right2','right3']
const names=['左侧 · 前','左侧 · 侧','左侧 · 后','右侧 · 前','右侧 · 侧','右侧 · 后']
const num=i=>String(i).padStart(2,'0')
const frame=i=>i>=24?extra[i-24]:String(15*i).padStart(3,'0')
let leftCut=1,kind='hair'
const counterpart=[4,6,3,2,0,2,1,8,10,11,8,9]
for(const key of ['basePick','otherPick']){
 $(key).innerHTML=order.map(j=>'<option value="'+j+'">'+titles[j]+'</option>').join('')
 $(key).onchange=e=>{
  const id=Number(e.target.value)
  if(key==='basePick'){if(id===style)style=leftCut;leftCut=id}
  else{if(id===leftCut)leftCut=style;style=id}
  update()
 }
}
let view='hair',style=6,angle=0,turn=0,ref=0,layout='pair',timer=0
const active=(s,v)=>$$(s).forEach(el=>el.setAttribute('aria-pressed',el.dataset[Object.keys(el.dataset)[0]]===String(v)))
function shot(other,key,label){
 const url=shots[key],img=$(other?'other':'main'),save=$(other?'save2':'save')
 if(img.dataset.current!==key){img.src=save.href=url;img.dataset.current=key;save.download='Forma-'+key+'.'+(url.startsWith('data:image/png')?'png':url.startsWith('data:image/jpeg')?'jpg':'webp')}
 img.alt=$(other?'right':'left').textContent=label
}
function card(id,label,src){
 const b=document.createElement('button')
 b.dataset.card=id
 b.innerHTML='<img class="thumb" alt="" src="'+shots[src]+'"><span>'+label+'</span>'
 $('cards').append(b)
}
function update(){
 const hair=view==='hair',spin=view==='turn'
 $('layout').hidden=$('legend').hidden=!hair
 const comparing=hair&&layout==='compare'
 $('pairs').hidden=!comparing
 $('lengths').hidden=!hair
 $('screen').classList.toggle('single',spin||hair&&layout!=='pair'&&!comparing)
 if(comparing){
  if(leftCut===style)leftCut=counterpart[style]
  const [key,a,p,name]=directions[angle]
  $('index').textContent=num(order.indexOf(style)+1)+' / 12'
  $('title').textContent='发型对比'
  $('sub').textContent=name+'  ·  选择两款发型同步切换视角'
  $('basePick').value=String(leftCut);$('otherPick').value=String(style)
  $('read').textContent='切换下拉菜单选择左右两款发型。点选发型库可更换右图。'
  $('origin').textContent='拍摄方向一致，取景随长度调整'
  $('legend').hidden=kind!=='flow'
  shot(false,kind+leftCut+'-'+key,titles[leftCut])
  shot(true,kind+style+'-'+key,titles[style])
  active('[data-card]',style);active('[data-layout]',layout);active('[data-dir]',angle);active('[data-kind]',kind)
  return
 }
 if(hair){
  const [key,a,p,name]=directions[angle],suffix=style+'-'+key
  $('index').textContent=num(order.indexOf(style)+1)+' / 12'
  $('title').textContent=titles[style]
  $('sub').textContent=name+'  ·  '+counts[style].toLocaleString('zh-CN')+' 条引导线'
  $('read').textContent=notes[style]
  $('origin').textContent='同一模型与机位 · 引导线按区域抽样显示'
  shot(false,(layout==='flow'?'flow':'hair')+suffix,layout==='flow'?'毛流方向':'实际发丝')
  if(layout==='pair')shot(true,'flow'+suffix,'毛流方向')
  active('[data-card]',style);active('[data-layout]',layout);active('[data-dir]',angle)
 }else if(spin){
  const regular=turn<24,label=regular?turn*15+'°':tilt[turn-24]
  $('index').textContent=num(turn+1)+' / 30'
  $('title').textContent='精修头像 · '+label
  $('sub').textContent=regular?'水平旋转  ·  15° 间隔':'补充机位  ·  俯仰与局部轮廓'
  $('read').textContent='同一个三维头像的 24 个水平角度和 6 个补充视角。原始照片中看不见的区域来自模型估计。'
  $('origin').textContent='WebGL 渲染 · 960 × 1080'
  shot(false,frame(turn),label)
  $('range').value=regular?turn:0
  $('value').textContent=regular?label:'附图'
  $('play').textContent=timer?'暂停':'旋转'
  active('[data-card]',turn)
 }else{
  $('index').textContent=num(ref+1)+' / 06'
  $('title').textContent='参考图推测 · '+names[ref]
  $('sub').textContent='每组 4 个生成视角，共 24 幅'
  $('read').textContent='这六组图由一张正面参考图生成。侧貌、后脑、耳形和发型可能有偏差，角度近似。请用「头部转台」检查模型的精确旋转角度。'
  $('origin').textContent='AI 生成参考 · 仅供比对'
  shot(false,'original','用户提供的原图');shot(true,refs[ref],'AI 推测视角')
  active('[data-card]',ref);active('[data-dir]',ref)
 }
}
function stop(){if(timer){clearInterval(timer);timer=0;if($('play'))$('play').textContent='旋转'}}
function setView(v){
 stop()
 view=['hair','turn','ref'].includes(v)?v:'hair'
 document.body.dataset.view=view
 active('[data-mode]',view)
 $('cards').replaceChildren()
 const dirs=a=>a.map((k,i)=>'<button data-dir="'+i+'">'+k+'</button>').join('')
 if(view==='hair'){
  $('catalog').textContent='发型库'
  $('sideNote').textContent='切换发型时保留当前机位，方便比较发根走向、蓬松度和发尾层次。'
  order.forEach(i=>card(i,titles[i],'hair'+i+'-face'))
  $('dirs').innerHTML=dirs(directions.map(d=>d[3]))
 }else if(view==='turn'){
  $('catalog').textContent='常用机位'
  $('sideNote').textContent='拖动角度滑块查看每一帧。点击旋转，播放完整一圈。'
  for(let j of [0,3,6,12,18,21])card(j,(15*j)+'°',frame(j))
  extra.forEach((key,j)=>card(j+24,tilt[j],key))
  $('dirs').innerHTML='<button id="play">旋转</button><input aria-label="水平角度" id="range" type="range" min="0" max="23" step="1"><output id="value"></output>'
  $('range').oninput=e=>{stop();turn=Number(e.target.value);update()}
  $('play').onclick=()=>{if(timer){stop();return}
    if(turn>23)turn=0
    timer=setInterval(()=>{turn=(turn+1)%24;update()},260);update()}
 }else{
  $('catalog').textContent='生成参考'
  $('sideNote').textContent='每一组都是从单张原图推测得出。点击图片上的下载按钮可以查看原尺寸。'
  refs.forEach((r,j)=>card(j,names[j],r))
  $('dirs').innerHTML=dirs(names.map(t=>t.replace('侧 · ','')))
 }
 update()
}
function nav(k,card=false){
 stop()
 if(view==='turn')turn=(k+30)%30
 else if(view==='ref')ref=(k+6)%6
 else if(card)style=k
 else angle=(k+6)%6
 update()
}
function step(d){nav((view==='turn'?turn:view==='ref'?ref:angle)+d)}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const {mode,card,dir,layout:item}=b.dataset
 if(mode){location.hash=mode;return}
 if(card!==undefined)nav(+card,true)
 else if(dir!==undefined)nav(+dir)
 else if(item){
  if(item==='compare'&&layout!=='compare'){
   leftCut=counterpart[style];kind=layout==='flow'?'flow':'hair'
  }
  layout=item;update()
 }else if(b.dataset.kind){kind=b.dataset.kind;update()}
 else if(['prev','next'].includes(b.id))step(b.id==='prev'?-1:1)
})
document.addEventListener('keydown',e=>{
 if($('measures').open)return
 if(e.target.type==='range'||e.target.tagName==='SELECT')return
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
})
let start=null
$('screen').onpointerdown=e=>{
 if(e.target.closest('a'))return
 start=e.clientX;stop();$('screen').setPointerCapture(e.pointerId)
}
$('screen').onpointermove=e=>{
 if(start===null)return
 const distance=e.clientX-start
 if(Math.abs(distance)>(view==='turn'?18:48)){step(distance>0?-1:1);start=e.clientX}
}
$('screen').onlostpointercapture=()=>start=null
onhashchange=()=>setView(location.hash.slice(1))
onhashchange()

// All bars within the current reading share a millimetre scale.
const measures=$('measures')
$('lengths').onclick=()=>{
 const ids=layout==='compare'?[leftCut,style]:[style]
 $('m-names').textContent=ids.map(id=>titles[id]).join('  /  ')
 const regions=[['frontal','前额'],['crown','顶区'],['temporal','两鬓'],['posterior','后脑']]
 const report=id=>BOOK.profiles[id].regions
 const max=Math.max(...ids.flatMap(id=>regions.map(([name])=>report(id)[name].arcLengthMM[2])))
 const scaled=x=>(100*x/max).toFixed(3)+'%'
 const val=x=>x.toFixed(x<10?2:1)
 $('chart').innerHTML=regions.map(([name,label])=>{
   let bars=ids.map(id=>{
    const field=report(id)[name],[min,mid,limit]=field.arcLengthMM
    const title=titles[id]+' · '+label+' · '+field.count.toLocaleString('zh-CN')+' 条引导线，区间 '+val(min)+' 至 '+val(limit)+' 毫米，中位数 '+val(mid)+' 毫米'
    return '<div class="m-row" title="'+title+'" aria-label="'+title+'">'+
      (ids.length===2?'<span>'+titles[id]+'</span>':'')+
      '<div class="m-track"><i style="left:'+scaled(min)+';width:'+scaled(limit-min)+'"></i><b style="left:'+scaled(mid)+'"></b></div>'+
      '<strong>'+val(mid)+'</strong></div>'
   }).join('')
   return '<div class="m-block"><span>'+label+'</span><div>'+bars+'</div></div>'
 }).join('')
 measures.showModal()
}
$('close-report').onclick=()=>measures.close()
measures.addEventListener('click',e=>{
 if(e.target!==measures)return
 const r=measures.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)measures.close()
})
