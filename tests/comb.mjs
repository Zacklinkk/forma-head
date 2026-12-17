import {run}from'./driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
const tag=process.env.OUT||'comb7',dir='qa/'+tag
fs.mkdirSync(dir,{recursive:true})
const report={}
await run(process.env.SITE||'build/comb7',async(page,ctx,errors)=>{
 page.setDefaultTimeout(175000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(async()=>{
   lab.get().flags.live=false
   lab.lock(true)
   lab.tab('hair')
   await lab.press(null,'checkHair:0')
 })
 const press=key=>page.evaluate(async k=>{const b=document.querySelector('[data-act="'+k+'"]');if(!b)throw Error('Missing '+k);await lab.press(b,k)},key)
 const draw=()=>page.evaluate(()=>{
   lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
 })
 const shot=name=>page.screenshot({path:dir+'/'+name+'.png'})
 const check=async restore=>page.evaluate(restore=>{
    const h=lab.stage.hair,D=h.data,g=h.body.geometry,A=g.attributes.position.array
    const root=window.before;let max=0,sum=0,reach=0,all=0,pin=0,surface=0
    let i=D.head.cap
    for(let j=0;j<D.style.length;j+=7){
     let n=D.style[j],q=D.zones?.[j/7]===3?Math.round(D.joins[j/7]/65535*(n-1)):-1,touched=false
     for(let l=0;l<n;l++,i+=2){
      const v=3*i
      const a=Math.hypot(A[v]-root[v],A[v+1]-root[v+1],A[v+2]-root[v+2])
      if(l===0||l===q)pin=Math.max(pin,a)
      max=Math.max(a,max);sum+=a;all++
      if(a>.3)touched=true
     }
     if(touched)reach++
    }
    const sample=lab.get().combs.at(-1)
    return {max,mean:sum/all,pin,reach,strokes:lab.get().combs.length,sample,
     regions:h.overlay?.part.map(p=>[p.total,p.sampled]),range:h.overlay?.item.geometry.drawRange.count}
 },restore)
 for(let id of (process.env.IDS||'4,6,7,8,9').split(',').map(Number)){
   await press('groom:'+id)
   await press('combMode:'+(id===7?1:id===8?2:0));await draw()
   let pos=await page.evaluate(id=>{
    let s=lab.stage,box=s.canvas.getBoundingClientRect(),h=s.hair,a=h.body.geometry.attributes
    window.before=a.position.array.slice()
    let v=s.group.position.clone(),q=v.clone(),best=Infinity
    for(let j=h.data.head.cap;j<a.position.count;j+=2){
      if(a.uv.getY(j)<.21)continue
      let x=a.position.getX(j),y=a.position.getY(j),z=a.position.getZ(j)
      const aim=id<7?[-32,95,0]:id===9||id===11?[-38,77,1]:[-88,-18,-21]
      let distance=(x-aim[0])**2+(y-aim[1])**2+.46*(z-aim[2])**2
      if(distance<best){best=distance;v.set(x,y,z)}
    }
    q.copy(v).applyMatrix4(s.m).project(s.camera)
    return {x:box.x+box.width*(1+q.x)/2,y:box.y+box.height*(1-q.y)/2,local:v.toArray()}
   },id)
   if(id===4||id===7)await shot(id+'-before')
   await page.mouse.move(pos.x,pos.y)
   await page.mouse.down()
   await page.mouse.move(pos.x-64,pos.y-32,{steps:3})
   await page.mouse.up()
   await draw()
   let moved=await check();console.log('adjusted',id,JSON.stringify(moved))
   assert.equal(moved.pin,0);assert.equal(moved.strokes,1);assert.ok(moved.reach>50&&moved.max>1)
   if(id===4||id===7)await shot(id+'-after')
   await press('undo');await draw()
   const reset=await check()
   assert.equal(reset.max,0)
   await press('redo');await draw()
   const redo=await check()
   assert.equal(redo.max,moved.max)
   const d=await page.evaluate(()=>({format:'forma/1',settings:structuredClone(lab.get())}))
   await press('combClear');await draw()
   await page.evaluate(d=>lab.restore(d),d);await draw()
   const restored=await check()
   assert.equal(restored.max,moved.max)
   await press('guides:1');await draw()
   let lines=await check()
   assert.ok(lines.range>0)
   for(let i=2;i<=(id===9||id===11?5:4);i++){
     await press('guides:'+i);await draw()
     let focus=await check()
     assert.ok(focus.range>0&&focus.range<lines.range,'Empty region '+id+'/'+i)
   }
   await press('guides:1');await press('checkHair:1');await draw()
   if(id===6||id===8||id===9)await shot(id+'-overlay')
   await press('guides:0');await press('checkHair:0')
   report[id]={moved,undo:reset.max,reloaded:restored.max,regions:lines.regions}
   fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2))
 }
 console.log('verified direct manipulation, pinning, undo, reload, section selection',Object.keys(report))
},{width:1300,height:850})
