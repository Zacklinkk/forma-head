import {run} from './driver.mjs'
import fs from 'node:fs'
const f=JSON.parse(fs.readFileSync('source/artist/'+(process.env.USER_MODEL||'user')+'.json'))
const dir='qa/'+(process.env.OUT||'artist')
fs.mkdirSync(dir,{recursive:true})
const w=+process.env.W||750,h=+process.env.H||850
const keys=process.argv.slice(2)
await run('site/dist',async(page,ctx,errors)=>{
 await page.waitForFunction(()=>!!window.formaReady)
 if(errors.length)throw Error(errors[0])
 await page.evaluate(({w,h})=>{let a=window.lab;a.lock(true);a.stage.resize(w,h,1)}, {w,h})
 for(let name of (keys.length?keys:['base','user','baseHard','userHard','softFix','hardFix','flatFix','u34','f34','u90','f90','base34','base90','uLip','fLip','flatLip'])){
 let rec=await page.evaluate(({name,item,w,h,extra})=>{
  let a=window.lab,s=a.stage,v=a.get().values
  let ref=name.startsWith('base'),user=item.settings.values
  let C=Object.assign({},a.defaultControls,ref?{}:user)
  if(name.includes('Hard')||name.startsWith('hard'))for(let k of a.lightKeys)C[k]=user[k]
  else for(let k of a.lightKeys)C[k]=a.defaultControls[k]
  let fix=name.startsWith('soft')||name.startsWith('hard')||name.startsWith('f')
  if(fix)Object.assign(C,name.startsWith('flat')?{cornerLevel:-.68,lipCurve:.09}:{cornerLevel:-.43,lipCurve:.035},extra)
  Object.assign(v,C);a.get().flags.live=false;s.resize(w,h,1)
  const zoom=name.includes('Lip')?3.7:1.09
  let angle=+(name.match(/\d+$/)?.[0]||0)
  Object.assign(s.cam,{yaw:-angle,pitch:0,zoom,panY:zoom>2?-56:0,panX:0})
  a.markDirty();a.lock(false);a.render(0,true);a.lock(true)
  let c=document.createElement('canvas'),g=c.getContext('2d')
  c.width=w;c.height=h
  let bg=g.createRadialGradient(.48*w,.34*h,0,.50*w,.37*h,.83*h)
  bg.addColorStop(0,'#f3f6fa');bg.addColorStop(.44,'#dbe1e9');bg.addColorStop(1,'#bdc7d7')
  g.fillStyle=bg;g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
  let R=s.meshes.skin.userData.rig,raw
  if(['user','base','softFix','flatFix'].includes(name)){
   let bytes=new Uint8Array(R.pos.buffer);raw=''
   for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
   raw=btoa(raw)
  }
  return {url:c.toDataURL(),raw,ctrl:s.ctrl}
 },{name,item:f,w,h,extra:JSON.parse(process.env.FIX||'{}')})
 fs.writeFileSync(dir+'/'+name+'.png',Buffer.from(rec.url.split(',')[1],'base64'))
 if(rec.raw){
   fs.writeFileSync(dir+'/'+name+'.f32',Buffer.from(rec.raw,'base64'))
   fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(rec.ctrl,null,2))
 }
 console.log(name)
 }
},{width:1330,height:872})
