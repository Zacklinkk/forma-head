import {run}from './driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const use=path=>JSON.parse(fs.readFileSync(path))
const p1=use('source/artist/user.json'),p2=use('source/artist/user2.json')
await run(process.env.SITE||'site/dist',async(page,ctx,errors)=>{
 page.setDefaultTimeout(170000)
 await page.waitForFunction(()=>window.formaReady)
 const result=await page.evaluate(async({p1,p2})=>{
  let l=window.lab,s=l.stage,act=k=>l.press(null,k)
  const eq=(x,b,msg='')=>{if(Math.abs(x-b)>1e-6||!Number.isFinite(x))throw Error(msg+' '+x+' vs '+b)}
  const txt=k=>document.getElementById('param-'+k)?.value
  const measure=()=>s.section
  l.get().flags.live=false
  l.lock(true)
  const r=s.renderer,original=r.render
  const render=()=>{l.lock(false);l.render(performance.now(),true);l.lock(true)}
  const save=structuredClone(l.get())
  r.render=()=>{}
  let verify=[]
  for(let [tag,p]of [[1,p1],[2,p2]]){
   await act('basis:'+tag)
   for(let [k,v]of Object.entries(p.settings.values))eq(l.get().values[k],v,'preset '+k)
   l.restore(p)
   l.get().flags.live=false
   for(let [k,v]of Object.entries(p.settings.values))eq(l.get().values[k],v,'restore '+k)
   verify.push(Object.keys(p.settings.values).length)
  }
  await act('basis:3');await act('page:1');await act('side:1')
  l.markDirty();render()
  const read=()=>s.meshes.skin.userData.rig.pos
  const before=read().slice()
  for(let [k,z]of Object.entries({innerEyeX:.49,innerEyeY:.68,outerEyeX:-.38,slant:.71,upperLid:.42,lowerLid:-.32}))l.param(k,z)
  render()
  const after=read()
  let right=0,left=0
  for(let j=0;j<before.length;j+=3){
   if(Math.abs(before[j+1])>12||before[j+2]<3||Math.abs(before[j])<15||Math.abs(before[j])>48)continue
   let d=Math.hypot(...before.subarray(j,j+3).map((v,k)=>v-after[j+k]))
   if(before[j]<0)right=Math.max(d,right);else left=Math.max(d,left)
  }
  if(left<.2||right>.002)throw Error('Cross-side delta '+left+'/'+right)
  const edited=structuredClone(l.get());await act('side:-1')
  eq(+txt('innerEyeX'),0,'opposite medial');eq(+txt('slant'),p2.settings.values.slant,'opposite lateral')
  await act('basis:3');l.restore({format:'forma/1',settings:edited});eq(+txt('innerEyeX'),.49,'roundtrip')
  await act('basis:3');await act('tool:pinch');await act('page:1');render()
  const handles=Array.from(document.querySelectorAll('[data-point]')).filter(el=>!el.hidden).map(el=>el.dataset.point)
  if(!handles.includes('innerEyeX')||!handles.includes('slant')&&!handles.includes('outerEyeX'))throw Error('Eye handles missing')
  await act('page:6');await act('pose:5');render()
  if(!document.querySelector('[data-point=occiput]:not([hidden])'))throw Error('occiput')
  await act('tool:orbit');await act('basis:3');await act('front')
  let B=s.hair.body.geometry
  const cap=3354
  let bounds=[]
  for(let [k,z]of [['hairFit',-.82],['crownVolume',.76],['backVolume',.67],['occiput',-.7],['skullWidth',.43]]){
   const v=B.attributes.position.array.slice()
   l.param(k,z);render();let d=0
   for(let i=3*cap;i<v.length;i+=21)d=Math.max(d,Math.abs(v[i]-B.attributes.position.array[i]))
   if(d<.3)throw Error('Hair did not move '+k)
   bounds.push([k,+d.toFixed(2)])
  }
  await act('basis:3')
  await act('inspect:jawBorder')
  let probes=[]
  for(let [j,v]of l.measures.entries()){
   l.study.change(j);l.refresh();render()
   let q=measure(),t=q?.materials?.total
   if(!Number.isFinite(q?.span)||q.span<.03||q.loops<2)throw Error(v.id+' invalid section '+JSON.stringify(q))
   if(!v.muscle)eq(Object.values(t).reduce((a,b)=>a+b,0),q.span,v.id)
   if(v.pad&&!(t.pad>0))throw Error(v.id+' missing pad span')
   probes.push([v.id,+q.span.toFixed(3),t])
  }
  await act('inspect:cheekPad');render()
  const steps=[]
  for(const v of [-1,-.5,0,.5,1]){
    l.param('cheekFill',v);render();steps.push(measure().span)
  }
  await act('basis:3');l.tab('shape');await act('page:3')
  r.render=original
  l._render=render
  return {save,handles,verify,left,right,bounds,probes,steps}
 },{p1,p2})
 fs.writeFileSync('qa/v3.json',JSON.stringify(result,null,2))
 console.log('data validated',result.verify,result.left,result.right,result.bounds,result.probes.length,result.steps)
 const shot=async(k,cmd)=>{
  await page.evaluate(async cmd=>{
    let l=window.lab
    for(let op of cmd)await l.press(null,op)
    l.stage.resize();l._render()
  },cmd)
  await page.screenshot({path:'qa/'+k+'.png'})
 }
 await shot('section-jaw',['inspect:jawBorder'])
 await shot('section-fat',['inspect:cheekPad'])
 await shot('edit-corner',['mode:0','tab:shape','page:1','front','tool:pinch','zoomIn','zoomIn'])
 await shot('home-latest',['tool:orbit','basis:3','front','page:0'])
 for(const [kind,cmd,path]of [['save',[],'deliver/Forma-精修.json'],['model',[],'deliver/Forma.glb'],['model',['mode:3','flag:pads'],'deliver/Forma-anatomy.glb']]){
  const download=page.waitForEvent('download')
  await page.evaluate(async args=>{
   const [kind,cmd]=args,l=window.lab
   for(let op of cmd)await l.press(null,op)
   if(cmd.length)l._render()
   await l.press(null,kind);l.lock(true)
  },[kind,cmd])
  await (await download).saveAs(path)
  console.log('saved',path,fs.statSync(path).size)
 }
 assert.equal(errors.length,0)
},{width:1330,height:832})
