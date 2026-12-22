// Recompute the changed salon previews and recognition descriptors from
// the public rig. No reference photos or private Blender cache are needed.
// node engine/public.mjs --qa && node engine/open/salon.mjs
import {run} from '../../tests/driver.mjs'
import {hairStyles} from '../../src/lib/groom-styles.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {W,H} from '../../src/photo/silhouette.js'
const ids=[7,15,18,8,10,16,9,11,17]
const folder='qa/salon'
fs.mkdirSync(folder,{recursive:true})
const train=[
  {},{skullWidth:-.34,crown:.23,templeSpan:-.23,eyeSize:.14,mandible:-.1},
  {skullWidth:.39,crown:-.19,templeSpan:.15,cheekFill:.19,width:.23},
  {occiput:.27,crown:.14,skullWidth:.12,bridge:.28,eyeSize:-.1,chin:-.11}
]
const held=[
  {skullWidth:-.16,crown:-.27,foreheadHeight:.14,templeSpan:.18,smile:.25,lightAngle:-42},
  {skullWidth:.27,crown:.27,chin:.16,chinWidth:.13,templeSpan:-.21,lightAngle:43}
]
const load=f=>JSON.parse(fs.readFileSync(f))
const write=(f,r)=>fs.writeFileSync(f,JSON.stringify(r)+'\n')
async function capture(batch,test){
  const variants=test?held:train
  await run('qa/editor.html',async(page,ctx,errors)=>{
    await page.waitForFunction(()=>window.formaReady,null,{timeout:120000})
    await page.evaluate(async()=>{
      await lab.press(null,'basis:4')
      lab.lock(true)
      window.seed=structuredClone(lab.get().values)
    })
    for(const id of batch){
      const samples=[]
      for(let k=test?0:-1;k<variants.length;k++){
        const sample=await page.evaluate(async({id,k,v,test})=>{
          const l=lab,s=l.stage,a=l.get(),pr=l.hairStyles[id][1]
          Object.assign(a.flags,{live:false,specs:false,hair:true})
          Object.assign(a.values,window.seed)
          for(const key of new Set([...l.hairKeys,...l.hairStyles.flatMap(o=>Object.keys(o[1]))])){
            a.values[key]=pr[key]??l.defaultControls[key]
          }
          Object.assign(a.values,v)
          await s.useHair(a.values.cutStyle)
          const icon=k<0,short=pr.cutStyle===2
          const w=icon?304:490,h=icon?326:616
          s.resize(w,h,1)
          const height=short?405:pr.cutStyle===4?475:552
          const center=short?-9:pr.cutStyle===4?1:-64
          const span=short?329:id===16?501:id===18?392:453
          const goal=short?-17:id===16?-84:id===18?-42:-61
          Object.assign(s.cam,{yaw:icon?-19:test?(k?7:-5):0,pitch:0,
            panX:0,panY:goal-center,zoom:(height+(icon?31:0))/span})
          l.markDirty();l.lock(false);l.render(performance.now(),true);l.lock(true)
          const c=document.createElement('canvas')
          c.width=w;c.height=h
          const g=c.getContext('2d',{willReadFrequently:true})
          g.fillStyle=icon?'#e9edf4':test?'#e4ddd4':'#ebeff4'
          g.fillRect(0,0,w,h)
          g.drawImage(s.canvas,0,0,w,h)
          if(icon)return c.toDataURL('image/webp',.9).split(',')[1]
          const api=calibrate,im=await api.readImage(c)
          const plane=api.imagePlane({...im,image:c},await api.segment(c))
          const {metrics,hair,ranked}=api.readAppearance(plane,{isFemale:true})
          return {metrics,hair,ranked,rows:Array.from(api.footprint(plane)),field:Array.from(api.orientation(plane))}
        },{id,k,v:variants[k]||{},test})
        if(errors.length)throw Error(errors[0])
        if(k<0)fs.writeFileSync(folder+'/'+id+'.webp',Buffer.from(sample,'base64'))
        else samples.push(sample)
      }
      write(folder+'/'+id+(test?'-check':'')+'.json',samples)
      console.log(id,hairStyles[id][0],samples.map(x=>x.hair).join(','))
    }
  },{offline:true,width:1024,height:844,hash:'#editor'})
}
function finalize(){
  const dir='src/lib/'
  const [icons,cuts,details]=['salon-icons','groom-shapes','groom-detail'].map(f=>load(dir+f+'.json'))
  const combine=arrays=>arrays[0].map((_,j)=>Math.round(arrays.reduce((sum,x)=>sum+x[j],0)/arrays.length))
  for(const id of ids){
    const cases=load(folder+'/'+id+'.json')
    assert.equal(cases.length,4)
    const arr=combine(cases.map(x=>x.rows.map(k=>Math.max(0,k))))
    assert.equal(arr.length,W*H)
    const row=[]
    for(let a=0;a<arr.length;){
      let b=a+1
      while(b<arr.length&&arr[b]===arr[a])b++
      row.push(b-a,arr[a]);a=b
    }
    const metric=k=>+(cases.reduce((s,q)=>s+q.metrics[k],0)/cases.length).toFixed(2)
    const result={high:metric('high'),width:metric('width'),end:metric('end'),length:metric('length'),field:combine(cases.map(q=>q.field))}
    assert.ok([result.high,result.width,result.end,result.length,...result.field].every(Number.isFinite)&&result.high>78)
    cuts[id]=row;details[id]=result
    const buf=fs.readFileSync(folder+'/'+id+'.webp')
    assert.ok(buf.length>1750&&buf.toString('ascii',8,12)==='WEBP')
    icons[id]=buf.toString('base64')
    console.log(id,hairStyles[id][0],result.high,result.width,result.end)
  }
  write(dir+'salon-icons.json',icons)
  write(dir+'groom-shapes.json',cuts)
  write(dir+'groom-detail.json',details)
}
const [mode,list]=process.argv.slice(2)
const batch=list?list.split(',').map(Number):ids
if(mode!=='--merge')await capture(batch,mode==='--check')
if(!mode||mode==='--merge')finalize()
