// Exercise user-facing controls and the deep link. The desktop case uses
// actual downloads to verify the preset did not modify the face or the part.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {run}from '../driver.mjs'
const path=process.argv[2]||'deliver/Forma-v7.6-发型.html',mobile=process.argv.includes('mob')
const out=(process.env.OUT||'qa/v76/liftButtons')+(mobile?'-mobile':'')
const hash=process.env.HASH??(mobile?'#cut=17&lift=high':'#cut=8&lift=normal')
const id=+hash.split('=')[1].split('&')[0]
const initial=hash.endsWith('=high')?'high':'normal'
const levels={high:.76,normal:0,low:-.64}
fs.mkdirSync(out,{recursive:true})
await run(path,async(p,c,errors)=>{
  p.setDefaultTimeout(540000)
  const act=k=>p.locator('[data-act="'+k+'"]').first()
  await p.waitForFunction(()=>window.formaReady||document.querySelector('#loading')?.textContent.includes('三维视图未能启动'))
  assert(await p.evaluate(()=>!!window.formaReady))
  const evidence=[]
  const capture=async(level,tag=level)=>{
    const item=await p.evaluate(async()=>{
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))
      const current=document.querySelector('.cuts .active')
      const val=document.querySelector('#param-bulk')
      const q=document.querySelector('.lift-presets')
      const bar=q.getBoundingClientRect()
      return {current:current?.dataset.act,label:current?.textContent,active:q.querySelector('[aria-pressed="true"]')?.dataset.act,n:q.children.length,
        slider:+val.value,buttonsVisible:bar.x>=-1&&bar.right<=innerWidth+1,
        rw:q.scrollWidth<=q.clientWidth+1,page:document.body.scrollWidth<=innerWidth,
        requests:performance.getEntriesByType('resource').filter(r=>r.name.startsWith('http')).length}
    })
    console.log(tag,item.current,item.active,item.slider)
    assert.equal(item.current,'groom:'+id)
    assert.equal(item.active,level?'lift:'+level:undefined)
    assert.equal(item.slider,level?levels[level]:.17)
    assert.equal(item.n,3);assert(item.page&&item.buttonsVisible&&item.rw)
    if(path.endsWith('.html'))assert.equal(item.requests,0)
    assert.equal(errors.length,0)
    evidence.push({tag,...item})
    if(!['manual','undo','redo'].includes(tag))await p.screenshot({path:out+'/'+tag+'.png',timeout:400000})
  }
  const save=async()=>{
    const [download]=await Promise.all([p.waitForEvent('download'),act('save').evaluate(x=>x.click())])
    const s=JSON.parse(fs.readFileSync(await download.path())).settings
    const val=s.values.bulk;delete s.values.bulk;return {s,val}
  }
  await act('lift:'+initial).scrollIntoViewIfNeeded()
  await capture(initial,'start')
  const before=await save()
  await act('lift:low').click();await capture('low')
  const after=await save()
  assert.deepEqual(before.s,after.s);assert.equal(before.val,levels[initial]);assert.equal(after.val,-.64)
  await act('undo').evaluate(b=>b.click());await capture(initial,'undo')
  if(!mobile){
    await act('redo').evaluate(b=>b.click());await capture('low','redo')
    await p.locator('#param-bulk').evaluate(b=>{b.value='.17';for(let k of ['input','change'])b.dispatchEvent(new Event(k,{bubbles:true}))})
    await capture(null,'manual')
    await act('lift:high').click();await capture('high')
    await act('lift:normal').click();await capture('normal')
    const back=await save();assert.deepEqual(back,before)
  }
  fs.writeFileSync(out+'/status.json',JSON.stringify({hash,evidence,errors},null,2))
},{width:mobile?390:1430,height:mobile?844:938,offline:path.endsWith('.html'),hash,reducedMotion:'reduce'})
