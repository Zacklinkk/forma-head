import {available,enrich}from './gnm-guide.js'
import {fitEarLocks} from './ear-locks.js'
import {showLocks,applyLocks} from './fitted-locks.js'
import {remainingVolume} from './hair-response.js'
import {safeShape}from '../limits.js'
import {strategyFor}from './strategy.js'
import {fitSet,corrections,solveMultiViewVolume}from '../lib/view-consensus.js'
import {depthSets,depthStart}from './start-depth.js'
import {chart,sets}from './checkpoints.js'
import {syncSide,drawSection}from './sidepanel.js'
import {mergedVolume,blendWarp}from './field.js'
import {chooseFace}from './choose.js'
import {portrait}from './locate.js'
import {headEngine,headPlot,solveHead}from './head-fit.js'
import {headPanel}from './head-panel.js'
import {sortViews,profileImage,isVideoFile}from './views.js'
import {refineHairWithSideViews,hairGuidance}from './match-hair.js'
import {imagePlane,readAppearance}from './read.js'
import {browFit}from './brow-map.js'
import {packAtlas}from './atlas.js'
import {fuseViews}from './fusion.js'
import {photoLook,adoptTexture,dropLook,stripPrivate,packLook}from './color.js'
import {outputModel}from '../export.js'
import {detect,photoCanvas,segment,prepareDetector}from './detect.js'
import {mixFit,inspect}from './solver.js'
import {profileSteps,hydrate,headPose,regions,getRegion}from './model.js'
import {estimatePhotoGender,resolveGenderState,genderAdjustedBase,applyGenderExtras}from './gender.js'
import {asset,rad}from '../rig.js'
import {labels,val,hairStyles,hairKeys,defaultControls}from '../control.js'
import {alignImage}from './align.js'
import {checkFit,checkTable}from './refine.js'
import {preview}from './preview.js'
import {btn,markup,titles}from './panel.js'
import {icon}from '../icons.js'

let cached
async function basis(){
 let buf=await asset('photo.bin')
 const bits=(new Blob([buf])).stream()
 const stream=new Uint8Array(buf)[0]===31?bits.pipeThrough(new DecompressionStream('gzip')):bits
 return hydrate(await new Response(stream).json())
}
const tick=()=>new Promise(r=>setTimeout(r,18))
const filled=p=>!!p&&p.points.length===(p.profile?10:478)
const errorPx=report=>report.averages[4]*report.mag*Math.exp(report.cam[2])
function progress(report){return errorPx(report).toFixed(2)}

