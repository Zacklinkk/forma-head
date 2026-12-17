'use strict'
const $=id=>document.getElementById(id)
const show=(id,html)=>$(id).innerHTML=html
const write=(id,value)=>$(id).textContent=value
const d=JSON.parse($('data').textContent)
$('data').remove()
const {gallery,images,old,loads,mass,original,geometry}=d
const title=i=>gallery.items[i].title
const fmt=(n,k=2)=>Number.isFinite(n)?n.toFixed(k):'—'
const thousands=n=>n.toLocaleString('zh-CN')
const inc=(v,p=1)=>(v>0?'+':'')+fmt(v,p)
const allAngles={face:'正面',left:'斜侧',side:'正侧',oblique:'后侧',back:'背面',crown:'俯视'}
const liftAngles={face:'正面',left:'斜侧',side:'正侧',back:'背面'}
function buttonGroup(id,options,on,pick){
 const el=$(id);el.replaceChildren()
 for(let [key,label]of Object.entries(options)){
   const b=document.createElement('button')
   b.type='button';b.innerHTML=label;b.dataset.key=key
   b.setAttribute('aria-pressed',String(key===String(on)))
   b.addEventListener('click',()=>{
     for(const x of el.children)x.setAttribute('aria-pressed',String(x===b))
     pick(key)
   })
   el.appendChild(b)
 }
}
function mkTable(names,records,hot=-1){
 const cells=(arr,tag)=>arr.map((x,j)=>'<'+tag+(hot===j?' class="hot"':'')+'>'+x+'</'+tag+'>').join('')
 return '<table><thead><tr>'+cells(names,'th')+'</tr></thead><tbody>'+records.map(r=>'<tr>'+cells(r,'td')+'</tr>').join('')+'</tbody></table>'
}
const tile=(title,value,unit='')=>'<div><span>'+title+'</span><b>'+value+(unit?' <small>'+unit+'</small>':'')+'</b></div>'
const cutHref=i=>'Forma-v7.6-发型.html#cut='+i
function frame(im,caption,which){
 return '<div class="frame '+(which?'clip':'')+'"><img alt="'+caption+'" src="'+im+'"><label class="'+(which?'fresh':'')+'">'+caption+'</label></div>'
}
function compare(id,a,b,slider=false){
 const stage=$(id),percent=+(stage.dataset.at||50)
 stage.classList.toggle('compare',slider)
 stage.innerHTML=frame(a,'7.5 原版')+frame(b,'7.6 新版',true)
 if(!slider)return
 stage.style.setProperty('--pivot',percent+'%')
 const line=document.createElement('div');line.className='seam';stage.appendChild(line)
 const input=document.createElement('input')
 input.type='range';input.min=0;input.max=100;input.value=String(percent);input.className='drag'
 input.setAttribute('aria-label','拖动分界线对照新旧造型')
 input.oninput=()=>{stage.dataset.at=input.value;stage.style.setProperty('--pivot',input.value+'%')}
 stage.appendChild(input)
}
const looks={
  7:'耳上是最宽的弧线。耳下逐渐内收，后颈留短层。可以用「发梢内外卷」单独调整收口。',
  8:'发根抬高，两侧随头型向外展开。外层长发掠过肩膀，短层落在锁骨附近。',
  9:'发圈是第二个固定点。耳前碎发自然垂下，发圈后的马尾先向外抛，再沿重力方向回落。',
  10:'相邻发束的卷度和相位略有差异。从斜侧看颧弓外侧的波峰，以及前后错开的发尾。',
  11:'蓬度主要在颅顶和枕部，低位收束后再散开。「马尾散开」调节发圈下方的宽度。'
}
let cut=8,angle='face',slider=false
function lift(){
 compare('twins',old[cut][angle],images[cut][angle],slider)
 const x=mass.find(a=>a.id===cut),y=original.find(a=>a.id===cut)
 const delta=k=>inc(x[k][1]-y[k][1])
 write('cutTitle',title(cut))
 show('dist',tile('发顶',delta('top'))+tile('单侧',delta('side'))+tile('后脑',delta('rear')))
 write('cutNote',looks[cut]);$('cutLink').href=cutHref(cut)
}
const m=Object.fromEntries([7,8,9,10,11].map(i=>[i,'<img alt="" src="'+d.colors[i]+'"><span>'+title(i)+'</span>']))
buttonGroup('cuts',m,cut,key=>{cut=+key;lift()})
buttonGroup('layout',{pair:'并排',drag:'拖动叠看'},'pair',k=>{slider=k==='drag';lift()})
buttonGroup('liftAngles',liftAngles,angle,key=>{angle=key;lift()})
let style=12,direction='left',tab='all',volumeKey='normal'
function single(){
 const form=loads.find(o=>o.id===style)
 const layered=d.vary[style],key=layered?volumeKey:'normal'
 const frameSet=key==='normal'?images[style]:layered[key]
 $('groomRange').hidden=!layered
 if(layered){
   const deltas=d.movement[style][key]
   write('volumeDelta',deltas?['发顶','单侧','后脑'].map((name,i)=>name+' '+inc(deltas[i])).join('　'):'自然档使用这款发型原有的蓬度。')
 }
 show('solo','<img src="'+frameSet[direction]+'" alt="'+title(style)+' · '+allAngles[direction]+'"><span class="badge">'+allAngles[direction]+'</span>')
 write('name',form.title);write('numbers',thousands(form.curves)+' 条引导线　·　'+thousands(form.points)+' 个曲线点')
 $('groomLink').href=cutHref(style)+(key==='normal'?'':'&lift='+key)
}
function library(){
 const list=gallery.order.filter(i=>{
   const a=gallery.items[i].kind
   return tab==='all'||tab==='women'&&a>=2||tab==='short'&&a<2||tab==='loose'&&(a===2||a===3)||tab==='tied'&&a>=4
 })
 if(!list.includes(style))style=list[0]
 const names=Object.fromEntries(list.map(i=>['c'+i,'<img src="'+d.colors[i]+'" alt="">'+title(i)]))
 buttonGroup('library',names,'c'+style,k=>{style=+k.slice(1);single()})
 single()
}
buttonGroup('volumeLevels',Object.fromEntries(d.liftLevels.map(q=>[q.key,q.name])),volumeKey,key=>{volumeKey=key;single()})
buttonGroup('family',{all:'全部',women:'女士',short:'短发',loose:'披发',tied:'马尾'},tab,k=>{tab=k;library()})
buttonGroup('allAngles',allAngles,direction,k=>{direction=k;single()})
const trio=$('trio'),trioStyles=$('trioStyle')
for(let id of gallery.order.filter(id=>d.vary[id]))trioStyles.add(new Option(title(id),id))
let trioAngle='face'
function trioDraw(){
 const id=+trioStyles.value
 const markup=d.liftLevels.map(({key,name,bulk})=>{
   const frame=key==='normal'?images[id]:d.vary[id][key]
   const vals=d.movement[id][key]||[0,0,0]
   const metric=['发顶','单侧','后脑'].map((name,i)=>'<span>'+name+' <strong>'+inc(vals[i])+'</strong></span>').join('')
   return '<a href="'+cutHref(id)+'&lift='+key+'" rel="noopener" target="_blank"><img src="'+frame[trioAngle]+'" alt="'+title(id)+' · '+name+' · '+allAngles[trioAngle]+'"><b>'+name+' '+inc(100*bulk,0)+'</b><div>'+metric+'</div></a>'
 }).join('')
 show('trioPhotos',markup)
}
function openTrio(id,view){
 if(!d.vary[id])return
 trioStyles.value=String(id)
 trioAngle=view
 buttonGroup('trioAngles',allAngles,trioAngle,k=>{trioAngle=k;trioDraw()})
 trioDraw()
 trio.showModal()
 trio.scrollTop=0
}
$('showTrio').onclick=()=>openTrio(cut,angle)
$('showTrioBook').onclick=()=>openTrio(style,direction)
$('showTrio').hidden=!d.vary[8]
$('closeTrio').onclick=()=>trio.close()
trioStyles.onchange=trioDraw
trio.addEventListener('click',e=>{
 if(e.target!==trio)return
 const b=trio.getBoundingClientRect()
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)trio.close()
})
// The measurement sheet is available without a WebGL context.
{
 const dial=$('dial'),keys=gallery.order.filter(i=>d.response[i])
 const labels=['发型','发顶','单侧','后脑']
 const head='<div role="row">'+labels.map(label=>'<span role="columnheader">'+label+'</span>').join('')+'</div>'
 const row=i=>'<div role="row" data-style="'+i+'"><span role="rowheader"><button type="button" aria-haspopup="dialog">'+
    title(i)+'</button></span>'+labels.slice(1).map(()=>'<span role="cell"><i></i><b></b></span>').join('')+'</div>'
 show('measureList',head+keys.map(row).join(''))
 const limit=Math.ceil(Math.max(...keys.map(i=>Math.max(...d.response[i].flat().map(Math.abs)))))
 const rows=Array.from($('measureList').querySelectorAll('[data-style]'),r=>{
   const id=Number(r.dataset.style)
   r.querySelector('button').onclick=()=>openTrio(id,'left')
   return [id,Array.from(r.querySelectorAll('[role=cell]'))]
 })
 const labelsByValue=Object.fromEntries(d.liftLevels.map(q=>[Math.round(q.bulk*100),q.name]))
 const refresh=()=>{
    const v=Number(dial.value)
    write('dialValue',(v>0?'+':'')+v)
    for(const b of $('dialPresets').children)b.setAttribute('aria-pressed',String(+b.dataset.key===v))
    for(const [id,cells]of rows){
       const numbers=d.response[id][v+100]
       cells.forEach((slot,j)=>{
          const amount=numbers[j],m=amount/limit*50
          const bar=slot.firstChild
          bar.style.width=Math.abs(m)+'%'
          bar.style.left=50+Math.min(m,0)+'%'
          bar.style.background=amount>=0?'var(--teal)':'var(--hot)'
          slot.lastChild.textContent=inc(amount)
       })
    }
 }
 for(const q of d.liftLevels){
    const key=Math.round(q.bulk*100),b=document.createElement('button')
    b.type='button'
    b.dataset.key=String(key)
    b.textContent=labelsByValue[key]
    b.onclick=()=>{dial.value=String(key);refresh()}
    $('dialPresets').appendChild(b)
 }
 dial.addEventListener('input',refresh)
 refresh()
}
const sweep=d.sweep
write('matrixText','在 '+Object.keys(sweep.variants).length+' 个头型上分别试了 '+sweep.styles.length+' 种女士发型，每款测 5 个档位，共 '+sweep.sets+' 次。'+sweep.unchanged[0]+' 组的头皮、'+sweep.unchanged[1]+' 组的发根坐标始终一致。'+sweep.ties+' 组扎发的发圈固定点'+(sweep.unchanged[2]===sweep.cases?'也没有移动。':'有变化。'))
const scaleRange=([a,b])=>inc(a)+' 至 '+inc(b)
show('matrixTable',mkTable(['外缘','逐档向外','自然到丰盈','贴服到丰盈'],['top','side','rear'].map((k,i)=>{
 const q=sweep.growth[k]
 return [['发顶','单侧','后脑'][i],q.monotone+' / '+sweep.cases,scaleRange(q.fromNormal),scaleRange(q.total)]
})))
write('matrixRisks','按发束中心线各区域的第 99 百分位测量，长度单位为模型毫米。'+(sweep.draped?'在纳入衣物接触后，检查了 '+thousands(sweep.draped.bands)+' 处转折，超过 105° 的有 '+sweep.draped.over105+' 处。':'')+'这项测试使用六种人为设定的头型，检验控制是否稳定，不能代替对造型的审美判断。')
const steps=[
 ['绑定发根','每个发根用头皮三角面和重心坐标定位，颅顶和枕部变化时重新计算。'],
 ['梳理方向','按发际线、分缝、头旋和鬓角组织毛流。油头另有梳背方向和梳齿纹理。'],
 ['分层吹整','托起发根和外层弧线，保留下层衬发。短发沿耳周渐收，长发分开走向肩前和肩后。'],
 ['整理发尾','用同一束内的不同长度和弯曲幅度形成卷度。马尾分别固定发根和发圈。'],
 ['避让与摆动','先处理头皮和耳廓，再让发梢随转头和衣领改变位置。固定发根，侧面和后部也参与摆动。'],
 ['校验与输出','浏览器、GLB 导出和 Blender 引导线复用相同的基础曲线。材质和渲染结果会有差异。']
]
show('process',steps.map(([a,b])=>'<article><b>'+a+'</b><p>'+b+'</p></article>').join(''))
show('proof',tile('发型预设',gallery.items.length)+tile('引导线总数',thousands(geometry.all))+tile('转头姿态',geometry.turns))
write('limits','复测了 '+thousands(geometry.samples)+' 个静态采样点、'+thousands(geometry.moving)+' 个转头采样点和 '+thousands(geometry.shoulder)+' 个衣领附近的发束采样点。分别检测到 '+geometry.inside+'、'+geometry.contact+'、'+geometry.garment+' 个穿入超过 0.5 模型毫米的点。这是发束中心线抽检，没有逐根检查所有细丝，也不能排除任意滑块组合下的穿插。')
const samples={R3:'样例三',R1:'样例一',R2:'样例二',ear:'耳根特写'}
let subject='R3',pos=1
function face(){
 const ear=subject==='ear'
 const names=ear?['正面','斜侧','正侧','后侧']:['正面','斜侧','正侧']
 if(pos>=names.length)pos=names.length-1
 compare('faces',...d.sections[subject][pos])
 buttonGroup('faceAngles',names,pos,k=>{pos=+k;face()})
 write('faceTitle',ear?'耳廓、耳根和镜腿':samples[subject])
 write('faceInfo',({
   R3:'外轮廓包括脸侧。把外轮廓直接当作脸正面的宽度，会把面颊到耳前的一段摊平。现在分别检查轮廓投影、眉弓、颧部、面颊和下颌的前后关系。',
   R1:'先看头部外缘是否连续，再观察颧部到下颌角的收束。暗部、胡须和表情会影响标点与肤纹。',
   R2:'微侧脸的近侧和远侧宽度受相机影响。求解时先处理转头和透视，再回到同一组形状参数。低分辨率照片里部分肤纹主要来自底模。',
   ear:'耳廓与头侧共用连续皮肤表面。调整耳根、对耳轮、耳屏和耳垂的过渡，再让眼镜的两根镜腿和鼻托按实际曲面贴合。'
 })[subject])
 show('faceFacts',ear?'<p>抽查 '+d.ears.n+' 组参数，每组检查 '+thousands(d.ears.faces)+' 个三角面。出现翻面、异常缩小或无效数值的组合有 '+d.ears.fail+' 组。这个测试检查网格稳定性，无法判断个体耳形是否准确。</p>':'<p>在照片面板里切到「正侧」，按下「转折线」。可分别修正眉弓、颧部、脸颊和下颌处的转折。尽量用真实的侧面照片复核。</p>')
}
buttonGroup('samples',samples,subject,k=>{subject=k;face()})
const take=k=>$('turnShot').src=d.siteImages[k]
buttonGroup('sectionView',{oblique:'斜侧预览',drag:'拖动红点',profile:'正侧预览'},'oblique',take)
const cohorts={sensor:'相机正面',plain:'扫描渲染',other:'相机斜侧',stress:'渲染变化',template:'参照复核'}
const methodNames={legacy:'7.5 单图',mean:'训练集均值',half:'旧版半深度',pred:'只用预测',joint:'默认单图',direct:'直接三维拟合'}
const parts={brow:'眉弓',zygoma:'颧部',cheek:'面颊',jaw:'下颌',chin:'颏部'}
let cohort='sensor',yaw=0,active=false
const colors=[[50,72,151],[54,143,187],[87,203,173],[242,218,120],[226,87,67]]
const ramp=Array.from({length:256},(_,i)=>{
 const u=4*i/255,j=Math.min(3,Math.floor(u))
 return 'rgb('+colors[j].map((v,k)=>Math.round(v+(colors[j+1][k]-v)*(u-j))).join(',')+')'
})
function updateHeat(){
 if(!active)return
 const a=yaw*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a)
 const p=d.heat.xyz.map(([x,y,z],i)=>[x*cs+(z-16)*sn,-y-36,(z-16)*cs-x*sn,i])
 p.sort((a,b)=>a[2]-b[2])
 const frame=d.heat[cohort==='plain'?'plain':'real']
 const max=cohort==='plain'?2.8:4
 write('heatMax',max+(cohort==='plain'?' 参考单位及以上':' mm 及以上'))
 for(const can of $('maps').querySelectorAll('canvas')){
   const ctx=can.getContext('2d')
   const W=can.width,H=can.height
   const unit=Math.min(W/146,H/166)
   ctx.clearRect(0,0,W,H)
   const map=frame.distance[can.dataset.model]
   for(const [x,y,z,i]of p){
     const radius=unit*1.39
     ctx.fillStyle=ramp[Math.max(0,Math.min(255,Math.floor(255*map[i]/max)))]
     ctx.fillRect(W*.5+unit*x-radius,H*.5+unit*y-radius,2*radius,2*radius)
   }
 }
}
let paint=0
function setAngle(a){
 yaw=Math.max(-86,Math.min(86,a))
 for(const b of $('regions').children)b.setAttribute('aria-pressed',String(Number(b.dataset.key)===yaw))
 if(!paint)paint=requestAnimationFrame(()=>{paint=0;updateHeat()})
}
function heatmap(){
 const keys=['legacy','joint','direct']
 show('maps',keys.map(k=>'<figure><canvas width="560" height="500" tabindex="0" role="img" aria-label="'+methodNames[k]+'误差分布，可拖动或用方向键旋转" data-model="'+k+'"></canvas><figcaption>'+methodNames[k]+'</figcaption></figure>').join(''))
 buttonGroup('regions',{0:'正面',42:'斜侧',75:'侧部'},yaw,k=>setAngle(+k))
 let touch=null
 for(const el of $('maps').querySelectorAll('canvas')){
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);touch=[e.clientX,yaw]}
  el.onpointermove=e=>{if(touch)setAngle(touch[1]+(e.clientX-touch[0])*.52)}
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>touch=null
  el.onkeydown=e=>{if(e.key.startsWith('Arrow')){setAngle(yaw+(['ArrowRight','ArrowUp'].includes(e.key)?10:-10));e.preventDefault()}}
 }
 updateHeat()
}
function chart(v,unit){
 const rows=v.peopleScores.filter(x=>x.every(Number.isFinite)).sort((a,b)=>a[0]-b[0])
 const end=1.08*Math.max(...rows.flat())
 write('reviewers',rows.length+' 人')
 const pct=a=>fmt(100-100*a/end,2)+'%'
 const txt=([x,y,z],i)=>'第 '+(i+1)+' 例　旧版 '+fmt(x,3)+unit+'　默认单图 '+fmt(y,3)+unit+'　直接拟合 '+fmt(z,3)+unit
 const nums=rows.map(([x,y,z],i)=>'<button aria-label="'+txt([x,y,z],i)+'"><b style="top:'+pct(Math.max(x,y))+';height:'+fmt(100*Math.abs(x-y)/end)+'%"></b><i class="old" style="top:'+pct(x)+'"></i><i class="'+(y>x?'worse':'')+'" style="top:'+pct(y)+'"></i></button>')
 show('people',nums.join(''))
 const b=Array.from($('people').children)
 function select(i){b.forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)));write('onePerson',txt(rows[i],i))}
 b.forEach((el,i)=>{el.onclick=()=>select(i);el.onpointerenter=()=>select(i);el.onfocus=()=>select(i)})
 select(Math.max(0,rows.findIndex(([x,y])=>x<y)))
}
let arcArea='cheek',opponent='legacy',station=8
const contourArms={legacy:'7.5 单图',pred:'只用预测',direct:'直接三维'}
const legendLabel={...contourArms,reference:'三维参照',joint:'默认单图'}
function arcs(){
 const dataset=d.profiles[cohort]
 $('arcView').hidden=!dataset
 if(!dataset)return
 const q=dataset[arcArea],x=q.x,traces=q.data
 const models=['reference',opponent,'joint']
 const margin=50,step=482/(x[8]-x[0]),top=28
 const max=Math.ceil(Math.max(...Object.values(traces).flat())/2)*2
 const zero=top+step*(max+.15),height=zero+54
 const px=j=>margin+step*(x[j]-x[0])
 const py=v=>zero-step*v
 const cursor=px(station)
 const swatches={reference:'#303c54',joint:'#3246dc',legacy:'#ba592e',pred:'#a15189',direct:'#008470'}
 const labels=(tx,y,t,alignment='middle')=>'<text x="'+tx+'" y="'+y+'" fill="#52617b" text-anchor="'+alignment+'" font-size="17">'+t+'</text>'
 let svg='<svg viewBox="0 0 566 '+height+'" role="img" aria-label="'+parts[arcArea]+'从内侧到外侧的平均截线，朝上为后方">'
 for(let i=0;i<=max;i+=max<=12?3:4){
    svg+='<path d="M '+margin+' '+py(i)+' H '+px(8)+'" fill="none" stroke="#dfe4ed" stroke-width="1.1"/>'+labels(margin-12,py(i)+5,i+'','end')
 }
 for(let j=0;j<=8;j+=2){
    svg+='<path d="M '+px(j)+' '+py(max)+' V '+zero+'" stroke="#eaeef4"/>'+labels(px(j),zero+34,Number(x[j].toFixed(1))+'')
 }
 svg+='<path d="M '+cursor+' '+(top-5)+' V '+(zero+9)+'" stroke="#8b9fc7" stroke-dasharray="4 5" />'
 for(let a of models){
    const row=traces[a]
    const line=row.map((v,j)=>px(j)+','+py(v)).join(' ')
    svg+='<polyline points="'+line+'" fill="none" stroke="'+swatches[a]+'" stroke-width="'+(a==='reference'?5:3.2)+'" stroke-linecap="round" stroke-linejoin="round" '+(a===opponent?'stroke-dasharray="8 7"':'')+'/>'
    svg+=row.map((v,j)=>'<circle cx="'+px(j)+'" cy="'+py(v)+'" r="'+(j===station?6:3)+'" stroke="'+swatches[a]+'" fill="white" stroke-width="2.8"/>').join('')
 }
 show('arcChart',svg+'</svg>')
 const band=station===0?'内端':station===8?'外端':'第 '+(station+1)+' 个位置'
 const signed=v=>v===0?'0.00':(v<0?'−':'+')+fmt(Math.abs(v))
 write('arcProbe',band+'，离脸中线 '+fmt(x[station],1)+'%')
 $('arcRange').setAttribute('aria-valuetext',$('arcProbe').textContent)
 const val=traces.reference[station]
 show('arcReads',models.map(a=>'<div><i style="background:'+swatches[a]+'"></i><span>'+legendLabel[a]+'</span><b>'+fmt(traces[a][station])+'%</b><small>'+(a==='reference'?'基准':signed(traces[a][station]-val)+' 个百分点')+'</small></div>').join(''))
 const sign=u=>Math.abs(u)<.005?'接近参照':(u<0?'少后收 ':'多后收 ')+fmt(Math.abs(u))+' 个百分点'
 write('arcBias',parts[arcArea]+'区有 '+q.n+' 人可比。外端相对内端的平均深度差，'+legendLabel[opponent]+sign(q.signed[opponent])+'，默认单图'+sign(q.signed.joint)+'。')
}
buttonGroup('arcAreas',parts,arcArea,k=>{arcArea=k;arcs()})
buttonGroup('arcOpponents',contourArms,opponent,k=>{opponent=k;arcs()})
$('arcRange').oninput=e=>{station=Number(e.target.value);arcs()}
$('arcChart').addEventListener('click',ev=>{
 const box=$('arcChart').firstElementChild.getBoundingClientRect()
 station=Math.max(0,Math.min(8,Math.round(((ev.clientX-box.x)*566/box.width-50)/482*8)))
 $('arcRange').value=station;arcs()
})

