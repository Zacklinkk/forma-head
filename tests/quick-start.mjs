// Follow the two README prompts against a plain clone or a standalone
// release. Use the visible controls and choose a brush point from pixels.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {run} from './driver.mjs'
import {restoreAvatar} from './restore-avatar.mjs'

const [file='Forma.html',folder='qa/quick-start']=process.argv.slice(2)
fs.mkdirSync(folder,{recursive:true})
await run(file,async(page,ctx,errors)=>{
  page.setDefaultTimeout(180000)
  const external=[]
  ctx.on('request',r=>{if(/^https?:/.test(r.url()))external.push(new URL(r.url()).hostname)})
  const el=key=>page.locator('[data-act="'+key+'"]:visible').first()
  const act=key=>el(key).click()
  const shot=name=>page.screenshot({path:folder+'/'+name+'.png'})
  const photo=key=>page.locator('[data-photo="'+key+'"]:visible').first().click()
  const wait=async()=>{
    await page.waitForFunction(()=>!document.getElementById('pinLabel').innerText.includes('正在梳理'))
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  }
  const save=async()=>{
    const [item]=await Promise.all([page.waitForEvent('download'),act('save')])
    const result=JSON.parse(fs.readFileSync(await item.path()))
    await item.delete()
    return result
  }
  try{
    await page.waitForFunction(()=>window.formaReady)
    assert.equal(await page.evaluate(()=>!!(window.lab||window.FORMA_INCOMPLETE||window.calibrate)),false)
    await photo('example')
    await page.waitForFunction(()=>!document.querySelector('.ph-busy')&&(
      document.querySelector('#ph-timing')?.dataset.ms||document.querySelector('#ph-error:not([hidden])')))
    assert(!await page.locator('#ph-error').isVisible())
    assert.match(await page.locator('#ph-gnm-state').textContent(),/个辅助点/)
    await photo('reference')
    await photo('reference')
    const box=page.locator('#ph-lock-fit')
    await box.locator('summary').click()
    const before=await box.locator('#ph-lock-values').innerText()
    for(const key of ['forelock','ear','loft']){
      const toggle=page.locator('#ph-'+key+'-fit')
      await toggle.uncheck()
      assert(!await toggle.isChecked())
      await toggle.check()
    }
    assert.equal(await box.locator('#ph-lock-values').innerText(),before)
    await photo('apply')
    await page.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
    console.log('Example, reference points, hair switches and apply passed')
    await act('tab:shape')
    await act('page:3')
    const next={}
    for(const key of ['chinOut','cheekTurn']){
      const slider=page.locator('#param-'+key)
      await slider.scrollIntoViewIfNeeded()
      const value=+await slider.inputValue()
      const rect=await slider.boundingBox()
      await slider.click({position:{x:rect.width*(value>.2 ? .36 : .64),y:rect.height*.5}})
      next[key]=+await slider.inputValue()
      assert(Math.abs(next[key]-value)>.01,key)
    }
    await shot('contour')
    console.log('Changed two sliders',next)
    await act('tab:hair')
    await act('groom:10')
    await wait()
    assert.equal(await el('groom:10').getAttribute('aria-pressed'),'true')
    await act('checkHair:0')
    await act('hairView:2')
    await act('combMode:0')
    await wait()
    const view=await shot('before')
    const point=await page.evaluate(async encoded=>{
      const a=new Image()
      a.src='data:image/png;base64,'+encoded
      await a.decode()
      const c=document.createElement('canvas')
      c.width=a.width
      c.height=a.height
      const g=c.getContext('2d')
      g.drawImage(a,0,0)
      const rect=document.querySelector('#model').getBoundingClientRect()
      const rgb=g.getImageData(0,0,c.width,c.height).data
      let best=Infinity,point
      // Only consider the photograph-like half of the split view. Select
      // a dark patch near the left temple, avoiding the eyes and toolbar.
      for(let t=.22;t<.43;t+=.008)for(let u=.22;u<.47;u+=.008){
        const x=Math.round(rect.x+u*rect.width),y=Math.round(rect.y+t*rect.height)
        let max=0
        for(const dx of [-8,0,8])for(const dy of [-8,0,8]){
          const k=4*((y+dy)*c.width+x+dx)
          max=Math.max(max,rgb[k],rgb[k+1],rgb[k+2])
        }
        const rank=max+180*Math.hypot(t-.33,u-.375)
        if(max<105&&rank<best&&document.elementFromPoint(x,y)?.id==='model'){
          best=rank
          point={x,y}
        }
      }
      return point
    },view.toString('base64'))
    assert(point,'Could not find a visible lock')
    await page.mouse.move(point.x,point.y)
    await page.mouse.down()
    await page.mouse.move(point.x-47,point.y-23,{steps:4})
    await page.mouse.up()
    await wait()
    await shot('after')
    const profile=await save()
    const {values,character,combs}=profile.settings
    assert.equal(values.feminine,1)
    assert.equal(values.photoFeminine,0)
    assert(character.nodes.length>0)
    assert.equal(combs.length,1)
    assert(Math.hypot(...combs[0].vec)>1)
    for(const k of Object.keys(next))assert(Math.abs(values[k]-next[k])<.001,k)
    console.log('Combed a visible lock and saved',Object.keys(values).length,'settings')
    await act('checkTurns')
    const dialog=page.locator('dialog.turn-sheet')
    await dialog.locator('[data-save]:enabled').waitFor()
    assert.equal(await dialog.locator('select').inputValue(),'10')
    await dialog.locator('[data-style-view="3"]').click()
    const range=dialog.locator('input[type=range]')
    const a=+await range.inputValue()
    await range.press('ArrowRight')
    assert.equal(+await range.inputValue(),a+1)
    await shot('turns')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await restoreAvatar(page,profile)
    const restored=await save()
    assert.deepEqual(restored.settings.combs,combs)
    assert.deepEqual(external,[])
    assert.deepEqual(errors,[])
    console.log('Three views, swipe, reopen and brush history passed. No network requests.')
  }catch(err){
    await shot('unexpected').catch(()=>{})
    throw err
  }
},{width:1536,height:960,offline:true,reducedMotion:'reduce'})
