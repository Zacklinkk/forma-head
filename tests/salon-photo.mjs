// Run the same single front image path as a user. The only input is
// the frontal panel of each design sheet. No filenames, gender choice,
// cut IDs or manual landmarks are passed to the editor.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {run} from './driver.mjs'
import {hairStyles} from '../src/lib/groom-styles.js'
const [art='qa/salon/ideal',list='7,15,18,8,10,16,9,11,17',src='Forma.html',out='qa/salon/photos']=process.argv.slice(2)
// Optional perturbations are applied before segmentation, in the browser.
// No design IDs, labels or camera metadata are shared with the application.
const mode=process.argv[6]||'normal'
assert(['normal','mirror','crop'].includes(mode))
assert(!mode||mode==='normal'||process.argv[5],'Use a separate output folder for transformed inputs')
fs.mkdirSync(out,{recursive:true})
await run(src,async(page,ctx,errors)=>{
  page.setDefaultTimeout(150000)
  await page.waitForFunction(()=>window.formaReady)
  await page.waitForSelector('[data-photo=front]')
  const get=query=>page.locator(query).first().textContent()
  for(const id of list.split(',').map(Number)){
    const file=fs.readFileSync(join(art,id+'.png'))
    const border=[9,17].includes(id)?582:627
    await page.evaluate(async ({input,border,mode})=>{
      const img=new Image()
      img.src='data:image/png;base64,'+input
      await img.decode()
      const front=document.createElement('canvas')
      const trim=mode==='crop'
      front.width=trim?Math.round(.77*border):border
      front.height=trim?Math.round(.60*img.height):img.height
      const ctx=front.getContext('2d')
      if(mode==='mirror'){ctx.translate(border,0);ctx.scale(-1,1)}
      ctx.drawImage(img,trim?Math.round(-.115*border):0,trim?Math.round(-.137*img.height):0)
      const blob=await new Promise(r=>front.toBlob(r,'image/png'))
      const dt=new DataTransfer()
      dt.items.add(new File([blob],'front.png',{type:'image/png'}))
      const element=document.getElementById('ph-file')
      element.files=dt.files
      element.dispatchEvent(new Event('change'))
    },{input:file.toString('base64'),border,mode})
    await page.waitForFunction(()=>!document.querySelector('.ph-busy')&&(
       document.querySelector('#ph-timing')?.dataset.ms&&!document.querySelector('[data-photo=apply]')?.disabled||
       !document.querySelector('#ph-error')?.hidden))
    if(await page.locator('#ph-error').isVisible())throw Error(await get('#ph-error'))
    await page.waitForTimeout(520)
    const info={id,mode,advice:await get('#ph-hair-guidance'),expected:hairStyles[id][0],detected:await get('#ph-style option:checked'),
       base:await get('#ph-gender option:checked'),auxiliary:await get('#ph-gnm-state'),
       candidates:await page.locator('#ph-choices button').allTextContents()}
    info.matched=info.detected.endsWith(info.expected)
    console.log(JSON.stringify(info))
    fs.writeFileSync(join(out,id+'.json'),JSON.stringify(info,null,2))
    await page.screenshot({path:join(out,id+'.png')})
    assert(!errors.length)
    await page.evaluate(()=>document.querySelector('[data-photo=clear]').click())
    await page.waitForSelector('[data-photo=front]')
  }
},{offline:true,hash:'#photo',width:1536,height:960})
