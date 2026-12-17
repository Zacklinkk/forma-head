import {run}from'../driver.mjs'
import fs from'node:fs'
import assert from'node:assert/strict'
const dir=process.env.ROOT||'qa/v76/examples'
const out=process.env.OUT||'qa/v76/reimport'
fs.mkdirSync(out,{recursive:true})
const file=process.argv[2]||'deliver/Forma-v7.6.html'
const input=['R1','R2','R3'].map(id=>[id,dir+'/'+id+'/model-full.json'])
for(const name of fs.readdirSync('source/artist').filter(x=>/^user.*\.json$/i.test(x)))input.push([name.slice(0,-5),'source/artist/'+name])
await run(file,async(p,c,errors)=>{
 p.setDefaultTimeout(240000)
 await p.waitForFunction(()=>window.formaReady)
 const act=k=>p.locator('[data-act="'+k+'"]').first().evaluate(q=>q.click())
 if(await p.isVisible('[data-act="flag:live"].active'))await act('flag:live')
 const check={}
 for(const [id,src]of input){
    const before=JSON.parse(fs.readFileSync(src)).settings
    const picker=p.waitForEvent('filechooser')
    await act('open')
    await(await picker).setFiles(src)
    await p.waitForFunction(()=>document.querySelector('#toast').textContent==='已载入形态与渲染参数')
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))))
    const [d]=await Promise.all([p.waitForEvent('download'),act('save')])
    const target=out+'/'+id+'.json'
    await d.saveAs(target)
    const now=JSON.parse(fs.readFileSync(target)).settings
    const keys=Object.keys(before.values)
    const drift=keys.filter(k=>!(k in now.values)||Math.abs(now.values[k]-before.values[k])>1e-6)
    const entry={count:keys.length,drift,shape:!!before.character}
    check[id]=entry
    console.log(id,JSON.stringify(entry))
    assert.equal(drift.length,0)
    if(id.startsWith('R')){
      assert.deepEqual(now.character,before.character)
      await act('export')
      assert(await p.isVisible('[data-act="project"]'))
      const [full]=await Promise.all([p.waitForEvent('download'),act('project')])
      const saved=out+'/'+id+'-full.json'
      await full.saveAs(saved)
      const original=JSON.parse(fs.readFileSync(src)),repeated=JSON.parse(fs.readFileSync(saved))
      assert(original.atlas&&repeated.atlas)
      entry.sameMap=JSON.stringify(original.atlas)===JSON.stringify(repeated.atlas)
      entry.samePigment=JSON.stringify(original.pigment)===JSON.stringify(repeated.pigment)
      assert(entry.sameMap&&entry.samePigment,id+' texture round trip')
    }
    await p.screenshot({path:out+'/'+id+'.png'})
 }
 assert.equal(errors.length,0)
 assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(x=>/^https?:/.test(x.name)).length),0)
 fs.writeFileSync(out+'/status.json',JSON.stringify(check,null,2))
},{width:1234,height:846,offline:true,reducedMotion:'reduce'})