function study(){
 arcs()
 const v=d.scores[cohort],unit=v.metric==='mean'?' mm':'%',gainUnit=unit==='%'?' 个百分点':' mm'
 const scalar=(x,k=3)=>fmt(x,k)+unit
 const key=v.metric,levels=v.values,primary=a=>levels[a][key].mean
 const p=v.paired['joint-legacy'][key]
 const sub=cohorts[cohort]
 const text={
  sensor:'BIWI 的 20 位参与者，每人取一张近正面彩照。用独立处理的多帧深度作参照，预测时只输入照片。',
  other:'同一批 20 位参与者，各取约左转、右转 22° 的实拍帧，分别只用一张照片求形。每人平均两张后再汇总。',
  plain:'AST-Face 的 24 位留出对象。每人一份中性扫描，生成一张无纹理正面图作为输入。这个试验控制了背景和光照，与自然实拍分开计算。',
  stress:'同一批 24 位留出对象，每人 4 个新光照、姿态或投影组合。每次只输入一张渲染图，按人计算均值。',
  template:'用 BIWI 的跟踪模板替换融合的深度面作参照，复查同一批 20 人的单图结果。参照口径不同，不能作为另外 20 位计入。'
 }
 write('sampleInfo',text[cohort]+' 共 '+v.eligible+' 张，成功检测 '+v.detected+' 张，使用预测器 '+v.supervised+' 张。')
 write('unit',unit==='%'?'占参考脸宽的百分比 · 越低越好':'毫米 · 越低越好')
 const names=Object.keys(methodNames).filter(k=>levels[k]?.[key])
 const top=Math.max(...names.map(primary))
 show('bars',names.map(k=>'<div class="datum '+(k==='joint'?'current':k==='direct'?'direct':'')+'"><span>'+methodNames[k]+'</span><i style="--len:'+fmt(primary(k)/top*100)+'%"></i><b>'+scalar(primary(k))+'</b></div>').join(''))
 write('evidence','默认单图的中位数为 '+scalar(levels.joint[key].median)+'，第 90 百分位为 '+scalar(levels.joint[key].p90)+'。与旧版配对的平均改善量为 '+fmt(p.gain,3)+gainUnit+'，95% 区间为 '+fmt(p.ci[0],3)+' 到 '+fmt(p.ci[1],3)+gainUnit+'。')
 show('gap','与直接三维拟合的差距缩小了<b>'+fmt(p.closed*100,1)+'%</b>')
 write('estimate',p.n+' 人中 '+p.wins+' 人较旧版误差更低。默认单图距离直接拟合仍差 '+fmt(p.remaining,3)+gainUnit+'。')
 write('reference','计算方法为旧版到默认单图的平均误差降幅，除以旧版到直接拟合的平均误差差值。这个比例不能当作人物相似度。')
 const mat=Object.entries(parts).map(([k,label])=>[label,...['legacy','pred','joint','direct'].map(a=>fmt(levels[a]['sections.profile.'+k+'.retreat']?.mean,3)+'%')])
 show('sectionErrors',mkTable(['区域','7.5 单图','只用预测','默认单图','直接三维'],mat,3))
 const highest=mat.slice().sort((a,b)=>parseFloat(b[3])-parseFloat(a[3]))[0]
 write('weakness','默认单图残差最大的是'+highest[0]+'。每人平均有 '+fmt(levels.joint['sections.n'].mean,1)+' 条完整横截线可比，最多 50 条。侧段平均切线角偏差从 '+fmt(levels.legacy.inclination.mean,2)+'° 变为 '+fmt(levels.joint.inclination.mean,2)+'°。')
 active=['plain','sensor'].includes(cohort)
 $('heatBlock').hidden=!active
 if(active)heatmap()
 chart(v,unit)
 const mc=d.matched[cohort]
 $('baselineCheck').hidden=!mc
 if(mc){
   const rows=[['同组平均脸',scalar(mc.otherAverage)],['随机换一人的预测',scalar(mc.otherDraw)],['自己的照片',scalar(mc.own)]]
   show('baselineTable',mkTable(['输入形状','平均表面误差'],rows,1))
   write('baselineText',mc.count+' 人中有 '+mc.betterThanAverage+' 人使用自己的照片优于同组平均脸，平均误差减少 '+fmt(mc.gainVsAverage,3)+gainUnit+'。共有 '+mc.pairings+' 种不同人的配对，逐一计算后，'+mc.betterThanDrawMean+' 人优于用其他人替代时的平均结果。')
 }
 $('moreAngles').hidden=!active||!d.next
 if(active&&d.next){
   const w=d.next[cohort],c=w.gains.single
   const compare=[['原版联合三视角',scalar(w.values.original[key])],['默认单张正面',scalar(w.values.single[key])],['减弱侧面自动修正后',scalar(w.values.adjusted[key])]]
   show('cameraTable',mkTable(['同一批 '+w.people+' 人','平均表面误差'],compare,1))
   write('cameraNote','这项复测沿用原测试对象，方案是在看到首轮多视角退化后，用开发数据选定的。'+(cohort==='sensor'?'输入为同一人的正面和约 ±22° 实拍帧。':'输入由同一扫描以正面和 ±34° 原位渲染得到。')+' 对比默认单图，调整后的三图方案有 '+c.better+' 人改善，平均改善 '+fmt(c.average,3)+gainUnit+'。未用生成式侧照替代实测视角。')
 }
}
buttonGroup('cohorts',cohorts,cohort,k=>{cohort=k;study()})
const measures={top:'颅顶高度',breadth:'上半头宽',back:'后脑深度'}
const vault=d.vault
function reverse(){
 if(!vault){write('scalpLimits','此预览尚未导入遮挡检查。');return}
 const summary=vault.score
 const comparison=t=>mkTable(['误差 / mm','固定底模','可见部位','加发型参考'],Object.entries(measures).map(([k,title])=>[title,...['fixed','skin','combined'].map(a=>fmt(t.metrics[k][a].mae))]),3)
 const select=document.createElement('select');select.setAttribute('aria-label','选择遮挡的发型')
 for(const k of [...gallery.order,-1])select.add(new Option(k<0?'无发参照':title(k),k))
 select.value='8';$('scalpSelect').replaceChildren(select)
 function choose(){
   const id=+select.value,s=id<0?vault.bare:vault.styles[id]
   const rows=vault.rows.filter(q=>q.preset===id)
   show('heads',rows.map((q,i)=>'<figure><img alt="合成头型 '+String.fromCharCode(i+65)+'" src="'+d.heads[q.k]+'"><figcaption>头型 '+String.fromCharCode(i+65)+'</figcaption></figure>').join(''))
   const cell=(q,k)=>'<span>'+fmt(q.truth[k],1)+'</span><i> → </i><b>'+fmt(q.combined?.[k],1)+'</b>'
   show('scalpStats',mkTable(['头型','颅顶高度','上半头宽','后脑深度'],rows.map((q,i)=>[String.fromCharCode(i+65),...Object.keys(measures).map(k=>cell(q,k))])))
   show('scalpSummary','<p>当前发型检测成功 '+s.count+' / '+s.asked+'，下表汇总各维度的平均绝对误差。</p><div class="tableWrap">'+comparison(s)+'</div>')
 }
 select.onchange=choose;choose()
 show('scalpAll',comparison(summary))
 const n=summary.count
 const b=summary.metrics.back
 write('scalpLimits','有发图检测成功 '+n+' / '+summary.asked+'，发型首选命中 '+summary.top1+' 张，前三命中 '+summary.top3+' 张，有 '+summary.used+' 张应用了发型参考。颅顶高度和上半头宽可以从图中推断一部分。后脑深度的误差只比固定底模少 '+fmt(b.fixed.mae-b.combined.mae,2)+' 毫米，估计值与真值的相关系数为 '+fmt(b.combined.correlation,2)+'，仅凭这组正面渲染图无法可靠还原后脑。')
 const rear=d.back
 const methods={single:'仅正面',oblique:'正面和带发斜侧',bareOblique:'正面和无发斜侧',profile:'正面和无发正侧',full:'带发三面和无发正侧',allBare:'无发四面'}
 const direction={front:'正面',left:'左斜 44°',right:'右斜 44°',bare:'正面 · 无发',bareLeft:'左斜 44° · 无发',bareRight:'右斜 44° · 无发',profile:'正侧 90° · 无发'}
 const side=$('rearMethod')
 for(const [k,label] of Object.entries(methods))side.add(new Option(label,k))
 side.value='profile'
 let current=0
 const headName=i=>'样本 '+(i+1)
 const error=(row,method)=>Math.abs(row[method].back-row.truth.back)
 const measuresRear=['top','breadth','back']
 show('rearTable',mkTable(['拍摄组合','头高误差','头宽误差','后深误差'],Object.keys(methods).map(k=>[methods[k],...measuresRear.map(f=>fmt(rear.data[k][f]))]),3))
 const intervals=['single','oblique','profile']
 show('rearBySubject',mkTable(['后深误差','仅正面','加带发斜侧','加无发正侧'],rear.results.map((q,i)=>[headName(i),...intervals.map(s=>fmt(error(q,s)))])))
 function setRear(){
   const m=side.value
   const row=rear.results[current]
   show('rearPhotos',rear.kinds[m].map(a=>'<figure><img src="'+d.heads[row.k+'-'+a]+'" alt="'+direction[a]+'"><figcaption>'+direction[a]+'</figcaption></figure>').join(''))
   write('rearReading',headName(current)+' 的后脑深度为 '+fmt(row.truth.back)+' 毫米，估计为 '+fmt(row[m].back)+' 毫米，相差 '+fmt(error(row,m))+' 毫米。')
   const light=(key,n)=>$(key).querySelectorAll('tbody tr').forEach((q,i)=>q.classList.toggle('chosen',i===n))
   light('rearTable',Object.keys(methods).indexOf(m));light('rearBySubject',current)
 }
 side.onchange=setRear
 buttonGroup('rearTabs',Object.fromEntries(rear.results.map((q,i)=>[i,headName(i)])),current,k=>{current=+k;setRear()})
 setRear()
 const wins=rear.results.filter(q=>error(q,'profile')<error(q,'single')).length
 write('rearComment','相对单正面，增加一张能看见后脑的正侧照后，'+wins+' / '+rear.results.length+' 例的后脑深度误差降低。仅加带发斜侧照时，均值几乎未变。无发斜侧照组的误差反而变大，轮廓看得更多时，相机尺度和朝向的偏差仍会影响拟合。')
}
const tabs=['lift','catalog','planes','study','scalp']
const initialized=new Set()
function go(){
 const id=location.hash.slice(1),key=tabs.includes(id)?id:'lift'
 for(const n of tabs)$(n).hidden=n!==key
 for(const item of document.querySelectorAll('nav a'))item.setAttribute('aria-current',String(item.hash==='#'+key))
 if(!initialized.has(key)){
    initialized.add(key)
    if(key==='lift')lift()
    if(key==='catalog')library()
    if(key==='planes'){face();take('oblique')}
    if(key==='study')study()
    if(key==='scalp')reverse()
 }
 document.title=document.querySelector('section:not([hidden]) h1').textContent+' · 相形 7.6'
 window.scrollTo(0,0)
}
window.addEventListener('hashchange',go)
go()
