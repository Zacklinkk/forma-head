import previews from'./lib/salon-icons.json' with {type:'json'}
import {liftLevels}from './lib/groom-levels.js'
import {hairStyles,hairKeys,salonOrder}from './lib/groom-styles.js'
import {browPanel}from './lib/brow-ui.js'
import {windowFor,amplitude} from './tuning.js'
import {pairs,sideValue,isPaired} from './cranial.js'
import extraLabels from './lib/labels.json'
import {shapeKeys,actionKeys,clamp} from './rig.js'
import {ratios,ratioTable} from './ratios.js'
import {sectionPanel} from './section-ui.js'
import {icon} from './icons.js'
import {demos,localVoices} from './speech.js'
export const $=s=>document.querySelector(s)
export const all=s=>Array.from(document.querySelectorAll(s))
export const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const labels={...extraLabels,browLight:'眉色明度',earReveal:'露耳程度',templeLift:'额角发根挑高',tailArc:'马尾弧高',tailSwing:'马尾落向',sideTuck:'左右耳后收束',partCurve:'分线弧度',graduation:'前后层次差',waveShift:'卷度起点',pomade:'定型后梳',grooves:'梳齿纹理',hemTurn:'内扣与外翘',curtain:'薄刘海覆盖',blowout:'蓬松吹整',barrel:'大卷弧度',faceVeil:'脸侧碎发',tailBloom:'马尾散开',recession:'发际与头顶稀疏度',frameRise:'镜架高度',frameSize:'镜片大小',frameDepth:'镜架前后',noRim:'无框程度',monochrome:'黑白强度',earFold:'对耳轮起伏',earTragus:'耳屏与对耳屏',earCrease:'耳前与耳后沟',earRoot:'耳根凹口',helixTurn:'上耳轮外旋',earJoin:'耳垂贴合',partLow:'颈侧垂落',templeArc:'额角蓬起',combAcross:'横向侧梳',combBack:'前落与后梳',combRise:'前发抬升',photoColor:'照片肤色与细节',photoFeminine:'照片女性基底',combRadius:'梳理范围',combStrength:'梳理力度',
 jawTaper:'下颌向内收束',jawSlope:'下颌线斜度',malarSweep:'颧弓前后弧度',orbitTurn:'外眼眶后收',browTurn:'眉弓外缘转折',malarTurn:'颧部转折',cheekTurn:'颊部转折',jawTurn:'下颌转折',templeSpan:'耳上颅宽',earHollow:'耳前凹陷',ramusWidth:'下颌角外展',ramusDepth:'下颌角前后',
 eyeLevel:'眼眶高低',browSpan:'眉间距',browHeight:'整眉高低',browBody:'眉弓上下宽度',noseOffset:'鼻尖左右位置',lipOffset:'口唇左右位置',chinOffset:'颏尖左右位置',lowerHeight:'下面部高度',midHeight:'中面部高度',
 nasal:'鼻部整体',bridge:'鼻梁高度',tip:'鼻尖前突',alar:'鼻翼宽度',rotation:'鼻尖上旋',
 malar:'颧骨高度',zygoma:'颧弓宽度',browBone:'眉弓前突',orbit:'眼眶扩展',spacing:'双眼间距',maxilla:'上颌前突',
 mandible:'下颌宽度',jawDrop:'下颌角下移',chin:'下巴长度',chinWidth:'下巴宽度',jawArc:'下颌圆润度',chinOut:'下巴前突',lowerFace:'下半脸宽度',width:'整体脸宽',
 malarPad:'颧前饱满度',buccalPad:'下颊饱满度',mentalPad:'颏部软垫',browPad:'前额饱满度',cheekFill:'面颊饱满度',masseter:'咬肌厚度',temple:'太阳穴饱满度',ears:'耳廓外展',lips:'双唇厚度',mouthWidth:'嘴唇宽度',upperLip:'上唇厚度',lowerLip:'下唇厚度',upperDepth:'上唇前突',lowerDepth:'下唇前突',oralSupport:'口周整体支撑',
 lipSide:'唇线两侧',cornerLevel:'嘴角高度',lipCurve:'唇线弧度',eversion:'上唇外翻',lowerEversion:'下唇外翻',lipPeak:'唇峰高低',lipDepth:'双唇前突',philtrum:'人中长度',eyeSize:'眼睛大小',slant:'外眼角高度',pupil:'瞳孔大小',
 smile:'嘴角上扬',wide:'展唇',round:'圆唇',part:'上下唇分离',bite:'下唇内收',press:'抿唇',sneer:'提上唇',flare:'鼻翼舒张',squint:'眯眼',raise:'抬眉',knit:'皱眉',close:'闭眼',
 jaw:'下颌张开',jawSide:'下颌侧移',tongue:'舌尖抬起',gazeX:'视线 · 左右',gazeY:'视线 · 高低',yaw:'头部左右',nod:'低头仰头',roll:'头部侧倾',
 vitality:'自然动作幅度',blinkRate:'眨眼频率',spring:'发梢摆幅',articulation:'口型幅度',acting:'神态幅度',rate:'播放速度',
 lightAngle:'光线方向',lightHeight:'光线高度',gain:'主光强度',warmth:'冷暖',exposure:'亮度',gloss:'皮肤光泽',detail:'皮肤纹理',flush:'红润度',bulk:'蓬松度',parting:'分缝位置',fringeLen:'刘海长度',disorder:'发束散开',sweep:'梳理方向',fiberDensity:'细发密度',hairShine:'发丝光泽',
 cut:'剖面位置',span:'肌肉显示宽度',opacity:'皮肤不透明度',radius:'笔刷半径',strength:'推拉强度'
}
export const parts=[
 ['鼻骨','骨骼',[15,16],'支撑鼻根和鼻背上部。试试调整鼻梁高度。','bridge'],
 ['鼻软骨','软骨',[22,23,24,25,26],'鼻中隔软骨与两侧大翼软骨共同支撑鼻尖和鼻翼。','nasal'],
 ['颧骨','骨骼',[9,10],'构成眼眶外下缘与面颊的突出部。','malar'],
 ['额骨','骨骼',[0],'塑造前额与眶上缘。','browBone'],
 ['上颌骨','骨骼',[11,12],'承托上牙，在鼻旁和上唇深面形成支撑。','maxilla'],
 ['下颌骨','骨骼',[21,27,28,29,30],'张口时以两侧髁突附近为轴旋转，并带动下牙。','jaw'],
 ['牙列','口腔',Array.from({length:28},(_,j)=>31+j),'上牙与上颌相连，下牙跟随下颌活动。','jaw'],
 ['颈椎','骨骼',[159,160,161,162,163,164,165,166,167,168,169,170],'颈部沿头颈交界到肩部逐渐减少随动。','yaw'],
 ['颧大肌','表情肌',[82,83],'跨过脸颊向外上方牵拉嘴角，参与微笑。','smile'],
 ['眼轮匝肌','表情肌',[74,75,76,77],'睑部闭合眼睑，眶部参与用力闭眼。','close'],
 ['额肌','表情肌',[68,69],'牵拉眉部皮肤向上。','raise'],
 ['皱眉肌','表情肌',[70,71,72,73],'眉头向内下方聚拢。','knit'],
 ['鼻肌','表情肌',[78,79,80,81],'参与鼻翼和鼻孔形状变化。','flare'],
 ['口轮匝肌','表情肌',[96,97],'环绕口裂，参与闭唇与圆唇。','round'],
 ['上唇提肌群','表情肌',[84,85,86,87,88,89],'抬起上唇，影响鼻旁和面颊的形状。','sneer'],
 ['笑肌','表情肌',[94,95],'向外侧牵引嘴角，增加口裂宽度。','wide'],
 ['咬肌','咀嚼肌',[106,107,108,109],'从颧弓向下附着到下颌，影响后侧下脸宽度。','masseter'],
 ['颧前软垫','软组织',[250,251],'依据皮肤和深层组织间隙生成的体积。抬高颧骨和增加颧前软组织会产生不同的变化。','malarPad'],
 ['下颊软垫','软组织',[252,253],'贴合下半脸表面的软组织估计区域。调高数值可观察下颊局部的立体变化。','buccalPad'],
 ['颏部软垫','软组织',[254],'下颌骨与颏前皮肤之间推定的表浅组织。','mentalPad'],
 ['额部软垫','软组织',[255],'覆盖额肌的表浅组织估计区域。','browPad'],
 ['下颌旁软垫','软组织',[256,257],'从下颌体到下颌角的软组织，靠近骨缘的皮肤跟随较紧。','jowl'],
 ['颏下软垫','软组织',[258],'下巴与颈前之间的软组织估计区域。','submental'],
 ['颊肌','表情肌',[92,93],'从口腔外侧接入口轮匝肌，收缩时帮助约束口腔内容物。','wide'],
 ['降口角肌','表情肌',[98,99],'由下颌骨上行到口角，与口角其他肌束相接。','cornerLevel'],
 ['颈阔肌','颈肌',[195,196],'在颈前和下颌缘之间传递形变，在咬肌表面保留相对滑动。','neckTension'],
 ['胸锁乳突肌','颈肌',[197,198],'位于颈侧，转头时两端随头与胸廓产生相对位移。','yaw'],
 ['甲状软骨','软骨',[231],'两侧软骨板在颈前汇合，形成喉结。调节突出度、位置或宽度，比较外形。','throat'],
 ['环状软骨','软骨',[232],'位于甲状软骨下方。观察吞咽演示时，喉部轮廓随之上下移动。','throatHeight'],
 ['舌骨','骨骼',[158],'位于甲状软骨上方，在舌根与喉部之间。','neckFront']
]
export const nav=[['shape','塑形','sliders-horizontal'],['anatomy','解剖','layers'],['hair','发型','hair'],['act','表情','face-slightly-smiling'],['voice','语音','audio-lines'],['light','光影','sun']]
export const layerList=[[0,'皮肤','user-round'],[1,'肌肉','muscle'],[2,'骨骼','bone'],[3,'对照','layers-2'],[4,'切面','scan-search']]
export const tools=[['orbit','旋转','orbit'],['pinch','捏脸','pinch'],['brush','推拉','brush'],['head','转头','head']]
export const tips={comb:'拖动发束，空白处可以旋转视角',orbit:'拖动旋转视角，滚轮缩放，双击回正',pinch:'拖动面部控制点调整骨骼或软组织；侧视按住 Alt 可锁正面轮廓调深度',brush:'直接拖动皮肤，按 Shift 沿表面法线推拉',head:'拖动改变头部朝向，双击回正'}
export const tabs={
 shape:['常用','眼眉','鼻部','轮廓','口唇','比例','头颈','耳部','眉睫'],
 anatomy:['结构索引','分层观察','切面测量'],
 act:['表情','头部','自然动态'],
 light:['灯光','材质']
}
export const titles={shape:'面部塑形',anatomy:'解剖结构',hair:'发型与发丝',act:'表情与动作',voice:'语音驱动',light:'材质与灯光'}
import {facialPresets}from './lib/expressions.js'
export {facialPresets}
export const presets=[
 ['初始形态',{}],['高颧轮廓',{malar:.78,zygoma:.53,cheekFill:-.36,chinOut:.36,temple:-.15}],
 ['圆润面颊',{cheekFill:.63,chin:-.36,jawArc:.21,chinWidth:.13,lowerFace:.12,temple:.46,masseter:-.27,eyeSize:.24}],
 ['挺直鼻梁',{bridge:.74,nasal:.34,tip:.51,rotation:-.28,alar:-.27,browBone:.28}],
 ['开阔眼型',{orbit:.55,eyeSize:.82,slant:.31,spacing:.39,browBone:.22}],['清晰下颌',{mandible:.6,masseter:.47,jawDrop:.27,chinOut:.6,lowerFace:.23,cheekFill:-.31}]]
