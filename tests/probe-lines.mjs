// Compare the picked *displayed* curve with the exported centreline, without
// reading the measurement implementation. Uses the private QA build only.
import {run}from'./driver.mjs'
import fs from'node:fs'
import {hairStyles,salonOrder}from'../src/lib/groom-styles.js'
import assert from'node:assert/strict'
const out='qa/'+(process.env.OUT||'v76/probes')
fs.mkdirSync(out,{recursive:true})
const trials={}
const ids=(process.env.IDS||salonOrder.join(',')).split(',').map(Number)
await run(process.env.SITE||'build/v76/salon-web',async(p,ctx,err)=>{
 p.setDefaultTimeout(220000)
 await p.waitForFunction(()=>window.formaReady)
 await p.evaluate(async()=>{
   const l=window.lab
   l.lock(true);await l.press(null,'tab:hair')
   l.ui.measure=true;l.ui.guides=1;l.ui.guideDensity=1;l.ui.guideSplit=false
 })
 for(let id of ids){
  const kind=hairStyles[id][1].cutStyle||0
  const target=await p.evaluate(async ({id,kind})=>{
    const l=window.lab,s=l.stage
    await l.press(null,'basis:'+(kind>=2?4:3))
    await l.press(null,'groom:'+id)
    Object.assign(l.get().flags,{live:false,hair:true,specs:false})
    l.ui.measure=true;l.ui.tool='orbit';l.ui.guides=kind>=4?5:1
    l.ui.guideSplit=false;l.ui.guideDensity=1
    l.refresh(false);l.markDirty();l.lock(false);l.render(performance.now(),true);l.lock(true)
    s.draw({},0);s.probe.draw()
    document.getElementById('strandClear').click()
    const box=s.canvas.getBoundingClientRect()
    const c=document.createElement('canvas');c.width=s.canvas.width;c.height=s.canvas.height
    const g=c.getContext('2d');g.drawImage(s.canvas,0,0)
    const v=g.getImageData(0,0,c.width,c.height).data
    let best=null,nearest=Number.MAX_VALUE
    for(let y=Math.floor(c.height*.19);y<c.height*.80;y++)for(let x=Math.floor(c.width*.22);x<c.width*.78;x++){
      const a=(x+y*c.width)*4
      if(v[a+3]<230)continue
      if(!(v[a]<50&&v[a+1]>55&&v[a+2]>62||v[a]>194&&v[a+1]<154&&v[a+2]<39))continue
      const h=Math.hypot(x/c.width-.568,y/c.height-(kind>=4?.54:.29))
      if(h<nearest){nearest=h;best=[box.x+(x+.5)*box.width/c.width,box.y+(y+.5)*box.height/c.height]}
    }
    return best
  },{id,kind})
  assert.ok(target,'visible guide '+id)
  await p.mouse.click(...target)
  assert.ok(await p.isVisible('#strandCompare'),'measurement missing '+id)
  if(!await p.isVisible('#strandStats'))await p.click('#strandRead')
  const dl=p.waitForEvent('download')
  await p.locator('#strandSave').click()
  const name=out+'/'+id+'.csv'
  await (await dl).saveAs(name)
  const list=fs.readFileSync(name,'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','))
  const picked=+list[0][1]-1
  const path=await p.evaluate(index=>{
    const s=window.lab.stage,h=s.hair,b=h.body.geometry,P=b.attributes.position.array
    let a=h.data.head.cap
    for(let k=0;k<index;k++)a+=2*h.data.style[7*k]
    const n=h.data.style[7*index]
    const pts=[]
    for(let i=a;i<a+n*2;i+=2)pts.push([0,1,2].map(j=>(P[3*i+j]+P[3*i+j+3])*.5))
    return {pts,count:h.data.head.guides,id:h.kind,tie:h.data.zones?.[index]===3?Math.round((n-1)*h.data.joins[index]/65535):-1}
  },picked)
  assert.equal(path.pts.length,list.length)
  let len=0,peak=0,start=0,seen=0
  for(let [k,row]of list.entries()){
    const pt=row.slice(5).map(Number)
    assert.ok(pt.length===3&&pt.every(Number.isFinite))
    if(k)len+=Math.hypot(...pt.map((v,i)=>v-Number(list[k-1][i+5])))
    if(k===0)assert.equal(row[3],'发根')
    if(k===list.length-1)assert.equal(row[3],'发梢')
    if(k===path.tie)assert.equal(row[3],'发圈')
    const error=Math.hypot(...pt.map((v,i)=>v-path.pts[k][i]))
    if(path.id<=2||path.pts[k][1]>=-79){
      peak=Math.max(peak,error);seen++
    }
    if(!k)start=error
    assert.ok(Math.abs(len-Number(row[4]))<.0004)
  }
  assert.ok(start<.00006&&peak<.00006,'centre mismatch '+[id,start,peak])
  if(kind>=4)assert.ok(path.tie>0)
  trials[id]={number:picked+1,lengthMM:len,points:list.length,tie:path.tie,checked:seen,rootErrorMM:start,maxErrorMM:peak}
  console.log(id,picked+1,len.toFixed(2),seen,path.tie,peak)
  if([6,8,9,11,12,17].includes(id))await p.screenshot({path:out+'/'+id+'.png'})
 }
 assert.deepEqual(err,[])
 fs.writeFileSync(out+'/report.json',JSON.stringify(trials,null,2))
},{width:1080,height:828})
