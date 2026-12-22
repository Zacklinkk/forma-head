import fs from 'node:fs'
import {run} from '../../tests/driver.mjs'
// Freeze the source editor before changing the algorithm being evaluated.
const [dir='.']=process.argv.slice(2), folder='qa/roundtrip/bench'
fs.mkdirSync(folder,{recursive:true})
const cases=[
 ['example',4,8,{smile:.18,chinRound:.3,chinWidth:.15,bridge:.28,eyeSize:.28,slant:-.16,browThick:.2,alar:-.18,lashLength:-.22,mouthWidth:.12,lightAngle:-34}],
 ['studio',4,8,{}],
 ['round',4,9,{chinRound:.88,chinWidth:.43,chin:-.17,mandible:.09,browThick:-.46,browDensity:-.24,lightAngle:38,smile:.22}],
 ['long',4,11,{chin:-.35,chinWidth:-.38,lowerFace:.3,chinRound:.11,browThick:-.1,browDensity:.15,lightAngle:16,eyeSize:.09}],
 ['boy',3,4,{}],
 ['broad',3,6,{jawArc:.33,chinRound:.42,chinWidth:.45,width:.22,mandible:.33,lightAngle:42,browDensity:.45,browThick:.68,lashLength:-.08}],
 ['slim',3,3,{chinRound:.16,chinWidth:-.26,mandible:-.37,browThick:-.2,browDensity:-.22,lightAngle:-16,smile:.04}],
 ['soft',4,7,{chinWidth:-.13,browThick:-.35,browDensity:-.39,eyeSize:.14,cheekFill:.06,lowerFace:-.22,lipCurve:.12,slant:-.24}],
 ['angular',3,12,{chinOut:.36,chinRound:-.09,chinWidth:.12,mandible:.05,lightAngle:-41,eyeDepth:.23,browDensity:.07,browThick:.23}],
 ['thin',4,17,{chinRound:.22,chinWidth:-.08,lowerFace:.14,browThick:-.50,lightAngle:42,smile:.28}],
 ['smile',3,1,{smile:.5,part:.07,jaw:.08,chinRound:.4,browDensity:.28,browThick:.20,lightAngle:3}],
 ['strong',4,16,{chinWidth:.06,mandible:.12,browDensity:.32,browThick:.47,lightAngle:-40,eyeSize:.12,upperLid:-.06,slant:-.1,lightHeight:31}]
]
await run(dir+'/qa/editor.html',async page=>{
 await page.waitForFunction(()=>window.formaReady&&window.lab,null,{timeout:120000})
 await page.evaluate(()=>lab.lock(true))
 for(const row of cases){
  const file=folder+'/'+row[0]
  if(fs.existsSync(file+'.json')&&fs.existsSync(file+'.jpg'))continue
  const res=await page.evaluate(async([name,base,id,v])=>{
    if(window.bs!==base){await lab.press(null,'basis:'+base);lab.lock(true);window.bs=base;window.tmp=structuredClone(lab.get())}
    const a=lab.get(),s=lab.stage
    Object.assign(a.flags,{live:false,hair:true,specs:false})
    Object.assign(a.values,tmp.values)
    for(const k of Object.keys(a.values))a.values[k]=tmp.values[k]??lab.defaultControls[k]??0
    const pr=lab.hairStyles[id][1]
    for(const k of new Set([...lab.hairStyles.flatMap(r=>Object.keys(r[1]))]))a.values[k]=pr[k]??lab.defaultControls[k]
    Object.assign(a.values,v)
    await s.useHair(a.values.cutStyle)
    Object.assign(s.cam,{yaw:0,pitch:0,zoom:1.15,panY:8,panX:0})
    s.resize(822,928,1)
    lab.markDirty();lab.lock(false)
    lab.render(performance.now(),true);lab.lock(true)
    const c=document.createElement('canvas')
    c.width=s.canvas.width;c.height=s.canvas.height
    const g=c.getContext('2d')
    g.fillStyle='#ebeff4';g.fillRect(0,0,c.width,c.height);g.drawImage(s.canvas,0,0)
    return {name,base,id,values:a.values,img:c.toDataURL('image/jpeg',.95).split(',')[1]}
  },row)
  fs.writeFileSync(file+'.jpg',Buffer.from(res.img,'base64'));delete res.img;fs.writeFileSync(file+'.json',JSON.stringify(res))
  console.log('fixture',file)
 }
},{width:1120,height:870,offline:true,hash:'#editor'})
