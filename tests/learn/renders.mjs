// Same WebGL material, camera, pose, framing and lighting for a row.
import {run}from '../driver.mjs'
import fs from 'node:fs'
const root='build/v76/',tag=process.argv[2],site=process.env.SITE||root+'qaA'
const list=process.argv.slice(3),out=process.env.OUT||root+tag+'/checks'
fs.mkdirSync(out,{recursive:true})
const angles=(process.env.ANGLES||'0,-40,-87').split(',').map(Number)
const style=process.env.KIND||'skin',w=+(process.env.W||508),h=+(process.env.H||586)
const cams=angles.map(a=>[a,0])
if(process.env.EXTRA)cams.push([-27,27],[-113,-11],[178,8])
await run(site,async(p,c,errors)=>{
 p.setDefaultTimeout(240000)
 await p.waitForFunction(()=>window.formaReady)
 await p.evaluate(()=>lab.lock(true))
 for(const key of list){
    const f=key.includes('/')?key:root+tag+'/'+key+'.forma'
    const data=JSON.parse(fs.readFileSync(f))
    const file=key.split('/').at(-1).replace('.json','')
    for(const [j,[yaw,pitch]]of cams.entries()){
        const dest=out+'/'+file+'-'+style+'-'+yaw+(pitch?'_'+pitch:'')+'.png'
        const png=await p.evaluate(async({file,yaw,pitch,w,h,data,style,zoom,ear})=>{
          const l=window.lab,s=l.stage
          if(data){
            await l.restore(data,true);l.lock(true)
            const st=l.get()
            if(style!=='skin')Object.assign(st.flags,{hair:false,specs:false,clay:style==='clay'})
            st.flags.live=false
            if(style==='clean'){st.look=null;st.values.photoColor=0}
            l.refresh();l.markDirty()
            const orig=s.renderer.render
            try{s.renderer.render=()=>{};l.lock(false);l.render(performance.now(),true)}
            finally{s.renderer.render=orig;l.lock(true)}
            const baked=s.meshes.skin.userData.rig.settings
            for(const k of ['maxilla','mandible','chin','templeSpan']){
              if(!Number.isFinite(baked[k]??0)||Math.abs((l.safeShape(st.values)[k]||0)-(baked[k]||0))>.003)throw Error(file+' rebind '+k)
            }
          }
          const st=l.get()
          const c=document.createElement('canvas');c.width=w;c.height=h
          s.resize(w,h,1)
          Object.assign(s.cam,{yaw,pitch,zoom,panX:ear?-80*Math.cos(yaw*Math.PI/180)+25*Math.sin(yaw*Math.PI/180):0,panY:ear?-9:-4})
          const v={...st.values,yaw:0,nod:0,roll:0,gazeX:0,gazeY:0}
          const f=new l.Motion().evaluate(0,v,null,0,false)
          s.draw(f,0)
          const g=c.getContext('2d');g.fillStyle='#e8edf2';g.fillRect(0,0,c.width,c.height)
          g.drawImage(s.canvas,0,0,c.width,c.height)
          return c.toDataURL().split(',')[1]
        },{file,yaw,pitch,w,h,data:j===0?data:null,style,ear:!!process.env.EAR,zoom:+(process.env.ZOOM||1.195)})
        fs.writeFileSync(dest,Buffer.from(png,'base64'))
        console.log(file,style,yaw,pitch)
        if(errors.length)throw Error(errors[0])
    }
 }
},{width:1024,height:880})