export const lights=[['柔光棚',{}],['伦勃朗',{lightAngle:57,lightHeight:42,gain:1.1,warmth:.43,exposure:.96}],['冷侧光',{lightAngle:-69,lightHeight:18,gain:1.31,warmth:-.71,exposure:.93}]]
export const lightKeys=['monochrome','photoColor','lightAngle','lightHeight','gain','warmth','exposure','gloss','detail','flush']
export {hairKeys,hairStyles}from './lib/groom-styles.js'
export const poseKeys=[...actionKeys,'close','jaw','jawSide','tongue','gazeX','gazeY','yaw','nod','roll']
export const defaultControls=Object.fromEntries([...shapeKeys,...pairs.map(k=>k+'Bias'),...poseKeys,...lightKeys,'frameRise','frameSize','frameDepth','noRim',...hairKeys,'pupil'].map(k=>[k,0]))
Object.assign(defaultControls,{combRadius:42,combStrength:.73,photoColor:1,dentalCover:.65,jawSpeech:1,lightAngle:-25,lightHeight:29,gain:1,warmth:.025,exposure:1.012,gloss:.88,detail:.91,flush:.58,cut:.46,span:.134,opacity:1,rate:1,articulation:1,acting:1,vitality:1,blinkRate:1,spring:1,hairShine:1,fiberDensity:1,radius:22,strength:.68})
export const defaults=()=>({side:0,values:{...defaultControls},combs:[],flags:{combMirror:false,live:!matchMedia('(prefers-reduced-motion: reduce)').matches,hair:true,specs:true,symmetry:true,lockFront:false,clay:false,pads:false,sectionPads:true,trace:true,follow:false,normal:false},brushes:[],hairColor:0,shirtColor:0,bg:0})
const range={
 pomade:[0,1,.01,'%'],grooves:[0,1,.01,'%'],curtain:[0,1,.01,'%'],recession:[0,1,.01,'%'],monochrome:[0,1,.01,'%'],frameRise:[-1,1,.01],frameSize:[-1,1,.01],frameDepth:[-1,1,.01],noRim:[0,1,.01,'%'],
 photoColor:[0,1,.01,'%'],cutStyle:[0,5,1],feminine:[0,1,.01,'%'],photoFeminine:[0,1,.01,'%'],dentalCover:[0,1,.01,'%'],jawSpeech:[.4,1.3,.01,'×'],yaw:[-52,52,1,'°'],nod:[-21,23,1,'°'],roll:[-21,21,1,'°'],gazeX:[-.34,.34,.01],gazeY:[-.23,.23,.01],
 smile:[-.78,1,.01],lightAngle:[-119,119,1,'°'],lightHeight:[-48,82,1,'°'],
 exposure:[.55,1.39,.01],gain:[.2,1.97,.01],gloss:[0,1.95,.01],detail:[0,1.85,.01],flush:[0,1.85,.01],
 fiberDensity:[0,1.9,.01,'×'],hairShine:[0,1.75,.01,'×'],blinkRate:[.44,1.76,.02,'×'],vitality:[0,1.7,.01,'×'],spring:[0,1.65,.01,'×'],articulation:[.4,1.26,.01,'×'],acting:[0,1.8,.01,'×'],rate:[.6,1.45,.05,'×'],
 cut:[.08,.92,.01,'%'],span:[0,.58,.005,'%'],opacity:[0,1,.01,'%'],combRadius:[9,88,1,' mm'],combStrength:[.05,1,.01,'%'],radius:[8,46,1,' mm'],strength:[.12,1,.01,'%']
}
export const spec=k=>range[k]||((poseKeys.includes(k)&&k!=='jawSide')?[0,1,.01]:shapeKeys.includes(k)?[-amplitude(k),amplitude(k),.005]:[-1,1,.01])
export function val(k,v){
 let suffix=spec(k)[3]||''
 const n=shapeKeys.includes(k)?+(v*100).toFixed(1):suffix==='×'?Number(v.toFixed(2)):Math.round(v*(suffix==='°'||suffix===' mm'?1:100))
 return (n>0&&spec(k)[0]<0?'+':'')+n+suffix
}
export function action(act,ic='',text='',cls='square',title='',n=18,more=''){
 return '<button type="button" data-act="'+act+'" class="'+cls+'" title="'+esc(title||text)+'" aria-label="'+esc(title||text)+'" '+more+'>'+(ic?icon(ic,n):'')+(text?'<span>'+esc(text)+'</span>':'')+'</button>'
}
export const choice=(act,txt,on,ic='')=>action(act,ic,txt,on?'active':'',txt,17,'aria-pressed="'+on+'"')
export function field(k,state,tuning=0) {
 const v=sideValue(state.values,k,state.side)
 const [lo,hi,interval]=shapeKeys.includes(k)?windowFor(k,v,tuning):spec(k)
 // A value saved in fine mode (or averaged between sides) must not be rounded
 // by the range element when the user moves back to a wider editing window.
 const tick=(v-lo)/interval
 const step=Math.abs(tick-Math.round(tick))>1e-6?Math.min(interval,.0005):interval,a=clamp(100*(-lo)/(hi-lo),0,100),p=100*(v-lo)/(hi-lo)
 const lab=(isPaired(k)&&state.side?(state.side===1?'左 · ':'右 · '):'')+labels[k],text=val(k,v)
 return `<div class="field" data-key="`+k+`"><div class="label"><label for="param-`+k+`">`+lab+`</label><button data-act="zero:`+k+`" class="val" aria-label="重置`+lab+`" title="点击恢复初始值" data-set="`+Number(v!==defaultControls[k])+`">`+text+`</button></div><div class="range `+(lo<0&&hi>0?'center':'')+`" style="--pct:`+p+`%;--start:`+a+`%"><input type="range" data-param="`+k+`" aria-valuetext="`+text+`" id="param-`+k+`" min="`+lo+`" max="`+hi+`" step="`+step+`" value="`+v+`"></div></div>`
}
export const toggle=(k,label,state)=>'<label class="toggle">'+label+'<input type="checkbox" role="switch" data-flag="'+k+'" '+(state.flags[k]?'checked':'')+'></label>'
const common=[['眼鼻','nose','eyeSize','nasal','bridge','tip','alar'],['口唇','lips','mouthWidth','upperLip','lowerLip','cornerLevel','lipSupport'],['面颊与下颌','jaw','cheekFill','malar','jawEdge','chinWidth','chin']]
const groups=[
 common,
 [['内外眼角','scan-eye','innerEyeX','innerEyeY','outerEyeX','slant','innerFold'],['上下眼睑','eye','eyeSize','upperLid','lowerLid','upperArc','lowerArc'],['眼眶与瞳孔','circle-dot','orbit','spacing','eyeLevel','eyeDepth','irisSize','pupil','underEye'],['眉形','spline','browHeight','browSpan','browBody','browBone','browInner','browArch','browTail','browLength']],
 [['鼻骨与鼻背','nose','nasal','bridge','rootWidth','noseLength','noseRootX','noseRootY'],['鼻尖和鼻小柱','layers','tip','tipWidth','rotation','columella','noseOffset'],['鼻翼软骨','spline','alar','wingY','wingZ','nostril'],['鼻基底','jaw','maxilla','lipSupport']],
 [['正面到侧面的转折','spline','browTurn','orbitTurn','malarTurn','malarSweep','cheekTurn','jawTurn'],['耳前与下颌角','jaw','templeSpan','earHollow','ramusWidth','ramusDepth','jawTaper','jawSlope'],['颧骨与颞部','scan-face','malar','malarX','zygoma','temple','templeY','cheekFill','cheekLower','cheekX','cheekY'],['下颌轮廓','jaw','mandible','jawArc','jawDrop','gonialShape','ramus','jawEdge','jawRound','masseter'],['下巴与颏下','jaw','chinWidth','chin','chinRound','chinOut','chinOffset','jowl','submental','neckTension'],['表浅软组织','layers','malarPad','buccalPad','mentalPad','browPad','underEye'],['整体比例','head','width','midHeight','lowerHeight','lowerFace','ears']],
 [['宽度与厚度','lips','mouthWidth','mouthLevel','upperLip','lowerLip','lips'],['唇线和唇峰','spline','cornerLevel','lipCurve','lipSide','lipPeak','lipOffset'],['侧面与外翻','lips','upperDepth','lowerDepth','lipDepth','cornerDepth','eversion','lowerEversion'],['口周组织','layers','philtrum','lipSupport','oralSupport'],['颌面支撑与牙列','bone','maxilla','chinOut','incisors','toothDepth','biteDepth']],[],
 [['颅顶与后脑','head','crown','skullWidth','templeSpan','occiput','occiputHigh','occiputLow'],['额头','scan-face','foreheadHeight','foreheadDepth','browBone','browPad'],['颈部轮廓','user-round','neckLength','neckWidth','neckDepth','nape','neckFront','neckLean'],['喉结与颈前','user-round','throat','throatHeight','throatWidth','throatSoft'],['颏颈交界','jaw','jawEdge','submental','jowl','neckTension']],
 [['耳廓位置','head','earUp','earForward','ears','earTilt'],['耳根与连接','spline','earRoot','helixTurn','earJoin','earCrease','earFold','earTragus'],['耳部形态','spline','earScale','earWidth','earTop','earRim','earBowl','earLobe','lobeX','earTopX','earRimY']],
 [['眉毛与眉形','spline','browThick','browBend','browLength','browReach','browDensity','browLight','browTailFine'],['眉头、眉峰与眉尾','scan-eye','browSpan','browHeight','browInner','browArch','browTail'],['上下睫毛','eye','lashLength','lashDensity','lashWidth','lashCurl','lashLower']]
]
export const colors={hairColor:['#201916','#4d2d21','#171f2d','#887057','#969393'],shirtColor:['#f2f3f6','#273747','#808e9f','#171a21'],bg:['#d7dfe8','#f4f4f4','#3c4555','#ddd4c9']}
export function panelHTML(ui,state,speech){
 let tab=ui.tab,i=ui.pages[tab]||0, V=state.values
 const fields=(...a)=>a.map(k=>field(k,state,ui.tuning)).join('')
 const group=(name,ic,content,extra='')=>'<section><div class="groupHead"><h3>'+icon(ic,18)+name+'</h3>'+extra+'</div>'+content+'</section>'
 const pair=(...b)=>'<div class="btnpair">'+b.join('')+'</div>'
 const sec=(a,b,c)=>action(a,b,c,'secondary')
 const detail=t=>'<p class="detail">'+t+'</p>'
 const grid=(kind,P,picked)=>'<div class="preset-grid">'+P.map((v,j)=>choice(kind+':'+j,v[0],j===picked)).join('')+'</div>'
 let out=''
 if(tab==='shape'){
   if(i===0||i===5)out+=action('fitPhoto','scan-face','照片捏脸','ph-open full','导入照片或 3~5 秒转头视频，拟合五官、轮廓与光影')+toggle('lockFront','侧视锁正面调深度',state)
   if(i===5){
    const target=ratios[ui.metric]
    out+=group('正面比例','scan-face',toggle('trace','叠加轮廓',state)+'<div class="compKey"><span>中性底模</span><span>当前模型</span></div>'+fields(target.key)+ratioTable(ui),action('front','focus','正面','plain','回到正面',15))
    out+=detail('点选一行即可切换测量线。用同一组网格锚点比较中性底模和当前模型的正面投影。表格固定为正面静息比例，叠线跟随表情。')
    out+=detail('中性底模的轮廓只在接近正面时显示。下颌区和颏部的初始标线分别取眼睛至下巴距离的 72% 和 88%。数值用于比较面部形态，不是美观评分。')
    return out
   }
   if(ui.tool==='brush')out+=group('自由推拉','brush',fields('radius','strength')+toggle('symmetry','左右对称',state)+toggle('normal','沿表面法线推拉',state)+detail('在脸上拖动，或按住 Shift 垂直于表面推拉。')+pair(sec('clearBrush','trash-2','清除推拉'),sec('tool:orbit','check','完成')))
   else if(ui.tool==='pinch')out+=detail(([
    '切换到眼眉、口唇等分类，显示该区域的控制点。侧视时横拖鼻尖和下巴可改变前突。',
    '内外眼角可同时横移和升降。上下眼睑可分别拖动，放大后更易选中。',
    '横拖鼻翼调宽度，竖拖调高低。转到侧面，可以调鼻翼和鼻尖的前后位置。',
    '上下拖动蓝点调整下颌缘。侧视时横拖下颌角，可改变它的前后位置。',
    '上下拖动嘴角改变高度，横拖改变宽度。分别拖上、下唇改变厚度。转到侧面横拖可调前突。','',
    '切到侧面横向拖动后脑、后颈的蓝点。关闭头发可观察颅顶曲线。',
    '建议切到侧面并放大。拖动耳廓中心调位置，耳轮和耳垂可以分别调节。','沿眉弓自由拖动六个点。点选后，橙色控制点调整上下两缘。'
   ])[i])
   if(i===0&&state.look)out+=fields('photoColor')+detail(state.look.id?'已带入照片色彩，导出菜单可保存含肤纹的完整参数。':'已载入照片的整体肤色。')
   if(i===0)out+='<div class="segments portraits">'+choice('avatar:0','男性底模',!(V.feminine>=.5||V.photoFeminine>=.5))+choice('avatar:1','女性底模',V.feminine>=.5||V.photoFeminine>=.5)+'</div>'
   if(i===0&&!(V.feminine>=.5||V.photoFeminine>=.5))out+=group('造型底稿','columns-2','<div class="segments bases">'+['中性','短发','柔和','精修'].map((k,j)=>choice('basis:'+j,k,ui.basis===j)).join('')+'</div>')
   if(i===3||i===6||i===7||ui.tool==='pinch')out+='<div class="segments views">'+[0,1,3,5].map((j,k)=>choice('pose:'+j,['正面','斜侧','侧面','背面'][k],false)).join('')+'</div>'
   out+='<div class="segments halves">'+[['两侧联动',0],['人物左侧',1],['人物右侧',-1]].map(([n,k])=>choice('side:'+k,n,state.side===k)).join('')+'</div>'
   out+='<div class="segments tuning">'+['常用范围','局部微调','扩展范围'].map((n,k)=>choice('tune:'+k,n,(ui.tuning||0)===k)).join('')+'</div>'
   if(ui.tuning===1)out+=detail('以当前值为中心缩小滑杆范围。再次点「局部微调」可重新居中。')
   if(ui.tuning===2)out+=detail('保留完整造型范围。多个参数同时推至极值，可能出现褶皱或穿插。')
   if(i===1)out+=detail('横移为正时远离鼻梁，高度为正时向上。调内外眼角，眼睑、泪阜和睫毛会跟随。')
   if(i===6)out+=pair(sec('throatZoom','focus','近看喉结'),sec('swallow','move-vertical','吞咽演示'))+toggle('hair','显示头发',state)
   if(i===8)out+=browPanel(ui,state,fields,action,choice)
   if(i===8)out+=pair(sec('browZoom','focus','近看眉睫'),sec('blink','eye','眨眼'))+toggle('specs','显示眼镜',state)
   if(i===1)out+=pair(sec('page:8','eye','调整眉睫'),sec('browZoom','focus','眼部特写'))
   if(i===6)out+=pair(sec('part:'+parts.findIndex(p=>p[2][0]===231),'bone','甲状软骨'),sec('swallow','move-vertical','吞咽演示'))
   if(i===7)out+=toggle('specs','显示眼镜',state)
   if((i===7||i===8)&&state.flags.specs)out+=group('镜架贴合','glasses',fields('frameRise','frameSize','frameDepth','noRim'))
   if(i===4)out+=detail('调宽时嘴角沿横向移动。上、下唇厚度分别改变唇红高度，前突和外翻在下方独立调整。')
   const lineStyle=()=>group('唇线预设','lips','<div class="segments">'+choice('lipStyle:0','平直',false)+choice('lipStyle:1','轻弧',false)+choice('lipStyle:2','稍向下',false)+'</div>'+detail('向左调低嘴角，向右抬高。唇线和表情分别保存，微笑时沿当前唇线运动。'))
   out+=groups[i].map(([t,ic,...ks],j)=>(i===4&&j===1?lineStyle():'')+group(t,ic,fields(...ks))).join('')
   if(i===0)out+=group('底模过渡','layers',fields('feminine')+detail('在两种几何底模和肤质之间连续过渡，保持当前发型和五官设置。'))
   if(i===3)out+=group('检查下颌与软组织','scan-search',pair(sec('inspect:jawBorder','jaw','看下颌缘'),sec('inspect:belowChin','scan-search','看颏下'))+pair(sec('inspect:cheekPad','layers','测下颊软垫'),sec('inspect:lowerPad','layers','测颌旁软垫'))+detail('面颊饱满度改变较大范围的软组织体积。下颌缘清晰度改变骨缘两边的过渡。'))
   if(i===4)out+=pair(sec('inspect:upper','scan-search','人中切面'),sec('inspect:incisor','layers','唇齿间距'))
   if(i===2)out+=detail('鼻背、鼻中隔和鼻翼软骨承担不同的支撑作用。改变鼻部整体时，上唇和鼻旁也会随之移动。')
   if(i===1)out+=detail('眼睛大小主要改变眼睑开合与眼角间距。眼眶扩展会调整周围骨性支撑。')
   out+=group('形态预设','grid-2x2',grid('preset',presets,ui.preset))
 }
 if(tab==='act'){
   if(i===0){
    out+=group('表情预设','face-slightly-smiling','<div class="preset-grid tall">'+facialPresets.map(([name,ic],j)=>choice('expression:'+j,name,j===ui.emotion,ic)).join('')+'</div>'+pair(sec('blink','eye-closed','眨眼'),sec('turn','rotate-3d','左右转头')))
    out+=group('眉眼','eye',fields('raise','innerRaise','knit','eyeOpen','squint','close'))
    out+=group('口鼻与下颌','lips',fields('smile','cheekRaise','lipRaise','jaw','round','wide','part','bite','press','sneer','flare','tongue','jawSide'))
   }
   if(i===1){
    out+=group('头颈姿态','head',fields('yaw','nod','roll')+pair(sec('turn','rotate-3d','转头演示'),sec('straight','focus','头部回正')))
    out+=group('视线','eye',toggle('follow','目光跟随指针',state)+fields('gazeX','gazeY'))
    out+=group('头发惯性','hair',toggle('hair','显示头发',state)+fields('spring'))
   }
   if(i===2){
    out+=group('静息和说话','wind',toggle('live','自然动态',state)+fields('vitality','blinkRate')+pair(sec('blink','eye-closed','眨眼'),sec('turn','rotate-3d','转头演示'))+detail('采用不等间隔眨眼。默认静息约 17 次/分钟，说话约 26 次/分钟。关闭自然动态后仍可手动控制和播放语音。'))
    out+=group('说话时的动作','audio-lines',fields('articulation','acting','spring')+detail('口型由声母、韵母和音节时长共同控制。音高和重音影响颈部、眉毛、面颊与喉部的运动。'))
   }
 }
 if(tab==='voice'){
   out+=group('千问男声 · Andre','volume-2',demos.map((d,j)=>'<button class="track '+(d.id===speech.track.id?'active':'')+'" data-act="sample:'+j+'"><span>'+icon(d.id===speech.track.id&&speech.playing?'pause':'play',16)+esc(d.title)+'</span><small>'+d.duration.toFixed(1)+' 秒</small></button>').join('')+'<div class="transcript" id="transcript"></div>')
   const v=localVoices(),vs=[...(window.formaLocalVoice?[['online','千问 · Andre  /  LibInfer 整句合成']]:[]),['auto','千问 · Andre  /  离线'],...v.map(k=>[k.voiceURI,'设备 · '+k.name])]
   let options=vs.map(([id,name])=>'<option value="'+esc(id)+'" '+(ui.voice===id?'selected':'')+'>'+esc(name)+'</option>').join('')
   out+=group('自定义台词','mic','<select id="voiceChoice" aria-label="合成音色">'+options+'</select><textarea id="customText" maxlength="220" rows="3" class="voiceInput" aria-label="要说的话" placeholder="输入中文，让头像开口说话">'+esc(ui.text)+'</textarea>'+pair(action('speak','volume-2','合成并播放','primary'),sec('trackImport','file-up','导入音轨'))+detail(window.formaLocalVoice?'示范为千问原声。选择整句合成会将台词发往 LibInfer，离线模式在本机拼接音节。':'示范由 LibInfer 千问整句合成。离线输入中文时，用同一男声的音节拼接，连读和韵律会有差别。也可导入带口型标记的整句音轨。'))
   out+=group('语速和动作','settings-2',fields('rate','articulation','jawSpeech','dentalCover','acting'))
 }
 if(tab==='anatomy'){
   if(i===0){
    out+=group('结构定位','scan-search',toggle('pads','显示推定的表浅软组织',state)+detail('点击结构高亮并调节参数，或直接点选模型。浅黄色区域是推定的软垫。')+'<div id="partList">'+parts.map(([name,kind,ids,tip,k],j)=>'<button data-act="part:'+j+'" class="part '+(ui.part===j?'on':'')+'"><span>'+icon(j<8||['骨骼','软骨'].includes(kind)?'bone':'muscle',17)+name+'</span>'+(j===ui.part?'<small>'+tip+'</small>':'')+'</button>'+(j===ui.part?'<div style="padding:12px 4px 2px">'+field(k,state)+'</div>':'')).join('')+'</div>',ui.part>=0?action('deselect','','取消高亮','plain'):'')
   }else if(i===2)out+=sectionPanel(ui,state)
   else{
    out+=group('分层对照','layers','<div class="preset-grid">'+[['一半肌肉'],['三层对比'],['一半骨骼']].map(([name],j)=>choice('split:'+j,name,false)).join('')+'</div>'+fields('cut','span','opacity')+detail('拖动白线改变分区。正面观察时，白线左侧保留皮肤，右侧按宽度显示肌肉与骨骼。'))
    out+=group('形变分布','scan-face',action('heat','contrast',ui.mode===5?'返回皮肤':'查看位移热图','secondary full')+detail('颜色表示相对初始脸型的表面位移，单位为模型毫米。表情、转头和呼吸不计入。'))
    out+=group('附属物','glasses',toggle('hair','头发',state)+toggle('specs','眼镜',state)+toggle('pads','显示推定软垫',state))
   }
 }
   const swatch=(name,id)=>'<div class="row" style="margin:14px 0;font-size:.9rem">'+name+'<div class="line">'+colors[id].map((c,k)=>'<button data-act="color:'+id+':'+k+'" title="'+name+(k+1)+'" style="border-radius:50%;border:2px solid white;background:'+c+';width:27px;height:27px;box-shadow:0 0 0 '+(k===state[id]?'2px #354ee9':'1px #dce1e7')+'"></button>').join('')+'</div></div>'
 if(tab==='hair'){
   const active=state.combs?.length?-1:hairStyles.findIndex(([,item])=>hairKeys.every(k=>(V.cutStyle>=2&&k==='bulk')||V[k]===(item[k]??defaultControls[k])))
   const filter=ui.cutGroup??0
   const pick=j=>{
     const k=hairStyles[j][1].cutStyle||0
     return filter===0||(filter===4&&k>=2)||filter===(k<2?1:k<4?2:3)
   }
   const cards=salonOrder.filter(pick).map(j=>{
     const title=esc(hairStyles[j][0]),selected=j===active
     const img=previews[j]?'<img alt="" draggable="false" width="172" height="184" src="data:image/webp;base64,'+previews[j]+'">':''
     return '<button type="button" class="'+(selected?'active':'')+'" aria-label="'+title+'" title="'+title+'" aria-pressed="'+selected+'" data-act="groom:'+j+'">'+img+'<span>'+title+'</span></button>'
   }).join('')
   const filterBar='<div class="segments salon-tabs">'+[[0,'全部'],[4,'女士'],[1,'短发'],[2,'披发'],[3,'马尾']].map(([i,name])=>choice('cutGroup:'+i,name,i===filter)).join('')+'</div>'
   out+=group('发型库 <small class="cut-note">'+salonOrder.filter(pick).length+' 款<span> · 左右滑动</span></small>','hair',filterBar+'<div class="preset-grid cuts">'+cards+'</div>'+
     (state.flags.hair?action('checkTurns','columns-2','三视图校对','secondary open-turns','用当前造型校对正面、侧面和背面',16,'aria-haspopup="dialog"'):''),toggle('hair','显示头发',state))
   if(state.flags.hair){
    if(V.cutStyle>=2)out+=group('发型轮廓','wind',
       '<div class="segments lift-presets" role="group" aria-label="快速调整蓬松度">'+liftLevels.map(o=>choice('lift:'+o.key,o.name,V.bulk===o.bulk)).join('')+'</div>'+
       fields('bulk','crownVolume','sideVolume','backVolume')+
       detail('蓬松度会托起各层发束，保留发根和发圈位置。其余三项可分别微调。')+
       '<div class="flow-directions">'+['正面','侧面','后脑','俯视'].map((t,j)=>sec('checkHair:'+j,'',t)).join('')+'</div>',
       action('liftCompare','columns-2','三档同看','plain lift-open','用当前头型并排比较三档蓬松度',15,'aria-haspopup="dialog"'))
    const grooming=ui.tool==='comb'
    const brushes=state.combs?.length||0
    const brushTools='<div class="segments">'+['顺梳','挑松','压低'].map((name,j)=>choice('combMode:'+j,name,grooming&&ui.combMode===j)).join('')+'</div>'
    out+=group('局部梳发','brush',brushTools+
      (grooming?fields('combRadius','combStrength')+toggle('combMirror','两侧对称',state)+
        detail((ui.combMode===0?'按住头发，沿想要的方向拖动。':'按住发束并拖动，拖得越远，'+(ui.combMode===1?'发束越蓬松。':'越贴近头皮。'))+'拖动空白处旋转。换预设会重新梳理，可撤销。'):'')+
      (brushes?'<div class="comb-history"><span>'+brushes+' 笔</span>'+action('combBack','undo-2','退一笔','plain')+action('combClear','trash-2','清除','plain')+'</div>':''),
       grooming?action('combExit','','完成','plain'):'')
    const family=['全部','前额与顶','两鬓','后脑',...(V.cutStyle>=4?['发圈以下']:[])]
    out+=group('毛流检查','spline','<div class="segments">'+['发丝','引导线','分屏对照'].map((t,j)=>choice('hairView:'+j,t,(ui.guides?(ui.guideSplit?2:1):0)===j)).join('')+'</div>'+
      (ui.guides&&ui.guideSplit?detail('左边显示发丝，右边显示引导线。拖动白线查看同一束头发，也可以边转头边对照。'):'')+(ui.guides?
      '<div class="flow-key"><i></i>发根<s></s>发梢<i></i></div><div class="preset-grid flow-zones">'+family.map((t,j)=>choice('guides:'+(j+1),t,ui.guides===j+1)).join('')+'</div>':'')+
      action('strandMeasure','ruler',ui.measure?'关闭发束测量':'点选测量发束','secondary full strand-switch'+(ui.measure?' on':''))+
      (V.cutStyle<2?'<div class="flow-directions">'+['正面','侧面','后脑','俯视'].map((t,j)=>sec('checkHair:'+j,'',t)).join('')+'</div>':'')+
      (ui.guides?'<div class="flow-sample"><span>显示 / 区域总数</span><strong id="guideCount">…</strong></div><div class="segments">'+['稀疏','标准','密集'].map((label,i)=>choice('guideDensity:'+i,label,ui.guideDensity===i)).join('')+'</div>'+detail('抽样显示当前发束中心线。开启自然动态时，亮点沿生长方向移动。导出 GLB 仍保留头发。'):''),
      action('guides:'+(ui.guides?0:1),'',ui.guides?'恢复发丝':'查看引导线','plain','切换引导线显示'))
    if(V.cutStyle===1)out+=group('短发与发旋','wind',fields('recession','topCrop','taperHeight','whorlX','whorlZ','whorlTwist')+
      detail('正值向画面右侧或前额移动。把方向拖到两端，比较相反的旋向。')+sec('checkWhorl','scan-search','俯视发旋'))
    if(V.cutStyle===0)out+=group('头顶与前发','wind',fields('combAcross','combBack','combRise','pomade','grooves')+detail('横向侧梳控制左右走向。前落与后梳取负值时发梢朝向额头，取正值时梳向后脑。'))
    if(V.cutStyle>=2)out+=group('吹整与层次','wind',fields('blowout','barrel','waveShift','graduation','faceVeil','curtain',...(V.cutStyle===3?['hemTurn']:[]),...(V.cutStyle>=4?['tailBloom','tailArc','tailSwing']:[]))+detail('沿头顶、耳侧和枕部弧线托起外层发束。拖到负值会逐渐贴近内层。'))
    if(V.cutStyle>=2)out+=group('额角与脸侧','wind',fields('earReveal','sideTuck','templeLift',...(V.cutStyle<=3?['partCurve']:[]),'templeArc','frameLength','frameAngle',...(V.cutStyle===3?['partLow']:[]))+
      detail(V.cutStyle===3?'向右调高颈侧垂落，发束沿颈侧下落得更久，靠近肩膀才分开。转到侧面观察。':'调整额前弧度、碎发长度与朝向，前额发根保持贴合。'))
    out+=group('发际线与鬓角','spline',fields('frontEdge','cornerEdge','centerPeak','sideburns','napeEdge')+detail('移动发根在头皮上的位置。选寸头或马尾最容易观察，长刘海可能遮住发际线。'))
    out+=group('头皮与外形','head',fields(...(V.cutStyle>=4?['ponyHeight','hairLength','wave']:V.cutStyle?['hairLength',...(V.cutStyle>1?['wave']:[])]:[]),'hairFit',...(V.cutStyle<2?['sideVolume','crownVolume','backVolume']:[])))
    out+=group('分束与生长方向','wind',fields('rootAir','lockSpread','topFlow','templeFlow','napeFlow',...(V.cutStyle<=1?['taper']:[]),...(V.cutStyle!==1?['fringeDrop']:[]),'tipTurn',...(V.cutStyle>1?['waveSpace','separation','layers']:[]))+
      (V.cutStyle>=2?detail(V.cutStyle>=4?'马尾需先在「吹整与层次」增加薄刘海覆盖，再调前额垂落。':'前额垂落调整前发弧度。要移动发根，请在「发际线与鬓角」调整前额高度和额角后移。'):''))
    out+=group('分缝和长度','sliders-horizontal',fields(...(V.cutStyle>=4?['disorder']:V.cutStyle===1?['sweep','bulk','disorder']:['parting','fringeLen','sweep',...(V.cutStyle<2?['bulk']:[]),'disorder'])))
    out+=group('发色和质感','sun',swatch('发色','hairColor')+fields('fiberDensity','hairShine'))
    out+=group('随头部摆动','wind','<div class="segments">'+['完整发丝','轻量预览'].map((t,j)=>choice('hairDetail:'+j,t,!!j===!!ui.quickHair)).join('')+'</div>'+
      (ui.quickHair?detail('只简化屏幕上的发束和细丝。发根、局部梳发、动作计算、引导线和导出网格都保留完整数据。'):'')+fields('spring')+pair(sec('turn','rotate-3d','左右转头'),sec('straight','focus','头部回正'))+detail('发根贴合头皮，前额、两鬓和后脑分别响应转头惯性。长发和马尾会延迟回弹。将细发密度调到零，可以关掉独立发丝层。'))
   }else out+=detail('已暂时隐藏头发。点击上面的开关或选择预设即可恢复。')
 }
 if(tab==='light'){
   if(i===0){
    out+=group('摄影棚','sun',grid('lighting',lights,ui.light)+fields('lightAngle','lightHeight','gain','warmth','exposure'))
    out+=group('背景','image',swatch('背景色','bg'))
   }else{
    out+=group('皮肤','droplet',toggle('clay','白模观察',state)+fields('gloss','detail','flush','monochrome',...(state.look?['photoColor']:[])))
    out+=group('服饰与眼镜','shirt',toggle('specs','眼镜',state)+(state.flags.specs?fields('frameRise','frameSize','frameDepth','noRim'):'')+swatch('上衣颜色','shirtColor')+action('tab:hair','hair','调整发型和发色','secondary full'))
   }
 }
 return out
}
