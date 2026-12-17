import {run}from './driver.mjs'
import {strict as assert}from'node:assert'
import fs from'node:fs'
const site=process.env.SITE||'build/v75/web75P'
const prod=!!process.env.PUBLIC
const caseRoot=process.env.CASEDIR||'qa/v75/inputs/'
const folder='qa/v75/'+(process.env.TEST||'startProbe')
fs.mkdirSync(folder,{recursive:true})
await run(site,async(p,c,errors)=>{
 p.setDefaultTimeout(400000)
 await p.waitForFunction(()=>window.formaReady)
 const hit=k=>p.locator('[data-photo="'+k+'"]').first().click()
 if(!await p.locator('#ph-src').count())await p.evaluate(()=>document.querySelector('[data-act=fitPhoto]').click())
 async function ready(){
   await p.waitForFunction(()=>!document.querySelector('.ph-busy'))
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const o=await p.locator('#ph-error').evaluate(x=>x.hidden?'':x.textContent)
   assert.equal(o,'');assert.deepEqual(errors,[])
 }
 const open=p.waitForEvent('filechooser');await hit('front')
 await(await open).setFiles(caseRoot+'R2.jpeg')
 await p.locator('#ph-participating').waitFor({state:'attached'});await ready()
 const panel=p.locator('#ph-relief')
 const rows={}
 const check=async(name,depth,shot=false)=>{
    await ready()
    const r=await p.evaluate(prod=>{
       const meta=document.querySelector('#ph-relief')
       const z=prod?null:document.querySelector('#photoWorkspace').previewFile().settings
       return {overflow:meta.scrollWidth-meta.clientWidth,sliders:Array.from(meta.querySelectorAll('input'),e=>e.disabled?'off':e.value),error:document.querySelector('#ph-stats .ph-res').textContent,values:z?.values,field:z?.character?.coeff,character:z?.character}
    },prod)
    assert.ok(await panel.evaluate(el=>Array.from(el.querySelectorAll('.ph-base-track')).length===3&&[...el.querySelectorAll('.ph-base-track')].every(x=>getComputedStyle(x,'::before').backgroundImage.includes('gradient')&&(x.firstChild.disabled||x.style.getPropertyValue('--pct')===x.firstChild.value+'%'))))
    assert.ok(r.overflow<=2);assert.ok(!/NaN|undefined/.test(r.error))
    if(!prod){
       for(let [k,val] of Object.entries(depth))assert.ok(Math.abs((r.values[k]||0)-val)<.0001,name+' '+k+' '+r.values[k]+' versus '+val)
       assert.equal(r.values.oralSupport,.91)
       assert.equal(r.values.lips,.91)
    }
    if(shot){await panel.scrollIntoViewIfNeeded();await p.screenshot({path:folder+'/'+name+'.png'})}
    if(!prod)fs.writeFileSync(folder+'/'+name+'.json',JSON.stringify({values:r.values,character:r.character,error:r.error}))
    rows[name]=r
    console.log(name,r.sliders,r.error)
    return r
 }
 const start={maxilla:-.92,bridge:1,tip:.4,chinOut:-.04,mentalPad:.75}
 const first=await check('initial',start)
 await p.locator('#ph-relief summary').click()
 await p.locator('#ph-start-maxilla').fill('50')
 await check('upper',{...start,maxilla:-.46},true)
 assert.match(await p.locator('#ph-scope-maxilla').textContent(),/-0.92 → -0.46/)
 await hit('relief:50')
 await check('half',{maxilla:-.46,bridge:.5,tip:.2,chinOut:-.02,mentalPad:.375},true)
 await hit('relief:100')
 await check('generic',{maxilla:0,bridge:0,tip:0,chinOut:0,mentalPad:0})
 await p.locator('.ph-reg[data-id="1"]').uncheck()
 await check('disableNose',{bridge:1,tip:.4,maxilla:0})
 assert.ok(await p.locator('#ph-start-nose').isDisabled())
 await p.locator('.ph-reg[data-id="1"]').check();await ready()
 await p.setViewportSize({width:390,height:844})
 await hit('relief:0');await ready()
 await p.locator('#ph-start-chin').fill('70')
 await check('chin',{...start,chinOut:-.012,mentalPad:.225},true)
 await hit('relief:0')
 const last=await check('back',start)
 assert.equal(first.error,last.error)
 if(!prod){assert.deepEqual(first.values,last.values);assert.deepEqual(first.field,last.field)}
 if(first.error===rows.generic.error&&!prod)assert.notDeepEqual(first.field,rows.generic.field)
 await hit('apply');await p.waitForFunction(()=>!document.querySelector('#photoWorkspace[open]'))
 fs.writeFileSync(folder+'/summary.json',JSON.stringify({prod,n:Object.keys(rows).length,first:first.error,restored:first.error===last.error,errors}))
 console.log('control values restored, production =',prod)
},{width:1440,height:928,offline:site.endsWith('.html')})
