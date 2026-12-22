import {refineHairWithSideViews} from './photo/match-hair.js'
import {suggestProfile} from './photo/profile.js'
import {footprint}from './photo/silhouette.js'
import {orientation}from './photo/hair-direction.js'
import {imagePlane,readBrow,readAppearance}from './photo/read.js'
import {readGLR} from './photo/glr.js'
import {detect as readImage,segment} from './photo/detect.js'
import {measurements as measure} from './photo/estimate.js'
import {mount as mountProbe}from './probe/probe.js'
import {safeShape} from './limits.js'
import {pairs,sideValue,isPaired,bilateral} from './cranial.js'
import {artist,second,revision,alt} from './lib/artist.js'
import * as T from 'three'
import {makeTraces} from './ratios.js'
import {measures} from './lib/section-data.js'
import {makeStudy} from './section-ui.js'
import {Stage} from './stage.js'
import {ManualActions} from './lib/manual-actions.js'
import {Motion} from './motion.js'
import {asset,clamp,mix,smooth,rad,shapeKeys} from './rig.js'
import {Speech,demos,localVoices,validateTrack} from './speech.js'
import {icon} from './icons.js'
import {$,all,esc,labels,parts,nav,layerList,tools,tips,tabs,titles,facialPresets,presets,lights,lightKeys,hairKeys,hairStyles,poseKeys,defaultControls,defaults,spec,val,action,choice,field,panelHTML,colors} from './control.js'
import {interactions} from './interaction.js'
import {snapshot,outputModel,download} from './export.js'
import {helpBody} from './guide.js'
import {validComb}from './lib/comb.js'
import {chooseLift}from './lib/lift-sheet.js'
import {hairTurns,samplePortrait}from './lib/hair-turns.js'
import {liftFor,salonLink}from './lib/groom-levels.js'
import {lockKeys}from './lib/locks.js'
import {flowKeys}from './lib/hair-flow.js'
import {browPreset,browKeys}from './lib/brow-curve.js'
import {openAtlas,packAtlas}from './photo/atlas.js'
import {registration,validateWarp}from './lib/registration.js'
import {mountLook,stripPrivate,loadLook,packLook,retainLooks}from './photo/color.js'
import {photoWorkbench} from './photo/workbench.js'
const ui={quickHair:false,guides:0,guideSplit:false,guideCut:.5,guideDensity:1,combMode:0,browPoint:5,tuning:0,basis:0,metric:0,section:0,stZoom:1.08,stPan:[0,0],sliceAngle:0,detailOpen:true,tab:'shape',pages:{shape:0,act:0,anatomy:0,light:0},mode:0,tool:'orbit',part:-1,text:'你好，很高兴认识你。今天过得怎么样？',voice:window.formaLocalVoice?'online':'auto',preset:0,emotion:0,light:0,compare:false}
function basis(i){
 const s=defaults()
 if(!i)return s
 const a=i===4?alt:i===1?artist:second
 Object.assign(s.values,a.values,{oralSupport:a.values.oralSupport??a.values.lips??0},i===3?revision:{})
 Object.assign(s.flags,a.flags,{live:s.flags.live&&a.flags.live})
 s.brushes=structuredClone(a.brushes)
 for(let k of ['bg','hairColor','shirtColor'])s[k]=a[k]
 return s
}
const versions=[null,null]
const {index:styleId,lift:initialLift}=salonLink(location.hash)
const presetLink=Number.isInteger(styleId)&&!!hairStyles[styleId]
const salonStart=presetLink||['#female','#salon'].includes(location.hash)||(!location.hash&&globalThis.FORMA_SALON)
const feminineStart=presetLink?(hairStyles[styleId][1].cutStyle||0)>=2:salonStart
const startBasis=feminineStart?4:presetLink?3:location.hash==='#base'?0:location.hash==='#one'?1:location.hash==='#two'?2:__FORMA_TEST__&&!__FORMA_ARTIST__?0:3
ui.basis=startBasis
if(salonStart){ui.tab='hair';ui.cutGroup=feminineStart?4:1}
if(startBasis){ui.preset=ui.light=ui.emotion=-1;ui.pages.shape=0}
let state=basis(startBasis),history=[],future=[],ready=false,dirty=true,last=0,lastDraw=0,selectFile='settings'
let toastId,pinId,updateMarkers,pending={},manualUntil=-5,audioDragging=false,resumeSeek=false
const clone=x=>structuredClone(x)
const panel=$('#panel'),hud=$('#hud'),popup=$('#popup'),dialog=$('#dialog'),canvas=$('#model'),dock=$('#audioDock')
let stage,study,traces,motion=new Motion(),timeZero=performance.now()/1e3,frameLock=false,testing=null
const speech=new Speech(audioEvent,m=>toast(m,3700))
function now(){return performance.now()/1e3-timeZero}
const gestures=new ManualActions()
function trigger(key){gestures.play(key,now());stage.changed=true}
function toast(s,t=2250){
 clearTimeout(toastId);$('#toast').textContent=s
 if(t)toastId=setTimeout(()=>$('#toast').textContent='',t)
}
function pin(s,t=0){clearTimeout(pinId);$('#pinLabel').textContent=s;if(t)pinId=setTimeout(()=>pin(''),t)}
function close(){popup.hidden=true;popup.replaceChildren()}
function markDirty(){dirty=true;if(stage)stage.changed=true}
async function chooseHair(kind){
 try{
  if((kind||0)!==stage.hair.kind)pin('正在梳理发束…')
  await stage.useHair(kind)
  if(!stage.waitHair&&$('#pinLabel').textContent==='正在梳理发束…')pin('')
  stage.changed=true
 }catch(err){console.error(err);toast('发型加载失败，可重试',3400)}
}
function setLayer(){
 mountLook(stage,ui.compare?null:state.look,state.values.photoColor)
 let o=stage.options,v=ui.compare?{...defaultControls,cut:state.values.cut,span:state.values.span,opacity:state.values.opacity}:state.values
 Object.assign(o,state.flags,{spring:v.spring,pupil:v.pupil,bulk:v.bulk,cut:v.cut,opacity:v.opacity,span:v.span})
 for(let k of hairKeys)o[k]=v[k]
 if(__FORMA_CASES__&&o.clay&&document.body.classList.contains('cb-lab'))o.hair=o.specs=false
 o.flowDensity=ui.guideDensity
 o.flowView=ui.tab==='hair'&&ui.mode===0&&state.flags.hair?ui.guides:0
 o.flowCut=o.flowView&&ui.guideSplit?ui.guideCut:0
 let c=colors.shirtColor[state.shirtColor],h=colors.hairColor[ui.compare?0:state.hairColor]
 function rgb(color){return color.slice(1).match(/../g).map(a=>parseInt(a,16)/255)}
 stage.shirt.material.uniforms.shirtColor.value.set(...rgb(c))
 stage.hair.mat.uniforms.hairTint.value.set(...(!ui.compare&&Array.isArray(state.hairTint)&&state.hairTint.length===3?state.hairTint:rgb(h)))
 const bg=[['#f3f6fa','#dbe1e9','#bdc7d7'],['#ffffff','#f7f7f7','#e1e4e8'],['#616c7d','#353e51','#161b26'],['#fff8ef','#e5dbce','#bcb1a4']][state.bg]
 bg.forEach((q,j)=>$('#view').style.setProperty('--c'+(j+1),q))
 const U=stage.u
 for(let k of ['monochrome','gain','warmth','exposure','detail','gloss','flush'])U[k].value=v[k]
 U.clay.value=state.flags.clay?1:0
 let a=v.lightAngle*rad,b=v.lightHeight*rad
 U.lightDir.value.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
 const boundary=o.flowCut||v.cut,line=$('#slice'),bt=$('#slice button')
 line.hidden=ui.mode!==3&&!o.flowCut
 line.style.left=boundary*100+'%'
 bt.setAttribute('aria-valuenow',String(Math.round(boundary*100)))
 bt.setAttribute('aria-label',o.flowCut?'调整发丝与引导线分界':'调整剖面分界')
 bt.title=o.flowCut?'拖动查看发丝与引导线':'拖动改变剖切位置'
 stage.changed=true
}
function currentSettings(){return ui.compare?defaultControls:safeShape(state.character?{...state.values,character:state.character}:state.values)}
// A slow GPU can fall behind a speech track when an animation queues
// more frames than the device displays. Keep only one spontaneous frame
// in flight. User edits, captures and tests remain synchronous.
function canQueue(){
 const gl=stage.renderer.getContext(),sync=stage.lastFence
 if(!sync)return true
 if(gl.isContextLost()){stage.lastFence=null;return false}
 if(gl.clientWaitSync(sync,0,0)===gl.TIMEOUT_EXPIRED)return false
 gl.deleteSync(sync);stage.lastFence=null;return true
}
function render(ts,force=false){
 if(!ready||frameLock)return
 let start=performance.now(),dt=(ts-lastDraw)/1000
 let animated=(state.flags.live&&state.values.vitality>0)||speech.playing||stage.settling||gestures.active||now()<manualUntil
 if(!force&&!stage.changed&&!dirty&&(!animated||dt<(speech.playing?.015:.026)))return
 if(document.hidden&&!force&&!speech.playing)return
 if(!force&&!dirty&&!stage.changed&&!canQueue()){
   if(speech.current||audioDragging)updateAudio(motion.lastA?.cue??-1)
   return
 }
 let c=state.values,v=currentSettings()
 if(dirty){
  if(!ui.compare&&(stage.hair.kind!==(v.cutStyle||0)||stage.waitHair))chooseHair(v.cutStyle)
  stage.bind(v,ui.compare?[]:state.brushes,ui.compare?[]:state.combs);dirty=false;setLayer()
 }
 const frameTime=now()
 gestures.sync(frameTime,motion)
 let A=motion.evaluate(frameTime,c,speech.current,speech.position,state.flags.live)
 if(ui.compare)A=motion.evaluate(now(),defaultControls,null,0,false)
 stage.draw(A,dt,ui.quickHair&&!force);traces?.();updateMarkers?.()
 if(stage.options.flowView&&stage.hair.overlay){
  const info=$('#guideCount'),g=stage.hair.overlay,b=g.part[ui.guides-2]
  if(info){
    const count=(b?.sampled??g.shown).toLocaleString('zh-CN')+' / '+(b?.total??g.total).toLocaleString('zh-CN')
    if(count!==info.textContent)info.textContent=count
  }
 }
 stage.probe?.draw()
 if(animated&&!__FORMA_TEST__){
   const gl=stage.renderer.getContext()
   if(stage.lastFence)gl.deleteSync(stage.lastFence)
   stage.lastFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
   gl.flush()
 }
 if(speech.current||audioDragging)updateAudio(A.cue)
 lastDraw=ts;last=performance.now()-start
}
function loop(t){
 try{render(t)}catch(e){console.error(e);toast('绘制失败，请刷新页面后重试',0);return}
 requestAnimationFrame(loop)
}
const undoButtons=()=>{let a=$('[data-act=undo]'),b=$('[data-act=redo]');if(a)a.disabled=!history.length;if(b)b.disabled=!future.length}
function identify(){
 if(state.brushes.length||state.combs.length){ui.basis=-1;return}
 // Labels describe a full saved starting state. Undo restores its active chip too.
 ui.basis=[4,3,2,1,0].find(i=>{
  const b=basis(i)
  return [...shapeKeys,...hairKeys,...poseKeys,...lightKeys,...pairs.map(k=>k+'Bias')].every(k=>Math.abs((state.values[k]||0)-(b.values[k]||0))<.00001)
 })??-1
}
function record(old){
 if(JSON.stringify(old)===JSON.stringify(state))return
 identify();history.push(old);if(history.length>90)history.shift()
 future=[];retainLooks([state,...history,...versions.filter(Boolean)]);undoButtons()
}
function mutate(fn,redraw=true){
 let prev=clone(state);fn(state);record(prev);markDirty();if(redraw)refresh(false)
}
function travel(back=true){
 let source=back?history:future,dest=back?future:history
 if(!source.length)return
 dest.push(state);state=source.pop();identify();ui.preset=ui.emotion=ui.light=-1
 speech.setRate(state.values.rate);markDirty();refresh(false)
}
function showField(k){
 const input=$('#param-'+k);if(!input)return
 let lo=+input.min,hi=+input.max,v=sideValue(state.values,k,state.side),b=input.closest('.field'),text=val(k,v)
 if(v<lo||v>hi){
  lo=Math.min(lo,v);hi=Math.max(hi,v);input.min=lo;input.max=hi
  input.parentElement.style.setProperty('--start',clamp(-lo*100/(hi-lo),0,100)+'%')
 }
 input.value=v;input.setAttribute('aria-valuetext',text)
 input.parentElement.style.setProperty('--pct',(v-lo)*100/(hi-lo)+'%')
 let el=b.querySelector('.val');el.textContent=text;el.dataset.set=+(v!==defaultControls[k])
}
function param(k,n){
 if(!(k in defaultControls)||!Number.isFinite(n))return
 const [lo,hi]=spec(k)
 bilateral(state.values,k,state.side,clamp(n,lo,hi));showField(k)
 if(k.startsWith('brow'))all('[data-act^="browStyle:"].active').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')})
 if(['frameSize','frameRise','frameDepth','noRim'].includes(k))markDirty()
 if(shapeKeys.includes(k)){ui.basis=-1;all('[data-act^="basis:"].active').forEach(b=>b.classList.remove('active'));markDirty();ui.preset=-1;all('[data-act^="preset:"].active').forEach(b=>b.classList.remove('active'))}
 if(poseKeys.includes(k)){ui.emotion=-1;all('[data-act^="expression:"].active').forEach(b=>b.classList.remove('active'))}
 if([...flowKeys,...lockKeys,'hairLength','ponyHeight','wave','hairFit','sideVolume','backVolume','crownVolume'].includes(k))markDirty()
 if(k==='bulk'&&state.values.cutStyle>=2){
   all('[data-act^="lift:"]').forEach(b=>{
     const active=liftFor(b.dataset.act.split(':')[1])?.bulk===state.values.bulk
     b.setAttribute('aria-pressed',String(active));b.classList.toggle('active',active)
   })
 }else if(hairKeys.includes(k))all('[data-act^="groom:"].active').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')})
 if(lightKeys.includes(k)){ui.light=-1;all('[data-act^="lighting:"].active').forEach(b=>b.classList.remove('active'))}
 if(k==='rate')speech.setRate(n)
 if(['opacity','span','cut'].includes(k)&&ui.mode!==3)setMode(3)
 if(ready)setLayer()
}
function compare(flag){
 if(ui.compare===flag)return
 ui.compare=flag;markDirty()
 const bt=$('[data-act=compare]');bt?.classList.toggle('on',flag)
 hud.innerHTML=flag?'<span class="tag">初始形态</span>':''
}
const vert=(arr)=>arr.join('')
function header(){
 $('#tabs').innerHTML=nav.map(([k,t,i])=>choice('tab:'+k,t,k===ui.tab,i)).join('')
 $('#history').innerHTML=action('undo','undo-2','','square','撤销 · Ctrl Z',19)+action('redo','redo-2','','square','重做 · Ctrl Shift Z',19)+'<i class="sep"></i>'+action('reset','rotate-ccw','重置','plain','恢复所有初始参数',16)+action('help','circle-question-mark','','square','使用说明与依据',19)+'<i class="sep"></i><button data-act="export" class="primary" aria-label="导出与导入">'+icon('download',17)+'<span>导出</span>'+icon('chevron-down',15)+'</button>'
 undoButtons()
}
function toolbar(){
 $('#modebar').innerHTML=layerList.map(([k,t,i])=>choice('mode:'+k,t,ui.mode===k,i)).join('')
 $('#tools').innerHTML=tools.map(([k,t,i])=>action('tool:'+k,i,t,k===ui.tool?'active':'',tips[k],21,'aria-pressed="'+(ui.tool===k)+'"')).join('')
 $('#camera').innerHTML=action('focus',document.body.classList.contains('focus')?'shrink':'expand','','square',document.body.classList.contains('focus')?'退出专注视图':'专注视图',18)+'<i></i>'+action('zoomIn','plus','','square','放大',17)+action('zoomOut','minus','','square','缩小',17)+action('front','focus','','square','回正视角',18)
 $('#lowerTools').innerHTML=action('flag:specs','glasses','','glass '+(state.flags.specs?'active':'off'),state.flags.specs?'摘下眼镜':'戴上眼镜',21)+action('flag:live',state.flags.live?'wind':'eye-closed','','glass '+(state.flags.live?'active':'off'),state.flags.live?'暂停自然动态':'开启自然动态',20)
 $('#lowerTools').hidden=ui.mode===1||ui.mode===2
 $('#slice').hidden=ui.mode!==3&&!(ui.tab==='hair'&&ui.guides&&ui.guideSplit&&state.flags.hair&&ui.mode===0);$('#scaleLegend').hidden=ui.mode!==5
 canvas.dataset.tool=ui.tool
 study?.layout()
 camera()
}
const angles=[['正面',0],['左前',-45],['右前',45],['左侧',-90],['右侧',90],['背面',180]]
function camera(){
 const a=stage?.cam.yaw||0,lab=stage?.cam.pitch>53?'俯视':stage?.cam.pitch < -53?'仰视':angles.find(([,n])=>Math.abs((n-a)%360)<.5)?.[0]||Math.round(a)+'°'
 const b=$('#poses')
 if(b.dataset.label!==lab){b.innerHTML=action('step:-1','chevron-left','','step','旋转 −15°',15)+'<button data-act="poseList" aria-label="切换视角">'+icon('box',17)+lab+icon('chevron-down',15)+'</button>'+action('step:1','chevron-right','','step','旋转 +15°',15);b.dataset.label=lab}
}
function zoom(k){
 let c=stage.cam;c.zoom=clamp(c.zoom*k,.6,3.6);stage.changed=true
}
// A chest-length wave needs more space below the shoulders. Preserve
// manual zoom and pan when switching haircuts.
function hemView(values){
 const t=values.cutStyle===3?clamp(((values.hairLength||0)-.34)/.32):0
 return {zoom:1-.096*t,panY:-61*t}
}
function front(){
 const hem=state.flags.hair&&ui.mode===0?hemView(state.values):{zoom:1,panY:0}
 Object.assign(stage.cam,{yaw:0,pitch:0,panX:0,...hem});stage.changed=true;camera()
}
// Frame free ends even if the artist lengthened the tail. Project
// a regular sample of the current bent hair and keep it inside the two
// real toolbars. Only the four inspection buttons adjust this framing.
function frameHair(){
 const S=stage,h=S.hair
 if(!h||h.kind<2)return
 const points=h.body.geometry.attributes.position.array
 const v=new T.Vector3(),project=new T.Matrix4()
 const box=S.canvas.getBoundingClientRect(),t=$('#modebar').getBoundingClientRect(),b=$('#audioDock').getBoundingClientRect()
 const high=1-2*clamp(((t.height?t.bottom-box.top:0)+18)/box.height,.045,.21)
 const low=-1+2*clamp(((b.height?box.bottom-b.top:0)+20)/box.height,.052,.235)
 for(let iter=0;iter<3;iter++){
   S.frame()
   const C=S.camera
   project.multiplyMatrices(C.projectionMatrix,C.matrixWorldInverse)
   let l=1e5,r=-1e5,lo=1e5,hi=-1e5
   for(let j=0;j<points.length;j+=54){
     v.fromArray(points,j).applyMatrix4(project)
     lo=Math.min(lo,v.y);hi=Math.max(hi,v.y)
     l=Math.min(l,v.x);r=Math.max(r,v.x)
   }
   const depth=new T.Vector3(0,-30,-80).applyMatrix4(C.matrixWorldInverse)
   const m=-depth.z/C.projectionMatrix.elements[5]
   const factor=Math.min(1,1.56/(r-l),(high-low)/(hi-lo))
   const mid=.5*(hi+lo)
   const desired=clamp(mid,low+(hi-lo)*factor*.5,high-(hi-lo)*factor*.5)
   S.cam.panY+=(mid-desired)*m
   if(l<-.78||r>.78)S.cam.panX+=(r+l)*.5*m*C.aspect
   S.cam.zoom*=factor
   if(factor>.999&&Math.abs(mid-desired)<.005)break
 }
 S.frame()
}
function straight(){gestures.cancel('pulse',motion);stage.changed=true;mutate(s=>{for(let k of ['yaw','nod','roll','gazeX','gazeY'])s.values[k]=0})}
function refresh(top=true){
 let y=panel.scrollTop
 header();toolbar()
 $('#panelHead').innerHTML='<div class="title"><h2>'+titles[ui.tab]+'</h2>'+action('resetTab','rotate-ccw','还原','plain','还原本页参数',14)+'</div>'+(tabs[ui.tab]?'<div class="segments">'+tabs[ui.tab].map((k,i)=>choice('page:'+i,k,ui.pages[ui.tab]===i)).join('')+'</div>':'')
 const strip=top?0:panel.querySelector('.cuts')?.scrollLeft
 panel.innerHTML=panelHTML(ui,state,speech)
 const cards=panel.querySelector('.cuts')
 if(cards&&strip)cards.scrollLeft=strip
 else if(cards&&top&&cards.scrollWidth>cards.clientWidth+2){
   const choice=cards.querySelector('.active')
   if(choice){
     const x=choice.getBoundingClientRect(),row=cards.getBoundingClientRect()
     cards.scrollLeft+=x.left-row.left+(x.width-row.width)*.5
   }
 }
 panel.scrollTop=top?0:y
 $('#panelFoot').innerHTML=action('compare','columns-2','按住对比','secondary','按住查看初始形态，或按住空格',17)+action('save','save','保存参数','secondary','将编辑参数保存为 JSON',17)+action('open','folder-open','','square','打开保存的参数',17)
 if(ui.tab==='voice')transcript(motion.lastA.cue??-1)
 if(ready)setLayer()
}
function setTool(tool){
 if(!ready)return
 ui.tool=tool
 if(tool==='brush'||tool==='pinch'){ui.tab='shape';if(ui.pages.shape===5)ui.pages.shape=0;if([1,2,3,4].includes(ui.mode))setMode(0)}
 if(tool==='head'){ui.tab='act';ui.pages.act=1}
 refresh();markDirty();pin(tips[tool],3100)
}
async function setMode(m,keepSelection=false){
 if(!ready)return
 ui.mode=m
 if(!keepSelection){ui.part=-1;highlight()}
 if([1,2,3,4].includes(m)&&['pinch','brush','comb'].includes(ui.tool))ui.tool='orbit'
 toolbar()
 if([1,2,3,4].includes(m)&&!stage.meshes.atlas)pin('正在载入头颈解剖网格…')
 try{await stage.setMode(m);if(ui.mode!==m)return;pin('');markDirty();highlight()}
 catch(e){toast('解剖层载入失败，可再试一次');stage.mode=ui.mode=0;pin('');toolbar()}
}
function highlight(){
 if(!stage)return
 let ids=ui.mode===4?[measures[ui.section].pid]:ui.part>=0?parts[ui.part][2]:[]
 for(let name of ['atlas','oral']){
  let o=stage.meshes[name];if(!o)continue
  let a=o.geometry.attributes.attribs,keys=o.userData.rig.data.ID
  for(let j=0;j<keys.length;j++)a.array[4*j+3]=Number(ids.includes(keys[j]))
  a.needsUpdate=true
 }
 stage.changed=true
}
function part(i,scroll=false){
 if(i==null||!parts[i])return
 if(parts[i][2][0]>=250)state.flags.pads=true
 ui.part=i;ui.pages.anatomy=0;ui.tab='anatomy'
 setMode(i<8||['骨骼','软骨'].includes(parts[i][1])?2:1,true);highlight();refresh(false)
 let b=$('[data-act="part:'+i+'"]')
 if(b&&(scroll||b.offsetTop+b.offsetHeight>panel.scrollTop+panel.clientHeight-78))b.scrollIntoView({block:'center',behavior:'smooth'})
 pin(parts[i][0]+' · '+parts[i][1],1900)
}
function resetTab(){
 let k=ui.tab
 mutate(s=>{
   let keys=k==='shape'?shapeKeys.concat('pupil',pairs.map(k=>k+'Bias')):k==='act'?poseKeys.concat(['blinkRate','vitality','spring']):k==='hair'?hairKeys:k==='light'?lightKeys:k==='voice'?['rate','articulation','acting','jawSpeech','dentalCover']:['opacity','cut','span']
   for(let j of keys)s.values[j]=defaultControls[j]
   if(k==='shape'){s.brushes=[];ui.preset=0;if(ui.pages.shape===5)s.flags.trace=true}
   if(k==='act')ui.emotion=0
   if(k==='voice')speech.setRate(1)
   if(k==='hair'){s.combs=[];s.hairColor=0;s.hairTint=null;s.flags.hair=true}
   if(k==='light'){s.bg=s.shirtColor=0;s.flags.clay=false;ui.light=0}
   if(k==='anatomy'){ui.part=-1;s.flags.pads=false;s.flags.sectionPads=true;study.focus();highlight()}
 })
}
function reset(){
 let old=state;state=basis(startBasis);ui.basis=startBasis;record(old)
 ui.preset=ui.emotion=ui.light=startBasis?-1:0;ui.part=-1;ui.tool='orbit'
 speech.select(demos[0]);speech.setRate(1)
 setMode(0);markDirty();refresh();front();toast('已还原，可撤销')
}

