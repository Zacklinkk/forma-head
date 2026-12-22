import {run}from '../../tests/driver.mjs'
import fs from 'node:fs'
const dual=process.argv.includes('--dual')
const [from=0,to=dual?2048:1152,stride=1]=process.argv.slice(2).filter(x=>x!=='--dual').map(Number)
const folder=dual?'qa/train/dual':'qa/train/learn'
fs.mkdirSync(folder,{recursive:true})
if(![from,to,stride].every(Number.isInteger)||from<0||to<=from||stride<1)
 throw Error('Usage: node engine/open/generate.mjs [start end stride]')
const schema=JSON.parse(fs.readFileSync('qa/train/schema.json'))
const begin=Date.now()
await run('qa/editor.html', async p=>{
 p.on('pageerror',e=>console.log(e.message))
 await p.waitForFunction(()=>window.formaReady,null,{timeout:40000})
 await p.evaluate(D=>{
  const s=lab.stage,st=lab.get()
  lab.lock(true)
  const opts={...st.values}
  const canvas=document.createElement('canvas');canvas.width=400;canvas.height=460
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const keyRange=new Set(('eyeSize eyeLevel slant spacing browHeight upperLid outerEyeX nasal tip bridge noseLength alar mouthWidth upperLip lowerLip cornerLevel mouthLevel mandible malar zygoma chin chinWidth jawDrop lowerFace width cheekFill temple jawArc eyeDepth chinOut jawTaper midHeight lowerHeight lipSupport').split(' '))
  let total=0
  window.expose=async function(id){
   let seed=(Math.imul(3430903,id+141719)^0x5ffde65)>>>0
   const R=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
   const G=(s,mu=0)=>Math.min(.95,Math.max(-.95,mu+s*(R()+R()+R()+R()-2)*1.73))
   if(D.dual)seed=(seed^0x5bc2e1f8)>>>0
   for(let j=0;j<7;j++)R()
   const female=R()<.44?1:0, factor=.64+.65*R(),v={...opts}
   const base={eyeSize:.23,slant:-.2,lowerLid:.03,browHeight:-.05,innerEyeY:.06,nasal:.02,bridge:.12,mouthWidth:-.02,lipCurve:.08,upperLip:.06,chinRound:.18,jawRound:.19,oralSupport:.24}
   const Y=[]
   for(const k of D.keys){
    let sd=k.endsWith('Bias')||k.endsWith('Offset')||k==='noseRootX'?.052:keyRange.has(k)?.35:.205
    let target=k==='lips'?0:G(sd*factor,base[k]||0)
    v[k]=target
    Y.push(target)
   }
   Y.push(female)
   // Independently sampled, left/right-correlated local displacements.
   const mirror=new Map(),amp=R()*.68
   const coeff=D.nodes.map((p,i)=>{
    const key=[Math.abs(p[0]),p[1],p[2]].join()
    if(!mirror.has(key))mirror.set(key,[p[0]?G(amp):0,G(amp),G(amp)])
    let q=mirror.get(key).slice()
    if(p[0]<0)q[0]*=-1
    Y.push(...q)
    return q
   })
   Object.assign(v,{feminine:female,photoFeminine:0,smile:Math.max(-.2,G(.16,.12)),raise:G(.1),squint:G(.11,.08),jaw:R()*.048,
    lightAngle:-60+R()*120,lightHeight:9+R()*46,exposure:.84+R()*.27,gain:.76+R()*.5,warmth:G(.22),
    gloss:.45+R()*.55,cutStyle:0,lashLength:G(.14,-.35),browThick:G(.3,.19),browDensity:G(.22),irisSize:G(.18)})
   if(D.dual){
     // Cover thin and thick brows on both bases, independently.
     Object.assign(v,{browThick:G(.42),browDensity:G(.34),browTailFine:G(.17),browBend:G(.14),
       jaw:R()<.86?0:.05+.36*R(),part:R()<.79?0:R()*.45,raise:G(.17),smile:G(.22,.12)})
   }
   Object.assign(st.flags,{live:false,specs:R()<.16,hair:R()<.16,clay:R()<.15})
   st.values=v;st.character={nodes:D.nodes,radius:D.radius,coeff}
   Object.assign(s.cam,{yaw:G(1)*(R()<.72?10:31),pitch:G(1)*10,zoom:.93+.41*R(),panX:G(.8)*8,panY:7+G(.8)*10})
   s.resize(canvas.width,canvas.height,1)
   lab.lock(false);lab.markDirty();lab.render(performance.now(),true);lab.lock(true)
   ctx.fillStyle=R()>.35?'#edece9':'#363a41';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(s.canvas,0,0)
   const img=id<4?canvas.toDataURL('image/jpeg',.91).split(',')[1]:null
   let im
   try{im=await calibrate.readImage(canvas)}catch(e){return {error:e.message,img}}
   im.rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data
   const X=calibrate.measure({...D,forms:[]},im)
   if(!X)return {error:'bad shape',img}
   const row=[...Y,...X.xyz,...X.xy,...X.nuisance,...X.local]
   if(D.dual){
     const glr=await calibrate.readGLR(canvas,im)
     if(!glr)throw Error('GLR worker unavailable')
     const brow=calibrate.brows(canvas,im)
     row.push(...glr.flat(),...im.points.flat(),...im.mat,
       v.browThick,v.browDensity,v.jaw,v.part,v.smile,v.raise,v.squint,...brow)
   }
   const data=new Float32Array(row)
   return {data:btoa(String.fromCharCode(...new Uint8Array(data.buffer))),img}
  }
 },{...schema,dual})
 for (let id=from,i=0;id<to;id+=stride){
  const f=folder+'/'+id+'.dat'
  if(fs.existsSync(f))continue
  const r=await p.evaluate(id=>window.expose(id),id)
  if(r.img)fs.writeFileSync(folder+'/'+id+'.jpg',Buffer.from(r.img,'base64'))
  if(r.error){console.log(id,r.error);continue}
  fs.writeFileSync(f,Buffer.from(r.data,'base64'))
  if(++i%32===0)console.log(from,'at',id,((Date.now()-begin)/1000).toFixed(1)+'s')
 }
},{width:778,height:790,offline:true,hash:'#base',reducedMotion:'reduce'})
console.log('done',from,(Date.now()-begin)*.001)
