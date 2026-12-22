// Measure forelock response from the editor's public synthetic head.
// Neither the reference sheets nor saved portraits enter this table.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {run} from '../../../tests/driver.mjs'
const cuts=[7,18,8,10,16]
const [mode='capture',list=cuts.join(',')]=process.argv.slice(2)
const ids=list.split(',').map(Number)
const root='qa/turns/fall/'
fs.mkdirSync(root,{recursive:true})
const digest=createHash('sha256').update(fs.readFileSync('qa/editor.html'))
    .update(fs.readFileSync(new URL('fall.mjs',import.meta.url))).digest('hex')
const fringe=(frontEdge,fringeDrop,cornerEdge)=>({frontEdge,fringeDrop,cornerEdge})
const grid=[{},...['frontEdge','fringeDrop','cornerEdge'].flatMap((k,i)=>{
 const s=[.81,.60,.68][i]
 return [{[k]:-s},{[k]:s}]
}),fringe(-.75,.43,.20),fringe(-.93,.72,.30),fringe(-.52,.26,-.21),
 fringe(.63,-.28,.23),fringe(.76,-.43,-.27),fringe(.44,.19,-.47),
 fringe(-.36,-.21,.50),fringe(-.65,.14,.64),fringe(.17,-.43,-.57),
 fringe(.59,.49,.39),fringe(-.36,.55,-.41),fringe(-.28,-.41,-.42),
 ...['crownVolume','sideVolume'].flatMap((k,i)=>{
   const s=[.50,.51][i]
   return [{[k]:-s},{[k]:s}]
 }),{earReveal:0,sideTuck:0},{earReveal:1,sideTuck:0}]
const save=(k,v)=>fs.writeFileSync(root+k+'.json',JSON.stringify(v)+'\n')
assert(mode==='capture'&&ids.every(i=>cuts.includes(i)))
await run('qa/editor.html',async(page,ctx,errors)=>{
 page.setDefaultTimeout(140000)
 await page.waitForFunction(()=>window.formaReady)
 await page.evaluate(async()=>{
   await lab.press(null,'basis:4')
   lab.lock(true)
   window.fallBase=structuredClone(lab.get().values)
 })
 for(const id of ids){
   const rows=[]
   for(const [j,patch] of grid.entries()){
     const {edge,webp}=await page.evaluate(async({id,patch})=>{
        const s=lab.stage,a=lab.get(),pr=lab.hairStyles[id][1]
        Object.assign(a.flags,{live:false,hair:true,specs:false})
        Object.assign(a.values,window.fallBase)
        for(const key of new Set([...lab.hairKeys,...lab.hairStyles.flatMap(o=>Object.keys(o[1]))]))
          a.values[key]=pr[key]??lab.defaultControls[key]
        Object.assign(a.values,patch)
        await s.useHair(pr.cutStyle)
        const w=608,h=702
        s.resize(w,h,1)
        Object.assign(s.cam,{yaw:0,pitch:0,panX:0,panY:s.hair.kind===2?-12:40,zoom:(s.hair.kind===2?405:552)/385})
        lab.markDirty();lab.lock(false);lab.render(performance.now(),true);lab.lock(true)
        const c=document.createElement('canvas');c.width=w;c.height=h
        const g=c.getContext('2d',{willReadFrequently:true})
        g.fillStyle='#e5e8ee';g.fillRect(0,0,w,h);g.drawImage(s.canvas,0,0)
        const api=calibrate,im=await api.readImage(c)
        const plane=api.imagePlane({...im,image:c},await api.segment(c))
        const edge=api.readAppearance(plane,{isFemale:true}).metrics.clearance
        return{edge,webp:c.toDataURL('image/webp',.94)}
     },{id,patch})
     assert(!errors.length,errors[0])
     fs.writeFileSync(root+id+'-'+j+'.webp',Buffer.from(webp.split(',')[1],'base64'))
     rows.push({patch,edge})
     console.log(id,j,edge?.map(x=>x==null?null:+x.toFixed(1)))
   }
   save('capture-'+id,{id,digest,rows})
 }
},{width:1140,height:872,offline:true,hash:'#editor'})