let lastCue=-3,dockTrack=null,wave=[]
function transcript(i){
 const el=$('#transcript');if(!el)return
 let t=speech.track,text=t.text,at=t.cues[i]?.index
 if(at==null)el.textContent=text
 else el.innerHTML=esc(text.slice(0,at))+'<mark>'+esc(text[at])+'</mark>'+esc(text.slice(at+1))
}
function waveData(){
 let t=speech.track,a=[]
 for(let i=0;i<62;i++){
  const x=i/62
  let n=t.contour?.length,m=0
  if(n)for(let j=Math.floor(x*n);j<(i+1)/62*n&&j<n;j++)m=Math.max(m,t.contour[j][0])
  else{
   const c=t.cues.find(c=>c.start<=x*t.duration&&x*t.duration<c.end)
   m=c?(c.energy||.7)*(.38+.55*Math.abs(Math.sin(i*9.1))):0
  }
  a.push(Math.max(.1,m))
 }
 return a
}
function initAudio(){
 dock.innerHTML='<button id="play" data-act="play"></button><button id="trackName" data-act="trackList"></button><div id="timeline"><canvas id="wave"></canvas><input id="seek" type="range" aria-label="语音播放进度" min="0" max="1000" step="1" value="0"></div><span id="elapsed"></span><i></i>'+action('voicePanel','settings-2','','square','语音与自定义台词')
 let seek=$('#seek')
 seek.addEventListener('pointerdown',()=>{resumeSeek=speech.playing;audioDragging=true;if(resumeSeek)speech.pause()})
 seek.addEventListener('input',()=>{
  if(!audioDragging){resumeSeek=speech.playing;audioDragging=true}
  speech.seek(+seek.value*.001*speech.track.duration,false)
  stage.changed=true
 })
 function after(){if(audioDragging){audioDragging=false;if(resumeSeek)speech.start();resumeSeek=false}}
 seek.addEventListener('pointerup',after);seek.addEventListener('change',after);seek.addEventListener('pointercancel',after)
 audioEvent()
}
function audioEvent(event){
 let play=$('#play');if(!play)return
 let {track:t,playing,loading}=speech
 play.title=loading?'准备语音':playing?'暂停播放':'播放语音'
 play.setAttribute('aria-label',play.title)
 play.innerHTML=icon(loading?'loader-circle':playing?'pause':'play',19,loading?'spin':playing?'':'triangle')
 $('#trackName').innerHTML=esc(t.title)+icon('chevron-down',15);$('#trackName').title=t.text
 $('#seek').disabled=speech.system||loading
 if(t!==dockTrack){wave=waveData();dockTrack=t}
 lastCue=-3;updateAudio(-1)
 all('[data-act^="sample:"]').forEach((b,i)=>{
  b.classList.toggle('active',demos[i].id===t.id)
  const el=b.querySelector('svg')
  if(el)el.outerHTML=icon(playing&&demos[i].id===t.id?'pause':'play',16)
 })
 if(ready){stage.changed=true;manualUntil=now()+.2}
}
function updateAudio(j){
 let {duration:d}=speech.track,n=speech.position,f=n/d
 let t=Math.floor(speech.current?n:d)
 if(!speech.current)t=Math.round(d)
 let stamp=String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
 let el=$('#elapsed');if(el.textContent!==stamp)el.textContent=stamp
 let slider=$('#seek')
 if(!audioDragging)slider.value=Math.round(f*1000)
 let c=$('#wave'),width=c.clientWidth*2,height=c.clientHeight*2
 if(c.width!==width||c.height!==height){c.width=width;c.height=height}
 let g=c.getContext('2d')
 g.clearRect(0,0,width,height)
 const len=Math.min(62,Math.floor(width/7.5)),w=width/len
 for(let i=0;i<len;i++){
   g.fillStyle=(i+.5)/len<=f?'#354ee9':'#aeb8ce'
   let h=Math.max(6,(height-8)*wave[Math.floor(i*wave.length/len)])
   g.beginPath();g.roundRect((i+.25)*w,(height-h)/2,Math.max(2,w*.49),h,w*.27);g.fill()
 }
 if(lastCue!==j){transcript(j);lastCue=j}
}
function menu(anchor,rows){
 popup.innerHTML=rows.map(r=>r?'<button data-act="'+r[0]+'" class="'+(r[4]?'active':'')+'">'+icon(r[1],17)+esc(r[2])+(r[3]?'<small>'+esc(r[3])+'</small>':'')+'</button>':'<hr>').join('')
 popup.hidden=false
 let b=anchor.getBoundingClientRect(),w=popup.offsetWidth,h=popup.offsetHeight
 popup.style.left=clamp(b.right-w,8,innerWidth-w-8)+'px'
 popup.style.top=(b.bottom+h+14>innerHeight?Math.max(8,b.top-h-7):b.bottom+7)+'px'
}
async function restore(file,quiet=false){
 let a=file.settings
 if(file.format!=='forma/1'||!a||!a.values||!a.flags||!Array.isArray(a.brushes)||a.brushes.length>48)throw Error('参数文件格式不匹配')
 let clean=defaults()
 for(let k in clean.values){
  if(Number.isFinite(a.values[k])){let [min,max]=spec(k);clean.values[k]=clamp(a.values[k],min,max)}
 }
 if(!Number.isFinite(a.values.oralSupport))clean.values.oralSupport=clean.values.lips
 // Old parameter files have explicit edits but no blow-dry layer. Adopt
 // only missing layer settings. A saved zero is an intentional choice.
 if(clean.values.cutStyle>=2&&a.values.blowout===undefined){
    const prior=clean.values.cutStyle===2?7:clean.values.cutStyle===4?9:clean.values.cutStyle===5?11:(clean.values.wave>.52?10:8)
    for(const k of ['blowout','barrel','faceVeil','tailBloom'])
      if(a.values[k]===undefined)clean.values[k]=hairStyles[prior][1][k]??0
 }
 for(let k of pairs){
  const v=clean.values[k],b=k+'Bias',room=Math.max(0,spec(k)[1]-Math.abs(v))
  clean.values[b]=clamp(Number.isFinite(a.values[b])?a.values[b]:0,-room,room)
 }
 for(let k in clean.flags)if(typeof a.flags[k]==='boolean')clean.flags[k]=a.flags[k]
 for(let k in colors)if(Number.isInteger(a[k])&&colors[k][a[k]])clean[k]=a[k]
 for(const b of a.brushes){
   if(!Array.isArray(b.center)||b.center.length!==3||!Array.isArray(b.vec)||b.vec.length!==3||![...b.center,...b.vec,b.radius].every(Number.isFinite)||b.radius<8||b.radius>46||Math.hypot(...b.vec)>b.radius*.24||Math.hypot(...b.center)>350)throw Error('推拉记录无效')
   clean.brushes.push({center:b.center,vec:b.vec,radius:b.radius,mirror:!!b.mirror})
 }
 if(Array.isArray(a.hairTint)&&a.hairTint.length===3&&a.hairTint.every(v=>Number.isFinite(v)&&v>=0&&v<=1))clean.hairTint=a.hairTint.slice()
 if(a.character){clean.character=validateWarp(a.character);registration(clean.character)}
 if(a.combs)clean.combs=validComb(a.combs)
 if([0,-1,1].includes(a.side))clean.side=a.side
 if(a.look?.tint)clean.look=loadLook(a.look.tint,file.pigment,stage.meshes.skin.userData.rig.rest.length,!!file.atlas)
 if(file.atlas)await openAtlas(clean.look?.id,file.atlas)
 let prev=state;state=clean;record(prev)
 if(stage.hair.kind!==(clean.values.cutStyle||0))await chooseHair(clean.values.cutStyle||0)
 identify();ui.preset=ui.emotion=ui.light=-1;markDirty();setMode(0);speech.setRate(state.values.rate);refresh()
 if(!quiet)toast('已载入形态与渲染参数')
}
function openFile(type){
 const el=$('#choose');selectFile=type;el.value='';el.click()
}
$('#choose').onchange=async e=>{
 let file=e.target.files[0];if(!file)return
 try{
  if(file.size>(selectFile==='track'?15e6:12e6))throw Error('文件过大')
  let d=JSON.parse(await file.text())
  if(selectFile==='track'){
   let track=validateTrack(d);speech.wake();await speech.prepare(track)
   speech.select(track);ui.tab='voice';refresh();toast('已载入语音和口型，点击播放')
  }else await restore(d)
 }catch(e){toast(e instanceof SyntaxError?'请选择有效的 JSON 文件':String(e.message).slice(0,75),4400)}
}
function tab(k){
 if(!ready)return
 let old=ui.tab
 ui.tab=k
 if(k==='anatomy'){
   ui.tool='orbit'
   if(ui.pages.anatomy===2)setMode(4);else if(ui.pages.anatomy===1)setMode(3);else if(![1,2].includes(ui.mode))setMode(1)
 }else if(old==='anatomy'){
   ui.part=-1;highlight()
 }
 if(k==='shape'&&ui.pages.shape===5)setMode(0)
 if(ui.tool==='comb'&&k!=='hair')ui.tool='orbit'
 if(k!=='shape'&&['brush','pinch'].includes(ui.tool))ui.tool='orbit'
 if((k==='light'||k==='hair'||k==='shape'&&ui.mode===4)&&ui.mode>0)setMode(0)
 refresh(true);markDirty()
}
function showHelp(){
 dialog.innerHTML='<div class="title"><h2>相形 · 面部实验室</h2>'+action('closeHelp','x','','square close','关闭')+'</div>'+helpBody
 dialog.showModal()
}
async function press(btn,cmd){
 let [a,b,d]=cmd.split(':'),i=Number(b)
 if(a==='help'){showHelp();return}
 if(a==='notice'){download(new Blob([await asset('NOTICE.txt')],{type:'text/plain;charset=utf-8'}),'Forma-许可.txt');return}
 if(a==='closeHelp'){dialog.close();return}
 if(!ready)return
 if(a==='liftCompare'||a==='checkTurns'){
   if(frameLock||dialog.open||(a==='liftCompare'&&state.values.cutStyle<2)||!state.flags.hair)return
   const resume=speech.playing
   if(resume)speech.pause()
   frameLock=true
   let selected
   try{
     if(stage.waitHair||stage.hair.kind!==state.values.cutStyle)await chooseHair(state.values.cutStyle)
     if(stage.hair.kind!==state.values.cutStyle)return
     setLayer()
     if(a==='checkTurns')selected=await hairTurns(dialog,stage,currentSettings(),state.brushes,state.combs,ui.quickHair,defaultControls)
     else selected=await chooseLift(dialog,stage,currentSettings(),state.brushes,state.combs,{...motion.lastA},ui.quickHair)
   }finally{
     frameLock=false;stage.resize();markDirty();lastDraw=performance.now()
     if(resume&&!speech.playing)speech.start().catch(()=>{})
   }
   if(a==='checkTurns'){
     if(Number.isInteger(selected)){
       if(ui.mode!==0)await setMode(0)
       await press(null,'checkHair:'+selected)
     }
   }else if(selected)await press(null,'lift:'+selected)
   return
 }
 if(a==='fitPhoto'||a==='quickPhoto'){
   if(frameLock)return
   if(speech.playing||speech.loading||speech.current)speech.stop()
   if(stage.waitHair)await chooseHair(state.values.cutStyle)
   frameLock=true
   try{
     const next=await photoWorkbench(stage,state,a==='quickPhoto'?btn:null)
     if(next){
       ui.preset=ui.emotion=-1
       mutate(s=>{s.values=next.values;s.character=next.character;s.look=next.look;s.hairColor=next.hairColor;s.hairTint=next.hairTint||null;s.combs=next.combs||[]
         Object.assign(s.flags,next.flags)})
       ui.tool='orbit';await setMode(0);front()
       toast('已生成可编辑的三维头像，可撤销')
     }
   }finally{
     frameLock=false;markDirty();stage.resize();lastDraw=performance.now();render(lastDraw,true)
   }
   return
 }
 if(a==='tab'){tab(b);return}
 if(a==='avatar'){
   const current=(state.values.feminine>=.5||state.values.photoFeminine>=.5)?1:0
   if(i===current)return
   versions[current]=clone(state)
   const old=state;state=clone(versions[i]||basis(i?4:3));state.flags.live=old.flags.live
   record(old);markDirty();await Promise.all([setMode(0),chooseHair(state.values.cutStyle)]);speech.setRate(state.values.rate);refresh(false);return
 }
 if(a==='swallow'){trigger('swallowAt');return}
 if(a==='throatZoom'){
   ui.tool='orbit';await setMode(0)
   Object.assign(stage.cam,{yaw:63,pitch:-7,zoom:2.22,panX:0,panY:-116});camera();stage.changed=true;refresh(false);return
 }
 if(a==='browStyle'||a==='browReset'){
   const v=a==='browReset'?Object.fromEntries(browKeys.map(k=>[k,0])):browPreset(i)
   mutate(s=>{for(const [k,n] of Object.entries(v))bilateral(s.values,k,s.side,n)})
   return
 }
 if(a==='browPoint'){ui.browPoint=i;refresh(false);return}
 if(a==='browZoom'||a==='browEdit'){
   if(a==='browEdit'&&ui.tool==='pinch'){setTool('orbit');return}
   ui.tool=a==='browEdit'?'pinch':'orbit';await setMode(0)
   let style=stage.hair.kind,amount=(style===3||style===5)?552:style===4?475:405
   const zoom=Math.min(2.93*amount/405,Math.max(stage.width/stage.height*amount,style===4?366:(style===3||style===5)?339:266)/158)
   Object.assign(stage.cam,{yaw:0,pitch:0,zoom,panX:0,panY:(style===3||style===5)?77:style===4?11:21});camera();stage.changed=true;refresh(false);return
 }
 if(a==='tune'){ui.tuning=i;refresh(false);return}
 if(a==='page'){
  ui.pages[ui.tab]=i
  if(ui.tab==='anatomy'){setMode(i===2?4:i?3:1);ui.part=-1}
  if(ui.tab==='shape'&&(ui.tool==='brush'||i===5))ui.tool='orbit'
  if(ui.tab==='shape'&&i===5){front();setMode(0)}
  refresh();markDirty()
 }else if(a==='reset')reset()
 else if(a==='resetTab')resetTab()
 else if(a==='mode'){
   if(i&&ui.tab==='shape'&&ui.pages.shape===5){ui.pages.shape=0;refresh()}
   if(i===4){ui.tab='anatomy';ui.pages.anatomy=2;ui.detailOpen=true;ui.tool='orbit';await setMode(4);refresh();return}
   if(ui.mode===i&&i===3){ui.tab='anatomy';ui.pages.anatomy=1;refresh();return}
   await setMode(i)
   if(ui.tab==='anatomy'){
    if(!i)ui.tab='shape'
    else ui.pages.anatomy=i===3?1:0
    refresh()
   }
 }else if(a==='undo'||a==='redo')travel(a==='undo')
 else if(a==='tool')setTool(b)
 else if(a==='clearBrush')mutate(s=>{s.brushes=[]})
 else if(a==='metric'){ui.metric=i;refresh(false);stage.changed=true}
 else if(a==='zero'){let o=clone(state);param(b,defaultControls[b]);record(o);if(ui.tuning===1)refresh(false)}
 else if(a==='compare'){}
 else if(a==='preset'){
   ui.preset=i
   mutate(s=>{for(let k of shapeKeys)s.values[k]=presets[i][1][k]||0;for(let k of pairs)s.values[k+'Bias']=0;ui.basis=i===0?0:-1;s.brushes=[]})
 }else if(a==='side'){state.side=i;refresh(false);if(i)pin('以人物自身的左右为准',1800)}
 else if(a==='basis'){
   const prev=state,live=state.flags.live
   ui.cutGroup=i===4?4:0;state=basis(i);ui.basis=i;state.flags.live=live;record(prev);markDirty();ui.preset=ui.emotion=ui.light=i?-1:0
   setMode(0);speech.setRate(state.values.rate);refresh()
 }else if(a==='lipStyle'){
   const set=[{cornerLevel:-.13,lipCurve:0,lipSide:.025},{cornerLevel:.18,lipCurve:.06,lipSide:.05},{cornerLevel:-.47,lipCurve:-.035,lipSide:.08}][i]
   if(set)mutate(s=>{for(let [k,n]of Object.entries(set))bilateral(s.values,k,s.side,n)})
 }else if(a==='expression'){
   const start=now(),from=motion.sampleExpression(start,state.values)
   ui.emotion=i;mutate(s=>{for(let k of poseKeys)if(!['yaw','nod','roll','gazeX','gazeY'].includes(k))s.values[k]=facialPresets[i][2][k]||0})
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    motion.moveExpression(start,from,state.values,poseKeys,i);manualUntil=start+.82
   }
 }else if(a==='combMode'){
   ui.tool='comb';ui.combMode=i;markDirty();refresh(false);pin(tips.comb,2350)
 }else if(a==='combExit'){
   ui.tool='orbit';markDirty();refresh(false)
 }else if(a==='combBack')mutate(s=>{s.combs.pop()})
 else if(a==='combClear')mutate(s=>{s.combs=[]})
 else if(a==='hairView'){
   ui.guides=i?ui.guides||1:0;ui.guideSplit=i===2
   if(ui.mode!==0)await setMode(0)
   if(ui.guideSplit)ui.guideCut=.5
   refresh(false)
 }else if(a==='guides'){
   if(!i)ui.guideSplit=false
   ui.guides=i;refresh(false)
 }else if(a==='hairDetail'){
   ui.quickHair=!!i;refresh(false);stage.changed=true
 }else if(a==='guideDensity'){
   ui.guideDensity=i;refresh(false)
 }else if(a==='checkWhorl'){
   ui.guides=1;ui.guideDensity=2;ui.guideSplit=false
   Object.assign(stage.cam,{yaw:0,pitch:72,panX:0,panY:55,zoom:1.59})
   camera();stage.changed=true;refresh(false)
 }else if(a==='checkHair'){
   Object.assign(stage.cam,{yaw:[0,-85,180,0][i],pitch:i===3?68:0,panX:0,panY:0,zoom:1.07})
   frameHair();camera();stage.changed=true
 }else if(a==='lift'){
   const level=liftFor(b)
   if(!level||state.values.cutStyle<2||state.values.bulk===level.bulk)return
   const last=clone(state);param('bulk',level.bulk);record(last)
 }else if(a==='cutGroup'){
   ui.cutGroup=i;refresh(true)
   panel.querySelector('[data-act="cutGroup:'+i+'"]')?.focus({preventScroll:true})
 }else if(a==='groom'){
   if(!hairStyles[i])return
   const prev=hemView(state.values),cam=stage.cam
   const automatic=cam.panX===0&&cam.panY===prev.panY&&cam.zoom===prev.zoom
   if(ui.guides===5&&!(hairStyles[i][1].cutStyle>=4))ui.guides=1
   mutate(s=>{s.combs=[];s.flags.hair=true;for(let k of hairKeys)s.values[k]=hairStyles[i][1][k]??defaultControls[k]})
   if(ui.mode!==0)await setMode(0)
   await chooseHair(state.values.cutStyle)
   if(ui.measure)stage.probe?.look(i)
   else if(automatic){
     Object.assign(cam,hemView(state.values))
     camera();stage.changed=true
   }
 }else if(a==='strandMeasure'){
   ui.measure=!ui.measure
   if(ui.measure){ui.tool='orbit';if(ui.mode!==0)await setMode(0)}
   else stage.probe?.reset()
   refresh(false);stage.changed=true
 }else if(a==='lighting'){
   ui.light=i;mutate(s=>{for(let k of lightKeys.slice(0,5))s.values[k]=lights[i][1][k]??defaultControls[k]})
 }else if(a==='color')mutate(s=>{s[b]=Number(d);if(b==='hairColor')s.hairTint=null})
 else if(a==='flag')mutate(s=>{s.flags[b]=!s.flags[b]})
 else if(a==='part')part(i)
 else if(a==='deselect'){ui.part=-1;highlight();refresh(false)}
 else if(a==='heat'){await setMode(ui.mode===5?0:5);refresh(false)}
 else if(a==='toggleStudy'){
  ui.detailOpen=!ui.detailOpen;study.layout()
 }else if(a==='scaleUp'||a==='scaleDown'){study.zoom(a==='scaleUp'?1.3:1/1.3)}
 else if(a==='centerSection'){study.focus()}
 else if(a==='clearStudy'){mutate(s=>{for(let k of measures[ui.section].controls)bilateral(s.values,k,s.side,defaultControls[k])})}
 else if(a==='inspect'){
  const target=measures.findIndex(q=>q.id===b)
  if(target<0)return
  ui.tab='anatomy';ui.pages.anatomy=2;ui.tool='orbit';ui.detailOpen=true
  ui.section=target;state.flags.sectionPads=true
  Object.assign(stage.cam,{yaw:['jawBorder','lowerPad','cheekPad','malarFat'].includes(b)?43:['belowChin','underPad'].includes(b)?64:0,pitch:b==='belowChin'?-16:0,zoom:1,panX:0,panY:0})
  camera()
  await setMode(4);study.change(target);highlight();refresh()
 }
 else if(a==='study'||a==='prevStudy'||a==='nextStudy'){
   let n=a==='study'?(i===2?measures.findIndex(q=>q.pad):i?measures.findIndex(q=>q.muscle):0):ui.section+(a==='prevStudy'?-1:1)
   study.change(n);highlight();refresh(false)
 }else if(a==='split'){
  setMode(3);mutate(s=>{s.values.cut=[.50,.411,.5][i];s.values.span=[.58,.142,0][i];s.values.opacity=1})
 }else if(a==='step'){
   const v=Math.round(stage.cam.yaw/15)*15+i*15
   stage.cam.yaw=((v%360)+540)%360-180;if(stage.cam.yaw===-180)stage.cam.yaw=180
   stage.cam.pitch=0;stage.cam.panX=0;camera();stage.changed=true
 }else if(a==='poseList')menu(btn,[...angles.map(([k,x],j)=>['pose:'+j,'box',k,x+'°',Math.abs(x-stage.cam.yaw)<.5]),null,['step:-1','chevron-left','向左一步','15°'],['step:1','chevron-right','向右一步','15°']])
 else if(a==='pose'){stage.cam.yaw=angles[i][1];stage.cam.pitch=0;stage.cam.panX=0;stage.cam.panY=0;camera();stage.changed=true}
 else if(a==='front')front()
 else if(a==='zoomIn'||a==='zoomOut')zoom(a==='zoomIn'?1.18:1/1.18)
 else if(a==='focus'){document.body.classList.toggle('focus');toolbar();stage.changed=true}
 else if(a==='blink'){trigger('manualBlink')}
 else if(a==='turn'){trigger('pulse')}
 else if(a==='straight')straight()
 else if(a==='voicePanel')tab('voice')
 else if(a==='sample'){
   if(speech.track.id!==demos[i].id)speech.select(demos[i])
   await speech.toggle()
 }else if(a==='speak'){await speech.speak(ui.text,ui.voice)}
 else if(a==='trackImport')openFile('track')
 else if(a==='play')await speech.toggle()
 else if(a==='trackList')menu(btn,[...demos.map((t,j)=>['sample:'+j,'volume-2',t.title,t.duration.toFixed(1)+' 秒',speech.track.id===t.id]),null,['voicePanel','audio-lines','自定义台词']])
 else if(a==='export')menu(btn,[
   ['fitPhoto','scan-face','照片生成头像'],['png','camera','保存当前图像','PNG'],['model','box','导出三维快照','GLB'],null,['save','save','保存参数','JSON'],...(state.look?.id?[['project','save-all','完整参数含肤纹','JSON']]:[]),['open','folder-open','打开参数'],null,['help','circle-question-mark','操作与模型说明']])
 else if(a==='open')openFile('settings')
 else if(a==='project'||a==='save'){
  const pigment=a==='project'?packLook(state.look):undefined,atlas=a==='project'?packAtlas(state.look?.id):undefined
  download(new Blob([JSON.stringify({format:'forma/1',settings:stripPrivate(state),pigment,atlas},null,2)],{type:'application/json'}),pigment||atlas?'Forma-造型含肤纹.json':'Forma-参数.json')
  toast(pigment||atlas?'已保存全部参数和肤纹贴图':state.look?.id?'已保存参数与肤色，局部肤纹可在导出菜单另存':'已导出参数和推拉记录')
 }else if(a==='png'){
   await ensureFrame()
   frameLock=true
   try{await snapshot(stage);toast('已保存当前视角')}finally{frameLock=false;stage.changed=true}
 }else if(a==='model'){
   await ensureFrame()
   frameLock=true;toast('正在打包三维网格…',0)
   try{await outputModel(stage);toast('已导出当前形态的静态三维模型')}finally{frameLock=false;stage.changed=true}
 }
}
async function ensureFrame(){
  if(stage.waitHair||stage.hair.kind!==(state.values.cutStyle||0))await chooseHair(state.values.cutStyle)
  if(dirty||stage.changed||!stage.hasFrame)render(performance.now(),true)
}
function register(){
 const onFile=(f,files)=>{
   if(!ready||frameLock||dialog.open||!f)return
   if(f.type?.startsWith('image/'))press(files?.length>1?[...files].filter(v=>v.type.startsWith('image/')):f,'quickPhoto').catch(err=>toast(err.message,4100))
   else if(f.name?.toLowerCase().endsWith('.json'))f.text().then(raw=>restore(JSON.parse(raw))).catch(()=>toast('无法读取该参数文件'))
 }
 document.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault()})
 document.addEventListener('drop',e=>{if(!e.dataTransfer?.files?.length)return;e.preventDefault();onFile(e.dataTransfer.files[0],e.dataTransfer.files)})
 document.addEventListener('paste',e=>{if(e.target.closest('dialog,textarea,input'))return;onFile(e.clipboardData?.files?.[0],e.clipboardData?.files)})
 document.addEventListener('click',async e=>{
   let b=e.target.closest('button[data-act]');if(!b||b.disabled)return
   const wasOpen=!popup.hidden&&popup.dataset.from===b.dataset.act;close()
   if(wasOpen)return
   popup.dataset.from=b.dataset.act
   try{await press(b,b.dataset.act)}catch(err){console.error(err);toast('操作失败 · '+err.message,3600)}
 })
 document.addEventListener('pointerdown',e=>{
  if(!popup.hidden&&!popup.contains(e.target)&&e.target.closest('button')?.dataset?.act!==popup.dataset.from)close()
  let key=e.target.dataset.param
  if(key)pending[key]=clone(state)
  if(e.target.closest('[data-act=compare]')){e.preventDefault();compare(true)}
 })
 document.addEventListener('pointerup',()=>compare(false))
 document.addEventListener('pointercancel',()=>compare(false))
 window.addEventListener('blur',()=>compare(false))
 panel.addEventListener('input',e=>{
   let k=e.target.dataset.param
   if(e.target.id==='sliceAngle'){ui.sliceAngle=Number(e.target.value);$('#angleVal').textContent=ui.sliceAngle+'°';stage.changed=true;return}
   if(e.target.id==='customText'){ui.text=e.target.value;return}
   if(e.target.id==='voiceChoice'){ui.voice=e.target.value;return}
   if(!k)return
   pending[k]??=clone(state);param(k,Number(e.target.value))
 })
 panel.addEventListener('dblclick',e=>{let k=e.target.dataset.param;if(k){let p=clone(state);param(k,defaultControls[k]);record(p)}})
 panel.addEventListener('change',e=>{
   if(e.target.id==='probeSelect'){study.change(+e.target.value);highlight();refresh(false);return}
   let k=e.target.dataset.param,f=e.target.dataset.flag
   if(k&&pending[k]){record(pending[k]);delete pending[k]}
   if(f){if(f==='hair'&&!e.target.checked&&ui.tool==='comb')ui.tool='orbit';mutate(s=>{s.flags[f]=e.target.checked})}
 })
 document.addEventListener('keydown',e=>{
  if(!ready||e.target.matches('textarea,select,input[type=text]')||dialog.open||document.getElementById('photoWorkspace')?.open)return
  if(e.key==='Escape'){
    close()
    if(document.body.classList.contains('focus')){document.body.classList.remove('focus');toolbar()}
    else if(ui.tool!=='orbit')setTool('orbit')
  }
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();travel(!e.shiftKey)}
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();press(null,'save')}
  if(e.code==='Space'&&(!e.target.closest('button')||e.target.closest('[data-act=compare]'))){e.preventDefault();compare(true)}
  if(e.code==='KeyB'&&!e.ctrlKey&&!e.metaKey){trigger('manualBlink')}
  if(e.code==='Digit0')front()
 })
 document.addEventListener('keyup',e=>{if(e.code==='Space')compare(false)})
 window.speechSynthesis?.addEventListener('voiceschanged',()=>{if(ui.tab==='voice'&&document.activeElement?.id!=='customText')refresh(false)})
 dialog.addEventListener('click',e=>{if(e.target===dialog){let b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}})
}
async function init(){
 register();refresh();initAudio()
 $('#slice button').innerHTML=icon('move-horizontal',19)
 try{
   stage=new Stage(canvas)
   const firstHair=presetLink?hairStyles[styleId][1].cutStyle:salonStart?state.values.cutStyle:location.hash==='#hair'||(!location.hash&&globalThis.FORMA_PROBE)?1:state.values.cutStyle
   await stage.init(firstHair||0)
   study=makeStudy(stage,ui,()=>state);stage.drawStudy=study.draw;traces=makeTraces(stage,ui,()=>state)
   const api={stage,ui,motion,speech,get:()=>state,get ready(){return ready},now,record,toast,pin,close,part,straight,front,param,setLayer,zoom,camera,refresh,dirty:markDirty}
   updateMarkers=interactions(api)
   ready=true;markDirty()
   const resize=()=>{if(frameLock)return;stage.resize();stage.changed=true;updateAudio(motion.lastA.cue??-1)}
   new ResizeObserver(resize).observe($('#glwrap'));resize()
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('图形上下文已暂停，等待设备恢复',0)})
   canvas.addEventListener('webglcontextrestored',()=>{stage.lastFence=null;toast('三维视图已恢复');markDirty()})
   stage.probe=mountProbe({...api,press,tab,frameHair})
   if(salonStart){
     if(presetLink){await press(null,'groom:'+styleId);history=[];undoButtons()}
     if(initialLift&&state.values.cutStyle>=2)state.values.bulk=initialLift.bulk
     document.title='相形 · Forma ｜ 发型工作室'
     await chooseHair(state.values.cutStyle)
     state.flags.specs=false
     const kind=state.values.cutStyle||0
     const hem=hemView(state.values)
     Object.assign(stage.cam,{yaw:kind>=4?-52:kind===3?-21:-15,pitch:0,
       zoom:kind===3?.99*hem.zoom:kind>=4?1.02:1.13,panX:0,panY:kind===3?Math.min(-18,hem.panY):kind>=4?-18:-2})
     camera();refresh(true);markDirty()
   }
   if((globalThis.FORMA_PROBE&&!location.hash)||location.hash==='#hair'){
     ui.tab='hair';ui.measure=true;ui.guides=1;ui.guideSplit=true;ui.guideDensity=2
     state.flags.specs=false;state.flags.live=false
     await press(null,'groom:6')
     history=[];future=[];undoButtons()
     document.title='相形 · Forma ｜ 发束测量'
   }
   $('#loading').hidden=true;timeZero=performance.now()/1000
   if((globalThis.FORMA_QUICK&&!location.hash)||location.hash==='#photo'||location.hash.startsWith('#sample=')){
    stage.bind(currentSettings(),state.brushes,state.combs);setLayer()
    let portrait=null
    try{portrait=await samplePortrait(location.hash)}catch(e){toast(e.message,4100)}
    press(portrait,portrait?'quickPhoto':'fitPhoto').catch(e=>toast(e.message,4100))
   }else render(performance.now(),true)
   if(__FORMA_CASES__&&globalThis.FORMA_TRIAL){
     const {casebook}=await import('../engine/mv/casebook.js')
     await casebook({...api,restore,refresh,press,tab,setMode,render,mutate},globalThis.FORMA_TRIAL)
   }
   window.formaReady=true
   if(__FORMA_TEST__)window.calibrate={refineHairWithSideViews,suggestProfile,readImage,measure,readGLR,segment,readAppearance,imagePlane,footprint,orientation,brows:(image,im)=>[0,1].flatMap(k=>{
     const b=readBrow(imagePlane({...im,image},null),k)
     return [b.trust,b.center,b.density,...b.nodes.flatMap(p=>[p.x,p.y,p.up,p.down,p.density])]
   })}
   if(__FORMA_TEST__)window.lab={stage,study,measures,demos,Motion,safeShape,hairStyles,hairKeys,lightKeys,shapeKeys,defaultControls,get:()=>state,ui,motion,speech,param,setMode,restore,refresh,render,markDirty,press,tab,part,frame:()=>last,lock:x=>frameLock=x}
   requestAnimationFrame(loop)
 }catch(e){
   console.error(e)
   $('#loading').innerHTML='<b>三维视图未能启动</b><p>请使用支持 WebGL 2 的浏览器并开启硬件加速。</p><p class="muted">'+esc(e.message)+'</p>'
 }
}
init()
