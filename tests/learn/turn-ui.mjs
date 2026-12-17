import {run}from '../driver.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const site=process.argv[2]||'build/v76/uiC',mobile=process.argv.includes('mob'),offline=site.endsWith('.html')
const folder=(process.env.OUT||'build/v76/turnUI')+(mobile?'-mob':'')
fs.mkdirSync(folder,{recursive:true})
const hit={}
await run(site,async(p,ctx,errors)=>{
 p.setDefaultTimeout(330000)
 p.on('pageerror',e=>console.log(e?.stack?.slice(0,480)))
 await p.waitForFunction(()=>window.formaReady)
 if(!await p.isVisible('#photoWorkspace'))await p.locator('[data-act=fitPhoto]').first().evaluate(e=>e.click())
 const el=k=>p.locator('[data-photo="'+k+'"]').first()
 const tick=async()=>{
  await p.waitForFunction(()=>!document.querySelector('.ph-busy'))
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0)))))
  if(await p.isVisible('#ph-error'))throw Error(await p.innerText('#ph-error'))
  if(errors.length)throw Error(errors[0])
 }
 const go=async k=>{await el(k).click();await tick()}
 async function save(name,detail=true){
  await tick()
  const a=hit[name]=await p.evaluate(()=>{
   const b=document.querySelector('#ph-src'),r=b.getBoundingClientRect()
   const sec=document.querySelector('#ph-section'),active=document.querySelector('#ph-activeModel')
   const view={rect:[r.x,r.y,r.width,r.height],fold:b.probe?.().fold,
     active:active.innerText,section:sec.querySelector('text')?.textContent,
     path:sec.querySelector('polyline')?.getAttribute('points'),clear:!document.querySelector('[data-photo="releaseFold"]').disabled,
     method:[...document.querySelectorAll('.ph-methods button')].findIndex(q=>q.classList.contains('ph-on'))}
   view.over=[...document.querySelectorAll('#ph-volume,#ph-volume button,.ph-content')].filter(q=>q.scrollWidth-q.clientWidth>3).map(q=>q.id||q.dataset.photo||q.className)
   return view
  })
  fs.writeFileSync(folder+'/result.json',JSON.stringify(hit,null,1))
  console.log(name,a.active,a.method,a.fold?.length,a.section,a.clear,a.over)
  if(detail)await p.screenshot({path:folder+'/'+name+'.png',timeout:220000})
  return a
 }
 await p.setInputFiles('#ph-file',process.env.INPUT||'qa/v75/inputs/R3.jpg')
 await p.waitForFunction(()=>!document.querySelector('#ph-stats').hidden||!document.querySelector('#ph-error').hidden)
 await tick()
 await p.locator('#ph-volume').scrollIntoViewIfNeeded()
 const first=await save('initial')
 assert.equal(first.active,'已估计纵深')
 await go('fold')
 await go('slice:2')
 await go('angle:45')
 const oblique=await save('oblique')
 assert.match(oblique.section,/局部宽度/)
 if(first.fold){
   const [x,y]=oblique.rect
   const [,dx,dy]=oblique.fold.find(q=>q[0]===6)||oblique.fold[4]
   await p.mouse.move(x+dx,y+dy);await p.mouse.down()
   await p.mouse.move(x+dx+13,y+dy-4,{steps:4});await p.mouse.up()
   const b=await save('drag')
   assert.equal(b.clear,true)
   assert.notEqual(b.path,oblique.path)
   await go('releaseFold')
   const restored=await save('restored',false)
   assert.equal(restored.clear,false)
   if(restored.path!==oblique.path)console.log('refit delta',oblique.path?.slice(0,75),restored.path?.slice(0,75))
 }
 await go('angle:90')
 await go('slice:3')
 await save('profile')
 if(process.env.QUICK)return
 for(let j of [1,2,0]){
   await go('method:'+j)
   const state=await save('m'+j)
   assert.equal(state.method,j)
 }
 await go('apply')
 await p.waitForFunction(()=>!document.querySelector('#photoWorkspace'))
 if(await p.evaluate(()=>!!window.lab)){
   const v=await p.evaluate(()=>{const {values:v,character}=window.lab.get();return [v.jawTurn,v.ramusDepth,v.templeSpan,character?.length??Object.keys(character||{}).length]})
   console.log('applied',v)
   assert(v.every(Number.isFinite))
 }
 await p.screenshot({path:folder+'/applied.png'})
},{width:mobile?413:1472,height:mobile?923:935,offline})
