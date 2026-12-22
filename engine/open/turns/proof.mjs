// node engine/open/turns/proof.mjs . head-79
// A different public worktree can supply the unmodified 7.8 QA editor.
import {run} from '../../../tests/driver.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
const [dir='.',out='head-79',ids='7,15,18,8,10,16,9,11,17',angles='0,45,90,180,-45,0/58,g0,g90,g180',source='4',w='624',h='780',opts='{}']=process.argv.slice(2)
const options=JSON.parse(opts)
if(!/^[A-Za-z0-9_-]+$/.test(out)||!/^\d+(,\d+)*$/.test(ids)||!/^g?-?\d+(\/\d+)?(,g?-?\d+(\/\d+)?)*$/.test(angles))throw Error('Invalid batch name, cuts or angles')
const {hairStyles}=await import(pathToFileURL(resolve(dir,'src/lib/groom-styles.js')).href)
const rows=[]
for(const id of ids.split(',').map(Number)){
 const {cutStyle:kind=0}=hairStyles[id][1]
 for(const a of angles.split(',')){
   const guides=a.startsWith('g')?1:0
   const [angle,pitch=0]=a.replace('g','').split('/').map(Number)
   const tall=kind>2
   rows.push([id+'-'+a.replace('/','v'),{base:+source,groom:id,angle,pitch,zoom:pitch?1.02:tall?.895:1.11,panY:pitch?16:tall?-22:-5,guides,density:1,flags:{specs:false},...options}])
 }
}
const folder='qa/turns/analysis/'+out,width=+w,height=+h
fs.mkdirSync(folder,{recursive:true})
// Re-render the selected angles even in an existing directory. The
// cut ID and output name alone do not identify the current groom.
const editor=createHash('sha256').update(fs.readFileSync(resolve(dir,'qa/editor.html'))).digest('hex')
const t0=performance.now()
await run(dir+'/qa/editor.html',async(page,ctx,errors)=>{
 await page.waitForFunction(()=>window.formaReady,null,{timeout:180000})
 await page.evaluate(()=>window.lab.lock(true))
 for(let row of rows){
  let [name,data]=row
  const r=await page.evaluate(async({w,h,data})=>{
    let l=window.lab,s=l.stage
    l.ui.guideDensity=data.density??1;l.ui.guides=data.guides||0;l.ui.tab=data.guides?'hair':'shape'
    if((window.lastBase??-10)!==(data.base??3)){
     await l.press(null,'basis:'+(data.base??3));l.lock(true)
     window.lastBase=data.base??3
     window.bases=structuredClone(l.get())
    }
    let {values:v,flags:g}=l.get()
    l.get().shirtColor=data.shirtColor??window.bases.shirtColor;Object.assign(v,window.bases.values,data.v||{});Object.assign(g,window.bases.flags,{live:false},data.flags||{})
    if(Number.isInteger(data.groom)){
     const pr=l.hairStyles[data.groom][1]
     for(let k of new Set([...(l.hairKeys||[]),'spring','hairShine','hairFit','fiberDensity','sideVolume','crownVolume','backVolume','cutStyle','wave',...l.hairStyles.flatMap(o=>Object.keys(o[1]))]))v[k]=pr[k]??l.defaultControls[k]
     Object.assign(v,data.v||{})
    }
    await Promise.all([s.setMode(data.mode||0),s.useHair(v.cutStyle)])
    if(s.width!==w||s.height!==h||s.renderer.getPixelRatio()!==1)s.resize(w,h,1)
    let {angle=0,pitch=0,zoom=1.12,panX=0,panY=0}=data
    Object.assign(s.cam,{yaw:-angle,pitch,zoom,panY,panX})
    s.fitProfile=false
    const style=s.hair.kind,tall=style===3||style===5,pony=style===4
    const compact=Math.min(1,Math.max(0,(630-h)/292)),k=compact*compact*(3.-2*compact)
    const cy=(tall?-64:pony?1:-9)+k*2,cz=pony?-86:tall?-72:-48
    const height=(tall?552:pony?475:405)+31*k
    // Canonical camera for each haircut. This remains identical across revisions.
    const band=[7,15].includes(data.groom)?0:[18,17].includes(data.groom)?1:2
    // A long front wave reaches the chest. Include its entire hem on
    // both the old and new cut, including when the guides are displayed.
    const span=data.groom===16?596:[335,417,488][band],center=data.groom===16?-124:[-14,-46,-81][band]
    const pivot=[9,17].includes(data.groom)?-114:data.groom===11?-98:band===0?-70:-83
    Object.assign(s.cam,{zoom:height/span,panY:center-cy,panX:Math.sin(angle*.01745329252)*(pivot-cz)})
    let sig=JSON.stringify([data.base,data.groom,data.v||{},data.flags||{},data.guides||0,data.density??1])
    let t=data.t||0
    if(window.sig!==sig||data.mode!==window.cm){
     window.sig=sig;window.cm=data.mode;l.markDirty()
     // Only the final draw with the requested pose needs a framebuffer.
     const render=s.renderer.render
     try{s.renderer.render=()=>{};l.lock(false);l.render(performance.now(),true)}
     finally{s.renderer.render=render;l.lock(true)}
    }
    let D=l.demos.find(d=>d.id===data.id)
    const A=new l.Motion().evaluate(t,v,D,t,false)
    Object.assign(A,data.A||{})
    s.draw(A,.0167)
    const c=document.createElement('canvas'),g2=c.getContext('2d')
    c.width=w;c.height=h
    let bg=g2.createRadialGradient(.48*w,.34*h,0,.50*w,.37*h,.83*h)
    bg.addColorStop(0,'#f3f6fa');bg.addColorStop(.44,'#dbe1e9');bg.addColorStop(1,'#bdc7d7')
    g2.fillStyle=bg;g2.fillRect(0,0,w,h);g2.drawImage(s.canvas,0,0)
    return {camera:{span,center,pivot,eye:s.camera.position.toArray(),w,h,fov:s.camera.fov},small:c.toDataURL('image/webp',.962),url:c.toDataURL(),A}
  },{w:data.w||width,h:data.h||height,data})
  fs.writeFileSync(folder+'/'+name+'.cam',JSON.stringify({...r.camera,editor}));if(errors.length)throw Error(errors[0])
  fs.writeFileSync(folder+'/'+name+'.png',Buffer.from(r.url.split(',')[1],'base64'))
  fs.writeFileSync(folder+'/'+name+'.webp',Buffer.from(r.small.split(',')[1],'base64'))
  console.log(folder,name,((performance.now()-t0)/1000).toFixed(1))
 }
},{width:1152,height:808,offline:true,hash:"#editor"})