export async function photoWorkbench(stage,state,dropped=null){
 const root=document.createElement('dialog')
 root.id='photoWorkspace';root.setAttribute('aria-labelledby','ph-title')
 root.innerHTML=markup()
 document.body.append(root)
 const $=q=>root.querySelector(q),all=q=>[...root.querySelectorAll(q)]
 const button=k=>$('[data-photo="'+k+'"]')
 const text=(selector,s)=>$(selector).textContent=s
 const active=(k,on)=>{let b=button(k);b.classList.toggle('ph-on',!!on);b.setAttribute('aria-pressed',String(!!on))}
 let i=0,loading=false,model,solution,enabled=[true,true,true,true,true,true],photos=[null,null,null,null]
 let compare=false,dots=true,lines=false,target=0,output=null,candidate=null,closing=false,errorTimer=0
 let method=0
 const display={fold:false,slice:1,detail:-1,outline:true,mask:false,bare:false,brush:false,radius:15,strength:1}
 let shell=null,rest=null,evidence=null
 let verification=null,assembled=state,hairChoice=-2,startTime=0,genderMode='auto',detectedGender=null
 const old={...state.values},captures=new Map()
 const currentGender=()=>resolveGenderState(genderMode,detectedGender,Math.max(old.feminine||0,old.photoFeminine||0))
 function syncGenderUI(){
   const sel=$('#ph-gender')
   if(!sel)return
   const guess=resolveGenderState('auto',detectedGender,Math.max(old.feminine||0,old.photoFeminine||0))
   sel.options[0].textContent=!detectedGender?'自动匹配':guess.fallback?'自动 · 沿用当前基底':'自动 · '+(guess.isFemale?'女性':'男性')+'基底'

 }
 async function observe(angle,tilt){
   const key=angle+','+tilt
   if(captures.has(key))return captures.get(key)
   text('#ph-activity','对照当前模型')
   await tick();if(closing)return
   const image=measureView(old,angle,true,tilt)
   try{
     const detected=await detect(image)
     captures.set(key,detected)
     return detected
   }catch{return null}
   finally{image.width=0}
 }
 function strategy(){
   const real=valid().filter(v=>!v.synthetic).length
   return strategyFor(method,real,$('#ph-precise').checked)
 }
 const depthInputs=all('#ph-relief [data-basis]')
 const usesRelief=group=>depthSets[group].some(k=>Math.abs(old[k]||0)>.0001)
 const canChange=group=>enabled[group==='nose'?1:3]&&usesRelief(group)
 const depthChoice=()=>{
   const values=Object.fromEntries(Array.from(depthInputs,e=>[e.dataset.basis,canChange(e.dataset.basis)?+e.value/100:0]))
   return Object.values(values).some(Boolean)?values:undefined
 }
 function depthReadout(){
  const estimated=depthStart(old,depthChoice())
  for(const el of depthInputs){
    const k=el.dataset.basis,on=canChange(k)
    if(!loading)el.disabled=!on
    el.parentNode.style.setProperty('--pct',(on?el.value:0)+'%')
    text('#ph-read-'+k,on?el.value+'%':usesRelief(k)?'未启用':'已是通用深度')
    const label={bridge:'鼻梁',tip:'鼻尖',chinOut:'下巴',mentalPad:'颏垫',maxilla:'上颌'}
    const number=v=>Number(v||0).toFixed(2).replace(/^-0\.00$/,'0.00')
    const row=$('#ph-scope-'+k)
    row.textContent=on?depthSets[k].map(name=>label[name]+' '+number(old[name])+' → '+number(estimated[name])).join('　'):''
    row.hidden=!on
  }
  for(const el of all('.ph-relief-buttons button')){
    const v=el.dataset.photo.split(':')[1]
    const available=Array.from(depthInputs).filter(s=>canChange(s.dataset.basis))
    if(!loading)el.disabled=!available.length
    el.setAttribute('aria-pressed',String(available.length>0&&available.every(s=>s.value===v)))
  }
 }
 const blend=()=>compare?0:+$('#ph-strength').value/100
 const valid=()=>photos.filter(filled)
 let fused=null,auxiliary=null
 function discardFusion(){
   if(fused?.look)dropLook(fused.look)
   fused=null
 }
 function clearAux(){
   if(auxiliary?.image)auxiliary.image.width=0
   auxiliary=null
 }
 async function merge(){
   if(!solution||!photos[0]?.look||loading)return
   if(fused){
     discardFusion();verification=null;vm.invalidate();guidance();update();return
   }
   busy('准备多视角肤纹');vm.pause(true);showError()
   try{
    const status=async(a,b)=>{text('#ph-activity','融合肤纹 '+a+' / '+b);await tick()}
    await tick()
    if(closing)return
    const source=settings(mixFit(old,solution,1,enabled),1)
    const rec=await fuseViews(model,solution,stage,source,auxiliary,status,()=>closing)
    if(!rec||closing)return
    fused={count:rec.count,inferred:rec.inferred,look:adoptTexture(photos[0].look,rec.canvas)}
    verification=null
   }catch(e){showError('未能融合肤纹。'+e.message)}
   finally{
    busy()
    if(!closing){vm.invalidate();vm.pause(false);guidance();update();vm.schedule()}
   }
 }
 const showError=(s)=>{
  if(closing)return
  clearTimeout(errorTimer)
  $('#ph-error').hidden=!s
  text('#ph-error',s||'')
  if(s)errorTimer=setTimeout(()=>$('#ph-error').hidden=true,6900)
 }
 // Keep the fitted state, not just the pixels, for each exclusion stroke.
 // Re-solving the original photo here would discard a render refinement.
 const omitted=[]
 function updateSample(p){
   if(p!==photos[0]||!p?.plane||!p.parts)return
   const gState=currentGender()
   const {skin,brows,confidence,scalp}=readAppearance(p.plane,{isFemale:gState.isFemale})
   Object.assign(p.appearance,{skin,brows,confidence,scalp})
   const prior=p.look
   p.look=photoLook(model,p,stage.meshes.skin.userData.rig,gState.targetFeminine)
   if(prior&&prior.id!==state.look?.id)dropLook(prior)
 }
 function captureStroke(p){
   if(!solution||!p?.excluded)return
   const {head,...fit}=solution
   omitted.push({p,n:p.excluded.strokes.length,fit,verification:verification?{...verification,chosen:null}:null})
   if(omitted.length>48)omitted.shift()
 }
 function restoreStroke(p,all=false){
   const mask=p.excluded,n=all?1:mask.strokes.length
   let t=omitted.findLastIndex(q=>q.p===p&&q.n===n)
   if(all)mask.clear();else mask.back()
   if(t<0){omitted.length=0;return false}
   const [entry]=omitted.splice(t)
   updateSample(p)
   solution=entry.fit
   verification=entry.verification?{...entry.verification,chosen:solution}:null
   calibrateHead(solution);vm.invalidate()
   return true
 }
 const drawing=alignImage($('#ph-src'),showError,what=>{
  if(what==='head')return editHead()
  if(method===1&&!loading)method=0
  if(what==='exclude'&&!loading){
    captureStroke(photos[i]);return solve(false,true)
  }
  if(loading)return
  if(photos[i]?.profile&&!filled(photos[i])&&valid().length===solution?.before.length){guidance();update();return}
  solve()
 })
 // Use the same support probes whether or not the user visited an anatomy tab.
 const internalReady=stage.internals().then(()=>true,()=>false)
 const vm=preview(stage,$('#ph-model'),state,$('#ph-yaw'))
 // Keep the whole head in a narrow side-view preview. Quantitative
 // recapture keeps the exact original field of view and principal point.
 stage.fitProfile=true
 function measureView(...args){
   stage.fitProfile=false
   try{return vm.capture(...args)}finally{stage.fitProfile=true}
 }
 const observer=new ResizeObserver(()=>{drawing.resize();vm.schedule()})
 const exit=new Promise(resolve=>{
  root.addEventListener('close',()=>{
   closing=true;observer.disconnect();clearTimeout(errorTimer)
   for(let a of photos)if(a){
     a.image.width=0
     if(a.look?.id!==output?.look?.id)dropLook(a.look)
   }
   if(fused?.look?.id!==output?.look?.id)discardFusion()
   clearAux()
   photos=[];captures.clear();verification=null;stage.fitProfile=false;vm.dispose();root.remove();resolve(output)
  },{once:true})
 })
 function busy(status){
  loading=!!status
  root.classList.toggle('ph-busy',loading)
  $('#ph-spin').hidden=!loading
  text('#ph-activity',status||'')
  for(let el of all('button,input,select')){
   if(['cancel','close'].includes(el.dataset.photo))continue
   if(loading){
    if(!el.disabled){el.dataset.restore='1';el.disabled=true}
   }else if(el.dataset.restore){el.disabled=false;delete el.dataset.restore}
  }
 }
 function camera(){
   const p=photos[i]
   let pose=p?.pose
   let deg=p?.profile?(p.points.length>8&&p.points[1][0]<p.points[8][0]?-90:90):(pose?.yaw||0)
   let report=solution?.after?.[valid().indexOf(p)]
   if(report)deg=report.cam[4]/rad
   return deg
 }
 function guidance(){
  const p=photos[i]
  $('#ph-synthetic').hidden=!photos[0]
  if(button('estimates'))button('estimates').hidden=!photos[0]?.example
  text('#ph-kind',p?(p.synthetic?'推测 · ':'')+titles[i]+'照':'参考照片')
  const deg=Math.round(camera())
  text('#ph-angle',p?(deg?deg+'°':'正面'):'')
  const obs=valid()
  const complete=!!p&&filled(p)
  const side=obs.length>1
  const hint=$('#ph-tip')
  $('#ph-empty').hidden=!!p;$('#ph-idle').hidden=!!p
  $('#ph-points').hidden=!p;$('#ph-tools').hidden=!p;button('selectFace').hidden=!p?.file||p.fromVideo||p.synthetic||p.example
  button('lines').disabled=!complete
  button('marks').hidden=!!p?.profile
  button('estimateSide').hidden=!p?.profile||!!p.points.length&&!p.suggested
  button('estimateSide').querySelector('span').textContent=p?.suggested?'改为手动':'轮廓预标'
  button('undo').disabled=p?.profile?!p.points.length:!(Object.keys(p?.edits||{}).length+Object.keys(p?.headEdits||{}).length+Object.keys(p?.foreheadEdits||{}).length+Object.keys(p?.turnEdits||{}).length)
  button('undo').querySelector('span').textContent=p?.profile?'退一点':'还原标点'
  button('clear').hidden=!photos[0]
  button('zero').disabled=!solution
  active('marks',dots);active('lines',lines);active('specs',vm.visible.specs);active('hair',vm.visible.hair)
  depthReadout()
  $('#ph-distance').value=p?.distance||0
  $('#ph-distance').disabled=!p
  const step=p?.profile?p.points.length:0
  if(!p){
   hint.textContent='先选正面照，再按需补充斜侧照或正侧面照。右侧模型可拖动旋转。'
  }else if(sets[display.detail]&&!p.profile){
   hint.innerHTML='<b>'+sets[display.detail].name+'</b> · 拖动绿点校正，点击照片下方的居中按钮返回全脸。'
  }else if(display.fold&&solution?.spatial&&!p.profile&&!p.synthetic){
   hint.innerHTML='<strong class="ph-redmark">红线</strong>为模型转折估计，拖动红点校正。绿色为照片标点。'
  }else if(p.profile&&complete&&p.suggested){
   hint.textContent='轮廓预标了 10 点。请拖动校正，尤其是鼻根、外眼角、耳屏和下颌角。'+(p.synthetic?'此图来自生成视角。':'')
  }else if(p.profile&&!complete){
   hint.innerHTML='<b>标点 '+(step+1)+' / 10</b> 请点选「'+profileSteps[step]+'」。'+(step===8?'在耳孔前方的小突起处标记。':step===9?'在耳垂下方，下颌下缘向上转弯处标记。':'放大后拖动空白处可平移。')
  }else {
   const small=matchMedia('(max-width:855px)').matches
   hint.innerHTML=display.outline&&!lines?small?'绿色为可见标点，橙色为推估头形。拖动校正。':'绿色为可见标点，橙色为推估头形。拖动标点校正，点「叠线」看模型投影。':lines?'<span class="ph-key">照片</span><span class="ph-key ph-blue">模型投影</span> 拖动绿点可重新拟合。':
     (p.profile?'可拖动标点修正侧面轮廓。':'拖动绿点修正位置，滚轮或下方按钮可放大。')+'点「叠线」比较轮廓。'
  }
  let extra=''
  if(p&&!p.profile){
   const eyeDistance=Math.hypot(...p.points[468].slice(0,2).map((a,j)=>a-p.points[473][j]))
   if(Math.abs(p.pose.pitch)>15)extra='俯仰角较大，建议换成平视照片。'
   else if(eyeDistance<54)extra='双眼间的像素较少，建议换张更清楚的照片。'
   else if(p.expression.jawOpen>.28||p.expression.eyeBlinkLeft>.46||p.expression.eyeBlinkRight>.46)extra='检测到张口或闭眼，建议用静息照。'
  }
  text('#ph-hint',extra||(side?'多视角共享同一组脸型参数，可估计鼻尖、口唇和下巴的深度。':method===2?'标点对照会保留鼻尖、唇部和下巴的前突设置。':'单张正面照只能推测侧面。可补一张转头 25° 至 60° 的实拍照。'))
  $('#ph-hint').classList.toggle('ph-warning',!!extra)
  if(photos.some(a=>a?.synthetic)){
   text('#ph-hint','推测视图来自生成图，深度有不确定性。可删除或换成实拍斜侧照。')
   $('#ph-hint').classList.add('ph-warning')
  }
  let chips='',rows=''
  for(let [k,item]of photos.entries()){
   const chosen=i===k?'ph-chosen':''
   if(item)chips+=btn('view:'+k,'',titles[k],chosen)
   if(k===2&&!item&&!photos[1])continue
   const tag=k===0?'自动识别':k<3?'自动识别':'预标或手标'
   let line='<div class="ph-card '+(item?chosen:'')+'">'
   if(item){
    line+=btn('view:'+k,filled(item)?'circle-check':'circle-dot',titles[k]+(item.synthetic?' · 推测':'')+(item.profile&&!filled(item)?' · '+item.points.length+'/10':''),'ph-switch')
    line+=btn('pick:'+k,'refresh-cw','','square','替换'+titles[k]+'照')
    if(k)line+=btn('remove:'+k,'x','','square','移除'+titles[k]+'照')
   }else{
    line+='<button class="ph-switch ph-add" data-photo="pick:'+k+'" '+(k&&!photos[0]?'disabled':'')+'>'+icon('plus',16)+titles[k]+'照<small>'+tag+'</small></button>'
   }
   rows+=line+'</div>'
  }
  $('#ph-tabs').innerHTML=chips;$('#ph-tabs').hidden=photos.filter(Boolean).length<2
  $('#ph-views').innerHTML=rows
 }
 function calibrateHead(q,base=q?.fitBase||old){
  discardFusion()
  // Eye rims, tangents and the mesh guard edit the controls in place.
  // Replaying a head-only change must start from the same face every time.
  if(q.beforeHead){
    q.solution={...q.beforeHead.solution}
    q.vars=[...q.beforeHead.vars];q.changed=[...q.beforeHead.changed]
    q.after=q.beforeHead.after;q.volume=null;q.profileSilhouette=null
  }else q.beforeHead={solution:{...q.solution},vars:[...q.vars],changed:[...q.changed],after:q.after}
  shell??=headEngine(stage)
  const baseRest=shell.at(base,state.brushes)
  const imgs=valid()
  solveHead(model,shell,q,imgs,base,{enabled:enabled[5],prior:$('#ph-anatomy').checked,hairPrior:$('#ph-volumePrior').checked,asymmetry:$('#ph-bias').checked,brushes:state.brushes,rest:baseRest})
  const depth=method===0&&$('#ph-surface').checked&&$('#ph-gnm').checked&&!$('#ph-rimOnly').checked&&!depthChoice()
  q.volume=solveMultiViewVolume(stage,model,q,imgs,base,enabled,$('#ph-bias').checked,$('#ph-precise').checked,state.brushes,depth)
  q.changed=Object.keys(q.solution).filter(k=>getRegion(k)>=0&&Math.abs((old[k]||0)-q.solution[k])>.0008)
 }
 function adapt(q,base=q?.fitBase||old){
  if($('#ph-brow').checked&&photos[0]){
    for(const k of Object.keys(q.solution))if(/^brow(K|Thick|Density|Light|TailFine|Bend)/.test(k))q.solution[k]=base[k]||0
    browFit(stage,q,photos[0].appearance,base,{enabled,asymmetry:$('#ph-bias').checked})
  }
  calibrateHead(q,base)
  q.changed=Object.keys(q.solution).filter(k=>getRegion(k)>=0&&Math.abs((old[k]||0)-q.solution[k])>.0008)
  vm.invalidate()
 }
 async function editHead(){
  if(loading||!solution)return
  omitted.length=0
  compare=false;verification=null;busy('正在校正头形')
  try{
    await tick()
    if(closing)return
    calibrateHead(solution)
    vm.invalidate()
  }catch(e){showError(e.message)}
  finally{busy();if(!closing){guidance();update()}}
 }
 function settings(v,factor,signals){
  const base=photos[0],info=base?.appearance
  const fresh=solution&&base&&!compare&&factor>0
  const desired=fresh&&info?.hair>=0?info.hair:-2
  const style=hairChoice===-1?desired:hairChoice
  const flags={...state.flags,...vm.visible}
  let look=state.look,hairColor=state.hairColor,hairTint=state.hairTint||null
  if(!fresh)return {...state,values:v,flags:compare?state.flags:flags}
  v=applyGenderExtras({...v},old,solution.fitBase,factor,enabled)
  if(base.look&&$('#ph-skin').checked){
    look=fused?.look||base.look;v.photoColor=+factor.toFixed(3)
    v.monochrome=info.monochrome?factor:0
  }
  const st=(fused?.look||base.look)?.studio
  if(st&&$('#ph-light')?.checked){
    const quality=(fused?.look?.r2??base.look?.r2??.2)
    const trust=Math.max(0, Math.min(.78,(quality-.055)*1.36))
    for(const k of ['lightAngle','lightHeight','gain','warmth','exposure','flush','gloss']){
      if(Number.isFinite(st[k])){
        const b0=old[k]??defaultControls[k]
        v[k]=+(b0+factor*trust*(st[k]-b0)).toFixed(k.startsWith('light')?0:3)
      }
    }
  }
  if(info?.hasSpecs){
    v.frameDepth=-.22*factor;v.frameSize=-.32*factor;v.frameRise=-.56*factor
    v.noRim=(info.metrics?.specs<.045?.56:.08)*factor
  }
  if(style>=0){
    for(let k of hairKeys)v[k]=hairStyles[style][1][k]??defaultControls[k]
    if(hairChoice===-1){
     const savedBang=v.fringeDrop
     Object.assign(v,info.match)
     remainingVolume(v,info,style,solution.head,hairStyles[style][1])
     if(info.match.fringeDrop!=null)v.fringeDrop=Math.max(-1,Math.min(1,savedBang+info.match.fringeDrop))
     applyLocks(v,base,style,hairStyles[style][1],{
       forehead:$('#ph-forelock-fit').checked,ears:$('#ph-ear-fit').checked,volume:$('#ph-loft-fit').checked
     },signals)
     if(Number.isFinite(info.hairShine))v.hairShine=+((v.hairShine||1)*.45+info.hairShine*.55).toFixed(2)
     const [r,g,b]=info.pigment
     if(info.scalp?.state==='sparse'){hairColor=4;hairTint=null}
     else{
       if(r&&g&&b)hairColor=(r+g+b)/3>138?4:r>101?3:r>62&&r>b+17?1:b>r+5?2:0
       hairTint=info.hairTint||null
     }
    }else hairTint=null
  }
  return {values:v,flags,hairColor,hairTint,look,character:blendWarp(solution.volume,factor),combs:style>=0?[]:state.combs}
 }
 async function groom(){
  if(closing)return
  const c=settings(solution?mixFit(old,solution,blend(),enabled):old,blend()).values
  if(stage.hair.kind!==(c.cutStyle||0)||stage.waitHair){
    vm.pause(true)
    try{await stage.useHair(c.cutStyle)}finally{vm.invalidate();vm.pause(false)}
  }
 }
 async function verify(){
  if(loading||!solution||!candidate)return
  omitted.length=0
  showError();busy('正在复测正面');vm.pause(true)
  try{
   // For a visible turn, re-observe both versions at the same camera
   // orientation. A 2D similarity transform alone cannot remove yaw.
   const pose=photos[0].pose,cam=solution.post[0]
   const match=Math.abs(pose.yaw)>8||Math.abs(pose.pitch)>11
   const yaw=match?Math.round(cam[4]/rad):0
   const pitch=match?Math.round(cam[5]/rad):0
   let baseline=captures.get(yaw+','+pitch)
   if(!baseline){
     const kind=stage.hair.kind
     if(kind!==(old.cutStyle||0))await stage.useHair(old.cutStyle)
     try{baseline=await observe(yaw,pitch)}finally{if(!closing&&kind!==stage.hair.kind)await stage.useHair(kind)}
   }
   if(!baseline||closing)throw Error('当前原型无法稳定定位，可在正面、睁眼的状态下重试')
   const capture=async(c,round)=>{
    text('#ph-activity',round===1?'实测模型标点':round===2?'核对二次拟合':'按部位复核调整幅度')
    await tick();if(closing)throw Error('')
    const image=measureView(settings(c,blend()).values,yaw,false,pitch)
    try{return await detect(image)}finally{image.width=0}
   }
   const q=await checkFit({model,first:solution,current:candidate,old,baseline,amount:blend(),capture,adapt,
    views:valid(),settings:{...strategy(),start:'current',enabled,depth:depthChoice(),rimOnly:$('#ph-rimOnly').checked,asymmetry:$('#ph-bias').checked}})
   if(closing)return
   verification={...q,yaw,pitch};solution=q.chosen
   if(!solution.head||solution.head.snapshot!==solution.post)calibrateHead(solution)
   if(__FORMA_TEST__)console.debug("render validation",JSON.stringify(q.attempts.map(a=>a.map(x=>+x.toFixed(3)))))
  }catch(e){showError(e.message)}
  finally{
   busy()
   if(!closing){
    vm.pause(false);vm.invalidate();guidance();update();vm.schedule()
    $('#ph-stats .ph-verification')?.scrollIntoView({block:'nearest'})
   }
  }
 }
 function currentFusion(){
  return !!solution&&!!photos[0]?.look&&valid().length>=2&&!compare&&blend()>0&&$('#ph-skin').checked
 }
 function update(){
  active('zero',compare)
  syncSide(root,solution,photos[i],method,display,loading,enabled)
  const r=blend()
  candidate=solution?mixFit(old,solution,r,enabled):old
  const locks={}
  assembled=settings(candidate,r,locks)
  showLocks(root,locks,assembled.values,labels)
  vm.set(assembled,!!photos[0])
  $('#ph-look').hidden=!photos[0]
  $('#ph-reference').hidden=!photos[0]||!available()
  const guide=photos[i]?.gnmGuide
  const surface=solution?.surfaceDepth
  $('#ph-surface').disabled=loading||!$('#ph-gnm').checked||!$('#ph-precise').checked||method!==0
  if(!guide)display.reference=false
  button('reference').hidden=!guide
  active('reference',display.reference)
  button('reference').querySelector('span').textContent=display.reference?'返回编辑':'查看点位'
  text('#ph-gnm-state',!$('#ph-gnm').checked?'使用基础标点拟合':
    evidence?.manual?'已优先采用手动标点和排除区域':
    evidence?.unavailable?'辅助模型未加载，已使用基础标点':
    evidence?.weak?'参考点不够稳定，已使用基础标点':
    !guide?'此视角使用基础标点':
    display.reference?'青绿为较稳定的参考点，橙色表示不确定性较高。点「返回编辑」可手动校正。':
    guide.count+' 个辅助点'+(evidence?.count>1?' · '+evidence.count+' 个视角共用头形':' · 本地计算')+
    (surface?' · 深度参考已启用':''))
  const lInfo=$('#ph-lightInfo'),st=(fused?.look||photos[0]?.look)?.studio
  if(lInfo){
    const notes=[]
    if(solution&&!compare&&r>0&&solution.meshGuard){
      const guard=solution.meshGuard
      if(guard.lidScale<.97)notes.push('已减弱眉眼挤压，请复核眨眼')
      if(guard.ctrlScale<.97)notes.push('造型调整保留 '+Math.round(guard.ctrlScale*100)+'%，请复核轮廓')
      else if(guard.warpScale<.97)notes.push('已减弱局部形变，请复核轮廓')
    }
    if(solution&&!compare&&r>0&&st&&$('#ph-light')?.checked)notes.push('估计主光  '+(st.lightAngle>0?'+':'')+st.lightAngle+'°，仰角 '+st.lightHeight+'°')
    if(solution?.profileSilhouette&&r===1&&!compare)notes.push('侧面轮廓已参与拟合')
    if(photos[0]?.appearance?.sideHairPromoted!=null&&hairChoice===-1&&!compare&&r>0)notes.push('已参考侧面发型')
    lInfo.hidden=!notes.length;lInfo.textContent=notes.join(' · ')
  }
  $('#ph-fusion').hidden=!currentFusion()
  if($('#ph-fusion').hidden)text('#ph-textureInfo','')
  if(!$('#ph-fusion').hidden){
   button('fuse').querySelector('span').textContent=fused?'恢复单图肤纹':'融合多视角肤纹'
   text('#ph-textureInfo',fused?'已融合 '+fused.count+' 幅影像，含 '+fused.inferred+' 幅推测图。形状保持不变。':
     (auxiliary?'附加正面图仅参与肤纹。':'')+'将可见皮肤映射到同一张贴图。请使用同一人的不同角度。')
  }
  const picks=$('#ph-choices'),ranks=photos[0]?.appearance?.ranked
  picks.hidden=!ranks?.length
  const message=hairChoice===-1?hairGuidance(photos[0]?.appearance):''
  $('#ph-hair-guidance').hidden=!message
  text('#ph-hair-guidance',message)
  if(ranks?.length){
   const selected=hairChoice===-1?photos[0].appearance.hair:hairChoice
   const key=ranks.map(o=>o.id).join(',')+'/'+selected
   if(picks.dataset.key!==key){
    picks.dataset.key=key
    picks.innerHTML=ranks.map(({id})=>btn('style:'+id,'',hairStyles[id][0],id===selected?'ph-on':'')).join('')
   }
  }
  const changes=solution?.changed.filter(k=>Math.abs((candidate[k]||0)-(old[k]||0))>.00049)||[]
  const current=solution&&r>0&&(!!changes.length||!!photos[0]?.look)
  button('apply').disabled=!current||photos.some(p=>p&&!filled(p))
  button('download').disabled=button('apply').disabled
  text('#ph-mode',current?'拟合预览':'当前模型')
  const strength=$('#ph-strength').value+'%'
  text('#ph-current',strength)
  $('#ph-meter').style.setProperty('--pct',strength)
  const stats=$('#ph-stats')
  const a=valid().indexOf(photos[i])
  stats.hidden=!solution||a<0
  if(!solution||a<0){drawing.show(null,dots,lines,display);headPanel(root,null);return}
  const warp=compare?null:assembled.character
  const out=inspect(model,solution,assembled.values,r,warp)[a],start=solution.before[a]
  display.strength=r
  out.head=solution.head?headPlot(solution.head,a,r,warp):null
  if(a===0&&verification?.aligned){
    out.xy=compare?verification.aligned.original:verification.aligned.final
    out.measured=true
  }
  const label=$('#ph-tip .ph-blue')
  if(lines&&label)label.textContent=out.measured?'渲染标点与头形投影':'模型投影'
  drawSection(root,display,out)
  drawing.show(out,dots,lines,display)
  headPanel(root,out.head,photos[i],display)
  changes.sort((a,b)=>Math.abs(candidate[b]-(old[b]||0))-Math.abs(candidate[a]-(old[a]||0)))
  let open=stats.querySelector('#ph-adjustments')?.open||false
  const expanded=stats.querySelector('#ph-projection')?.open||false
  const check=!!current&&a===0&&!photos.some(p=>p&&!filled(p))
  const geometryInfo='<div class="ph-row"><h3>标点投影偏差</h3><span class="ph-res">'+progress(start)+' → <b>'+progress(out)+'</b> px</span></div>'+
   '<p class="ph-tip">当前视角 '+out.count+' 个面部标志点的平均距离，按 '+photos[i].w+' × '+photos[i].h+' 图像估算。头形外缘单独统计。</p>'+
   (check&&verification?'<p class="ph-tip">这里使用参数化几何和拟合相机估算。上表单独检测真实渲染，二者可能有差异。</p>':'')
  stats.innerHTML=(check&&verification?
   checkTable(verification)+'<details id="ph-projection" '+(expanded?'open':'')+'><summary>查看几何投影估计</summary>'+geometryInfo+'</details>':
   geometryInfo+(check?btn('verify','scan-search','复测正面','secondary full ph-retest','用实际三维渲染再检测一次。单张近正面照、强度 100% 时还会尝试二次拟合。'):''))+
   chart(solution,solution.views[a],out,stats.querySelector('#ph-check')?.open||display.detail>=0,display.detail,r===1)+
   (changes.length?'<details id="ph-adjustments" '+(open?'open':'')+'><summary>查看 '+changes.length+' 项参数变化</summary><div class="ph-values">'+changes.map(k=>{
     const bias=k.endsWith('Bias'),key=k.replace(/Bias$/,'')
     return '<div><span>'+(labels[key]||key)+(bias?'侧差':'')+'</span><small>'+val(key,old[k]||0)+' → '+val(key,candidate[k])+'</small></div>'
   }).join('')+'</div></details>':'<p class="ph-tip">当前没有需要应用的更改。</p>')
 }
 function select(k,align=true){
  display.brush=false;display.detail=-1;i=k;drawing.choose(photos[k])
  if(align)vm.look(camera())
  guidance();update()
 }
 async function solve(reset=false,stroke=false){
  if(loading||closing)return
  if(!stroke)omitted.length=0
  if(!photos[0]){solution=null;select(0);return}
  showError();compare=false;verification=null
  guidance()
  busy('正在拟合面部与头形')
  try{
   await tick();if(closing)return
   if(stroke)updateSample(photos[i])
   const supported=await internalReady
   if(closing)return
   if(!supported)showError('解剖图谱未加载，本次只检查皮肤网格。')
   const validImages=valid()
   for(let p of validImages){
     if(p.parts!==undefined)continue
     text('#ph-activity','分离头发、皮肤和遮挡')
     try{
       p.parts=await segment(p.image)
       if(closing)return
       p.rgba=p.image.getContext('2d',{willReadFrequently:true}).getImageData(0,0,p.w,p.h).data
     }catch{p.parts=null;showError('部分视角分区不可用，已保留可校正的估计轮廓')}
   }
   if($('#ph-gnm').checked&&available())text('#ph-activity','校准头部形状与表情')
   evidence=await enrich(validImages,$('#ph-gnm').checked)
   if(closing)return
   if(reset&&photos[0].plane){
     detectedGender=estimatePhotoGender(model,photos[0])
     syncGenderUI()
   }
   text('#ph-activity','拟合五官与全头轮廓')
   const gState=currentGender(),fitBase=genderAdjustedBase(old,gState,enabled)
   const options=strategy()
   if(options.learned===true&&validImages.length===1&&photos[0].gnmGuide){
     const strength=photos[0].gnmGuide.confidence
     options.editGain+=Math.max(0,.81-options.editGain)*strength
   }
   performance.mark('forma:solve');solution=fitSet(model,validImages,fitBase,{...options,start:'current',depth:depthChoice(),rimOnly:$('#ph-rimOnly').checked,asymmetry:$('#ph-bias').checked,regions:[...enabled.slice(0,4),true]})
   solution.fitBase=fitBase;solution.genderState=gState
   if(reset&&photos[0]?.plane){
     photos[0].appearance=refineHairWithSideViews(readAppearance(photos[0].plane,{isFemale:gState.isFemale}),validImages,gState.isFemale)
     const style=photos[0].appearance.hair
     if(photos[0].appearance.sideHairPromoted!=null){
       // The measurements are unchanged, but crown and length offsets
       // must use the newly selected cut as their neutral reference.
       photos[0].appearance.match=readAppearance(photos[0].plane,{isFemale:gState.isFemale,cut:style}).match
     }
     // Apply only through the automatic matching branch. A manual style
     // always starts with its own combing, including exposed ears.
     const input=photos[0],info=input.appearance
     if(style>=0&&!input.synthetic&&!input.excluded?.pixels){
       const match=info.ranked?.find(p=>p.id===style)
       const locks=fitEarLocks(info.metrics?.earWindows,input.pose,style,
          hairStyles[style][1],match?.rawScore??0)
       if(locks)Object.assign(info.match,locks)
     }
     const sc=photos[0].appearance.scalp?.state
     $('#ph-style').options[0].textContent=(sc==='sparse'&&!gState.isFemale)?'自动 · 稀疏短发':style>=0?'自动 · '+hairStyles[style][0]:sc==='bare'?'自动 · 露出头皮':'自动 · 保留原发型'
   }
   performance.mark('forma:fit');adapt(solution,fitBase);performance.mark('forma:brows')
   if(reset&&photos[0]?.plane&&photos[0]?.appearance){
     const skinRig=stage.meshes.skin.userData.rig
     const cfg=safeShape(solution.volume?{...solution.solution,character:solution.volume}:solution.solution)
     stage.supportKey=null
     stage.field.solve(cfg)
     skinRig.bind(stage.field,cfg,state.brushes)
     const prevLook=photos[0].look
     const nextLook=photoLook(model,photos[0],skinRig,gState.targetFeminine,solution.post?.[0]||null)
     if(nextLook){photos[0].look=nextLook;if(prevLook&&prevLook.id!==state.look?.id)dropLook(prevLook)}
   }
   await groom()
   if(startTime){
     performance.mark('forma:result')
     const elapsed=(performance.now()-startTime)/1000
     text('#ph-timing','求参 '+elapsed.toFixed(1)+' 秒')
     $('#ph-timing').dataset.ms=Math.round(elapsed*1000)
     $('#ph-timing').title='从读取照片到求出参数，不含三维绘制'
     startTime=0
   }
   if(!solution.after.every(t=>Number.isFinite(t.averages[4])))throw Error('标点间距异常，请检查标点。')
   if(reset){
    // Batch import can populate two obliques without ever focusing
    // either one. Cache a separate viewport transform for every camera.
    for(const [index,photo] of validImages.entries()){
      if(photo.profile)continue
      const {cam,mag}=solution.after[index]
      photo.frame={mag:mag*Math.exp(cam[2]),yaw:cam[4]}
    }
    if(validImages.includes(photos[i]))drawing.frame()
    vm.look(camera())
   }
  }catch(e){
   solution=null
   const restored=stroke&&restoreStroke(photos[i])
   showError(e.message+(restored?' 已还原上一笔。':''))
  }
  finally{
   busy()
   if(!closing){guidance();update()}
  }
 }
 function status(value=''){
  $('#ph-batch-status').hidden=!value
  text('#ph-batch-status',value)
 }
 function addSides(group){
  let used=0
  for(const p of group.sides){
    // Prefer a real oblique over a generated one on the same side.
    const k=[1,2].find(j=>photos[j]&&p.pose.yaw*photos[j].pose.yaw>0)
    let slot=k??[1,2].find(j=>!photos[j])??[1,2].find(j=>photos[j].synthetic)
    if(!slot||(p.synthetic&&photos[slot]&&!photos[slot].synthetic)){
     p.image.width=0;continue
    }
    remove(slot)
    photos[slot]=p;used++
  }
  let added=false
  if(group.aux){clearAux();auxiliary=group.aux}
  else if(group.sides.some(p=>p.synthetic)||group.profile?.synthetic)clearAux()
  if(group.profile){
    if(!photos[3]||photos[3].synthetic&&!Object.keys(photos[3].edits||{}).length){
     remove(3);photos[3]=group.profile;added=true;used++
    }else group.profile.image.width=0
  }
  const n=used+(group.front?1:0)
  status(n?(group.fromVideo?'从转头视频抽检 '+group.total+' 帧，采用 '+n+' 个视角。'+(n>1&&group.front?'可用同段视频估计相对尺度。':group.front&&n===1?'未找到清晰侧面，按单图拟合。':''):'共检查 '+group.total+' 幅，采用 '+n+' 幅。')+(group.sides.some(p=>p.synthetic)||group.profile?.synthetic?'推测侧照已降低权重。':'')+(added?'已预标正侧照，请点正侧面复核。':''):'保留已有侧照。可在移除相同方向的照片后重选。')
 }
 async function batch(files,mode='batch'){
  if(closing||loading||!files.length)return
  const synthetic=mode==='synthetic'||mode==='grid'
  if(synthetic&&!photos[0])return showError('推测视图需要先放入原始正面照片。')
  showError();vm.pause(true);busy('检查多个视角')
  let group
  const start=performance.now()
  try{
   model=await(cached??=basis().catch(e=>{cached=null;throw e}))
   group=await sortViews(model,files,{select:chooseFace,synthetic,grid:mode==='grid',hasFront:!!photos[0],closed:()=>closing,
    status:(a,b)=>text('#ph-activity','定位视角 '+a+' / '+b)})
  }catch(e){showError(e.message)}
  finally{busy();if(!group)vm.pause(false)}
  if(!group||closing)return
  group.start=start
  if(group.front)return load(group.front.file||files[0],0,group)
  startTime=start
  addSides(group)
  display.detail=-1;i=0;drawing.choose(photos[0]);dots=true
  try{await solve(true)}finally{vm.pause(false)}
 }
 async function load(file,j,group=null,example=false,force=false){
   if(!file||closing||loading)return
   performance.clearMarks('forma:select');performance.mark('forma:select');startTime=group?.start??performance.now();showError();vm.pause(true);busy(j===3?'读取侧面照':'定位面部标志点')
   let p=null
   try{
    for(const step of ['image','detect','segment','read','color','solve','fit','brows','result'])performance.clearMarks('forma:'+step)
    await tick()
    if(closing)return
    let [image,m]=await Promise.all([group?.front?.image??photoCanvas(file),cached??=(basis().catch(e=>{cached=null;throw e}))])
    model=m;performance.mark('forma:image')
    if(j===3){p={image,profile:true,w:image.width,h:image.height,points:[]}}
    else{
     const d=group?.front??(example?await detect(image):await portrait(image,chooseFace,force))
     if(d.image&&d.image!==image){image.width=0;image=d.image}
     performance.mark('forma:detect')
     const pose=headPose(model,d),angle=Math.abs(pose.yaw)
     if(!j&&angle>19)throw Error('这张照片偏侧。请先用一张正面照，之后把这张加到斜侧视角。')
     if(j&&angle<18)throw Error('斜侧照的转头角度偏小，请换一张能看出鼻部轮廓的照片。')
     if(j&&Math.abs(pose.rough)>77)throw Error('接近正侧面。请通过「正侧面照」手动标点。')
     p={...d,image,pose,example,file:group?d.file:file,original:structuredClone(d.points)}
     if(!j){
       text('#ph-activity','匹配发型与肤色')
       let parts
       try{parts=await segment(image)}catch{showError('发型分区暂不可用，保留所选造型')}
       if(closing)return
       performance.mark('forma:segment');p.parts=parts||null;p.plane=imagePlane(p,parts)
       p.appearance=readAppearance(p.plane)
       detectedGender=estimatePhotoGender(model,p)
       syncGenderUI()
       const gState=currentGender()
       p.appearance=readAppearance(p.plane,{isFemale:gState.isFemale})
       performance.mark('forma:read');p.look=photoLook(model,p,stage.meshes.skin.userData.rig,gState.targetFeminine)
       performance.mark('forma:color');vm.visible.specs=parts?p.appearance.hasSpecs:state.flags.specs
       vm.visible.hair=parts?p.appearance.hasHair:state.flags.hair
       hairChoice=parts?-1:-2
       $('#ph-style').value=hairChoice
       const style=p.appearance.hair,sc=p.appearance.scalp?.state
       $('#ph-style').options[0].textContent=(sc==='sparse'&&!gState.isFemale)?'自动 · 稀疏短发':style>=0?'自动 · '+hairStyles[style][0]:sc==='bare'?'自动 · 露出头皮':'自动 · 保留原发型'
     }
    }
   }catch(e){group?.dispose();p=null;showError(e.message)}
   finally{busy();if(!p)vm.pause(false)}
   if(closing||!p)return
   omitted.length=0
   if(photos[j]){photos[j].image.width=0;dropLook(photos[j].look)}
   status()
   if(!j)clearAux()
   if(!j)for(const slot of [1,2,3])if(group||example||photos[slot]?.synthetic||photos[slot]?.fromVideo||photos[0]?.example||photos[0]?.file!==p.file)remove(slot)
   display.brush=false;display.detail=-1;photos[j]=p;dots=display.outline=true;i=j;drawing.choose(p)
   if(group)addSides(group)
   try{await solve(true)}finally{vm.pause(false)}
 }
 function remove(j){
  discardFusion();if(!j)clearAux()
  omitted.length=0
  if(photos[j]){photos[j].image.width=0;dropLook(photos[j].look)}
  photos[j]=null
  if(!j||j===i)i=0
 }
 function pick(j){target=j;$('#ph-file').click()}
 function receive(files,dest){
  const list=Array.from(files)
  if(list.length>1||list.some(isVideoFile)||typeof dest==='string')return batch(list,typeof dest==='string'?dest:'batch')
  return load(list[0],dest)
 }
 $('#ph-file').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';receive(files,target)}
 $('#ph-distance').onchange=e=>{if(photos[i]){photos[i].distance=+e.target.value;solve()}}
 $('#ph-strength').oninput=()=>{omitted.length=0;compare=false;verification=null;update();groom().catch(e=>showError(e.message))}
 $('#ph-skin').onchange=()=>{omitted.length=0;verification=null;update()}
 if($('#ph-light'))$('#ph-light').onchange=()=>{omitted.length=0;verification=null;update()}
 if($('#ph-gender'))$('#ph-gender').onchange=e=>{omitted.length=0;verification=null;discardFusion();genderMode=e.target.value;solve(true)}
 $('#ph-gnm').onchange=()=>{display.reference=false;discardFusion();solve(true)}
 $('#ph-brow').onchange=()=>solve()
 for(const k of ['#ph-forelock-fit','#ph-ear-fit','#ph-loft-fit'])$(k).onchange=()=>{
   compare=false;verification=null
   vm.visible.hair=true
   update()
 }
 $('#ph-style').onchange=async e=>{
   omitted.length=0;compare=false;verification=null;hairChoice=+e.target.value;vm.visible.hair=true
   busy('梳理发束')
   try{await groom()}catch(e){showError(e.message)}finally{busy();guidance();update()}
 }
 $('#ph-anatomy').onchange=async()=>{
  $('#ph-volumePrior').disabled=!$('#ph-anatomy').checked
  await editHead()
 }
 $('#ph-volumePrior').onchange=editHead
 $('#ph-precise').onchange=()=>solve()
 $('#ph-surface').onchange=()=>{discardFusion();solve(true)}
 $('#ph-bias').onchange=()=>solve()
 $('#ph-rimOnly').onchange=()=>solve()
 for(const el of depthInputs){
   el.oninput=depthReadout
   el.onchange=()=>{depthReadout();solve()}
 }
 $('#ph-omitSize').oninput=e=>{display.radius=+e.target.value}
 for(let el of all('.ph-reg'))el.onchange=()=>{
  omitted.length=0;enabled[+el.dataset.id]=el.checked;compare=false;verification=null
  if(el.dataset.id==='4')update()
  else solve()
 }
 root.onpaste=e=>{
  if(e.clipboardData.files.length){e.preventDefault();receive(e.clipboardData.files,i)}
 }
 root.ondragover=e=>{e.preventDefault();if(!loading)$('#ph-inp').classList.add('ph-over')}
 root.ondragleave=e=>{if(!root.contains(e.relatedTarget))$('#ph-inp').classList.remove('ph-over')}
 root.ondrop=e=>{
  e.stopPropagation();e.preventDefault();$('#ph-inp').classList.remove('ph-over')
  const n=e.target.closest('[data-photo^="pick:"]')
  receive(e.dataTransfer.files,n&&!n.disabled?+n.dataset.photo.split(':')[1]:i)
 }
 root.onclick=async e=>{
  const b=e.target.closest('[data-photo]')
  if(!b||b.disabled)return
  const [a,k]=b.dataset.photo.split(':'),j=+k
  if(a==='close'||a==='cancel'){root.close();return}
  if(a==='apply'){output=assembled;root.close();return}
  if(a==='download'){
    busy('导出三维网格')
    try{
      await groom();if(closing)return
      vm.flush()
      await outputModel(stage)
    }catch(err){showError(err.message)}
    finally{busy();if(display.bare)vm.present()}
    return
  }
  if(loading)return
  function focusPart(n){
    if(!photos[i]||photos[i].profile)return
    display.detail=sets[n]?n:-1
    display.brush=false;display.mask=false
    dots=true;lines=n>=0;display.outline=true
    compare=false
    guidance();update()
    drawing.focus(sets[n]?.points)
  }
  switch(a){
   case 'method':
     if(method===j)return
     method=j
     if(method===2)display.fold=false
     await solve();break
   case 'angle':vm.look(j);break
   case 'fold':
     display.fold=!display.fold
     if(display.fold){display.detail=-1;display.brush=false;compare=false}
     guidance();update();break
   case 'slice':display.slice=j;update();break
   case 'releaseFold':
     if(photos[i]){photos[i].turnEdits={};await solve()}
     break
   case 'relief':
     for(const el of depthInputs)el.value=String(j)
     depthReadout();await solve();break
   case 'local':focusPart(j);break
   case 'localClear':drawing.clearPoints(sets[display.detail]?.points);break
   case 'selectFace':
     if(photos[i]?.file)await load(photos[i].file,i,null,false,true)
     break
   case 'omit':
     if(display.detail>=0)focusPart(-1)
     display.brush=!display.brush;display.mask=true;display.outline=true
     if(display.brush)compare=false
     guidance();update();break
   case 'omitUndo':case 'omitClear':{
     const m=photos[i]?.excluded
     if(!m?.strokes.length)break
     if(restoreStroke(photos[i],a==='omitClear')){guidance();update()}
     else await solve(false,true)
     break
   }
   case 'mask':
     display.brush=false;display.mask=!display.mask;update();break
   case 'bare':
     display.bare=!display.bare;vm.bare(display.bare);update();break
   case 'outline':
     if(display.detail>=0){focusPart(-1);break}
     display.outline=!display.outline;guidance();update();break
   case 'clearHead':
     if(photos[i]){photos[i].headEdits={};photos[i].foreheadEdits={};await editHead()}
     break
   case 'example':await load(new File([await asset('example.jpg')],'example.jpg',{type:'image/jpeg'}),0,null,true);break
   case 'style':$('#ph-style').value=j;await $('#ph-style').onchange({target:$('#ph-style')});break
   case 'batch':case 'synthetic':case 'grid':pick(a);break
   case 'estimates':{
    if(!photos[0]?.example)return
    const files=await Promise.all(['side-a.jpg','side-b.jpg'].map(async name=>new File([await asset(name)],name,{type:'image/jpeg'})))
    await batch(files,'batch')
    break
   }
   case 'front':pick(0);break
   case 'fuse':await merge();break
   case 'verify':await verify();break
   case 'pick':pick(j);break
   case 'view':select(j);break
   case 'remove':status();remove(j);solution=null;select(i);await solve(true);break
   case 'clear':detectedGender=null;genderMode='auto';if($('#ph-gender'))$('#ph-gender').value='auto';syncGenderUI();display.bare=display.mask=false;display.outline=true;vm.bare(false);status();photos.forEach((p,k)=>remove(k));solution=null;compare=lines=false;vm.visible.hair=state.flags.hair;vm.visible.specs=state.flags.specs;await groom();select(0);break
   case 'minus':drawing.zoom(.69);break
   case 'plus':drawing.zoom(1.45);break
   case 'reset':if(display.detail>=0)focusPart(-1);else drawing.zoom(0);break
   case 'estimateSide':{
    const p=photos[i]
    if(!p?.profile)break
    if(p.suggested){
     p.suggested=false;p.points=[];p.edits={};p.headEdits={};p.foreheadEdits={};p.turnEdits={}
    }else{
     busy('寻找侧面轮廓')
     try{
      const pick=await profileImage(p.image,p.synthetic)
      if(closing)return
      if(!pick){showError('侧面轮廓不够明确。请按提示依次点选 10 个位置。');break}
      Object.assign(p,pick)
     }catch{showError('没有找到可靠的侧面轮廓，可继续手动点选。');break}
     finally{busy()}
    }
    drawing.choose(p)
    await solve(true)
    break
   }
   case 'undo':drawing.undo();break
   case 'reference':display.reference=!display.reference;display.brush=false;guidance();update();break
   case 'marks':display.reference=false;if(display.detail>=0){focusPart(-1);break}dots=!dots;if(!dots)lines=false;display.outline=dots;guidance();update();break
   case 'lines':display.reference=false;lines=!lines;dots=true;display.outline=true;guidance();update();break
   case 'zero':compare=!compare;await groom();update();break
   case 'specs':case 'hair':omitted.length=0;if(display.bare){display.bare=false;vm.bare(false)}vm.visible[a]=!vm.visible[a];active(a,vm.visible[a]);verification=null;update();vm.present();break
   case 'align':vm.look(camera());break
   case 'larger':vm.resize(1.23);break
   case 'smaller':vm.resize(1/1.23);break
  }
 }
 if(__FORMA_TEST__)root.previewFile=()=>{
   if(!solution||!assembled?.look)throw Error('Missing fitted state')
   const view={...state,...assembled}
   return {format:'forma/1',settings:stripPrivate(view),pigment:packLook(view.look),atlas:packAtlas(view.look.id)}
 }
 root.showModal()
 // Begin compiling the landmark model while the user selects a file. No
 // face image is loaded here and only the one detector is initialized.
 prepareDetector().catch(()=>{})
 if(!cached){cached=basis().catch(e=>{cached=null;throw e});cached.catch(()=>{})}
 select(0);observer.observe($('#ph-src'));observer.observe($('#ph-model'))
 if(dropped)receive(Array.isArray(dropped)?dropped:[dropped],0)
 return exit
}
