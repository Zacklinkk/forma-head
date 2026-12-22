// The two members use the same preset. Only the camera test changes
// the view within a pair. Generate the images in a separate browser
// and pass only the JPEG to the release.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {run} from '../../../tests/driver.mjs'
import {hairStyles} from '../../../src/lib/groom-styles.js'

const [mode='render',list='7,15,18,8,10,16,9,11,17',label='pairs',app='deliver/Forma.html']=process.argv.slice(2).filter(s=>!s.startsWith('--'))
assert(['render','fit'].includes(mode)&&/^[\w-]+$/.test(label))
const ids=list.split(',').map(Number)
assert(ids.every(i=>[7,15,18,8,10,16,9,11,17].includes(i)))
const root='qa/turns/'+label
const noPrior=process.argv.includes('--no-volume')
// A separate stress set checks the inverse ambiguity. A taller hairdo
// can be a change in styling alone. Growth along both axes also tests
// camera scale without relying on the tall/narrow, low/wide contrast.
const stress=process.argv.includes('--stress')
// Keep these compositions separate from calibration and tuning. One
// pair has deliberately opposed grooming and shape changes. The other
// changes combing, wave position and styling while leaving the skull
// unchanged. Also change the camera and resolution across the pairs.
const check=process.argv.includes('--holdout')
assert(!check||!stress)
const face={innerEyeY:-.08,chinWidth:-.21,lowerFace:.15,ears:.12,cheekFill:.14,
            earScale:.14,smile:.14,lightAngle:33,lightHeight:27,warmth:.13}
const fixed={eyeSize:.08,foreheadHeight:.13,chinWidth:.18,templeSpan:-.14,
             crown:-.13,skullWidth:.21,lightAngle:-28,lightHeight:41}
const cases=check?{
 m:{...face,crown:.32,skullWidth:-.35,crownVolume:-.22,sideVolume:.24},
 n:{...face,crown:-.32,skullWidth:.35,crownVolume:.24,sideVolume:-.17},
 o:{...fixed,parting:-.38,rootAir:.14,waveShift:-.33,sideTuck:.13},
 p:{...fixed,parting:.47,rootAir:.68,waveShift:.39,sideTuck:.42}
}:stress?{
 g:{crownVolume:.34,sideVolume:-.21,eyeSize:.13,chinWidth:-.16},
 h:{crownVolume:-.18,sideVolume:.30,eyeSize:.13,chinWidth:-.16},
 i:{crown:-.27,skullWidth:-.31,eyeSize:-.08,innerEyeY:.10},
 j:{crown:.27,skullWidth:.31,eyeSize:-.08,innerEyeY:.10},
 k:{crown:.19,skullWidth:-.15,smile:.18,eyeSize:.13,earScale:.22,zygoma:-.08},
 l:{crown:.19,skullWidth:-.15,smile:.18,eyeSize:.13,earScale:.22,zygoma:-.08}
}:{
 // Change the dome and visible cues together.
 a:{skullWidth:-.46,crown:.42,templeSpan:-.31,foreheadHeight:.33,
    width:-.24,zygoma:-.14,chinWidth:-.20,mandible:-.32,lowerFace:.13},
 b:{skullWidth:.46,crown:-.42,templeSpan:.31,foreheadHeight:-.33,
    width:.24,zygoma:.14,chinWidth:.20,mandible:.10,lowerFace:-.25},
 // Change just the unexposed portion of the skull. Root motion and
 // the hair silhouette can still leak some information about the skull.
 c:{skullWidth:-.46,crown:.42},
 d:{skullWidth:.46,crown:-.42},
 // Hold pose and face fixed. Change the lighting.
 e:{eyeSize:.18,innerEyeY:-.12,slant:-.16,browThick:-.22,smile:.22,
    chinWidth:.11,cheekFill:.30,lightAngle:-54,lightHeight:21,warmth:-.25},
 f:{eyeSize:.18,innerEyeY:-.12,slant:-.16,browThick:-.22,smile:.22,
    chinWidth:.11,cheekFill:.30,lightAngle:54,lightHeight:40,warmth:.37}
}
const data=ids.flatMap(id=>Object.entries(cases).map(([variant,change])=>({
  id,variant,change,key:id+'-'+variant,check,
  pitch:check?(variant<'o'?3:-4):0,
  yaw:check?(variant<'o'?-6:8):stress?(variant==='k'?-13:variant==='l'?13:0):variant>='e'?12:0
})))
const store=(file,info)=>fs.writeFileSync(file,JSON.stringify(info)+'\n')
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
fs.mkdirSync(root,{recursive:true})
const version=digest(fs.readFileSync(mode==='render'?'qa/editor.html':app))
const offline={offline:true,width:1310,height:914}
if(mode==='render')await run('qa/editor.html',async(page,ctx,errors)=>{
  await page.waitForFunction(()=>window.formaReady,null,{timeout:210000})
  await page.evaluate(async()=>{
    await lab.press(null,'basis:4')
    lab.lock(true)
    window.refShape=structuredClone(lab.get().values)
  })
  for(const job of data){
    const {jpeg,values}=await page.evaluate(async({id,change,yaw,pitch,check})=>{
      const a=lab.get(),s=lab.stage,style=lab.hairStyles[id][1]
      Object.assign(a.values,window.refShape)
      Object.assign(a.flags,{live:false,specs:false,hair:true})
      for(const k of new Set([...lab.hairKeys,...lab.hairStyles.flatMap(r=>Object.keys(r[1]))]))
        a.values[k]=style[k]??lab.defaultControls[k]
      for(const k of Object.keys(change))if(!Number.isFinite(a.values[k]))throw Error('Unknown slider '+k)
      Object.assign(a.values,change)
      await s.useHair(style.cutStyle)
      const width=check?604:710,height=check?789:910
      s.resize(width,height,1)
      const short=style.cutStyle===2
      const span=short?355:id===16?607:id===18?426:499
      const center=short?-20:id===16?-124:id===18?-49:-85
      const cy=short?-9:style.cutStyle===4?1:-64
      const extent=short?405:style.cutStyle===4?475:552
      Object.assign(s.cam,{yaw,pitch,zoom:extent/span*(check?1.06:1),panY:center-cy,panX:0})
      lab.markDirty();lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
      const c=document.createElement('canvas');c.width=width;c.height=height
      const g=c.getContext('2d')
      g.fillStyle=check?'#dce4e9':'#f2ede5';g.fillRect(0,0,width,height);g.drawImage(s.canvas,0,0)
      return {jpeg:c.toDataURL('image/jpeg',check?.83:.90).split(',')[1],values:a.values}
    },job)
    assert(!errors.length)
    const bytes=Buffer.from(jpeg,'base64')
    const file=root+'/'+job.key
    fs.writeFileSync(file+'.jpg',bytes)
    store(file+'.json',{...job,values,version,image:digest(bytes)})
    console.log(job.key,digest(bytes).slice(0,10))
  }
},{...offline,hash:'#editor'})
else await run(app,async(page,ctx,errors)=>{
  page.setDefaultTimeout(210000)
  let n=0
  for(const job of data){
    const file=root+'/'+job.key
    const bytes=fs.readFileSync(file+'.jpg')
    const image=digest(bytes)
    const source=JSON.parse(fs.readFileSync(file+'.json'))
    assert.equal(source.image,image)
    for(const key of Object.keys(job))assert.deepEqual(source[key],job[key])
    const out=file+(noPrior?'-off':'-fit')+'.json'
    if(fs.existsSync(out)){
      const cached=JSON.parse(fs.readFileSync(out))
      if(cached.version===version&&cached.image===image&&cached.noPrior===noPrior&&cached.evidence)continue
    }
    if(n++)await page.reload({waitUntil:'load'})
    await page.waitForFunction(()=>window.formaReady)
    await page.waitForSelector('[data-photo=front]')
    if(noPrior)await page.locator('#ph-volumePrior').evaluate(box=>{
      box.checked=false
      box.dispatchEvent(new Event('change',{bubbles:true}))
    })
    await page.locator('#ph-file').setInputFiles({name:'portrait.jpg',mimeType:'image/jpeg',buffer:bytes})
    await page.waitForFunction(()=>!document.querySelector('.ph-busy')&&(
      document.querySelector('#ph-timing')?.dataset.ms&&document.querySelector('[data-photo=apply]:enabled')||
      document.querySelector('#ph-error:not([hidden])')))
    if(await page.locator('#ph-error').isVisible())throw Error(job.key+' '+await page.locator('#ph-error').innerText())
    assert.equal(await page.locator('#ph-volumePrior').isChecked(),!noPrior)
    const read=q=>page.locator(q).first().textContent()
    const base=await read('#ph-gender option:checked'),style=await read('#ph-style option:checked')
    const candidates=await page.locator('#ph-choices button').allTextContents()
    const auxiliary=await read('#ph-gnm-state')
    const evidence=await page.locator('#ph-head').evaluate(el=>({
      used:Number(el.dataset.hairPrior)>0,outer:Number(el.dataset.hairSectors),
      inner:Number(el.dataset.hairlineSectors)
    }))
    for(const value of [evidence.outer,evidence.inner])
      assert(Number.isInteger(value)&&value>=0&&value<=6)
    if(noPrior)assert.deepEqual(evidence,{used:false,outer:0,inner:0})
    assert.match(base,/自动/)
    assert.match(style,/自动/)
    await page.locator('[data-photo=apply]').first().click()
    await page.waitForFunction(()=>!document.querySelector('[data-photo=front]'))
    const [download]=await Promise.all([page.waitForEvent('download'),
       page.evaluate(()=>document.querySelector('[data-act=save]').click())])
    const {settings:{values,character}}=JSON.parse(fs.readFileSync(await download.path()))
    await download.delete()
    assert(character.nodes.length)
    assert.equal(values.feminine,base.includes('女性')?1:0)
    assert.equal(values.photoFeminine,0)
    const expected=hairStyles[job.id][0]
    assert.equal(errors.length,0)
    store(out,{version,image,noPrior,base,style,expected,candidates,auxiliary,evidence,values,character})
    console.log(job.key,base,expected,style,values.skullWidth,values.crown)
  }
},{...offline,hash:'#photo'})
