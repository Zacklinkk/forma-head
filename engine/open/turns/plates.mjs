// Small strips and contour traces serve the live comparison. Each
// optional photo demo uses only the original front panel as a PNG.
// The complete original three-view PNGs stay in Forma-Hair.html.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {run} from '../../../tests/driver.mjs'

const source='qa/turns/ideal',dest=process.argv[2]||'qa/train/input'
const expected=JSON.parse(fs.readFileSync(new URL('design-hashes.json',import.meta.url)))
const images={}
for(const [key,digest] of Object.entries(expected)){
 const png=fs.readFileSync(source+'/'+key+'.png')
 assert.equal(createHash('sha256').update(png).digest('hex'),digest)
 images[key]='data:image/png;base64,'+png.toString('base64')
}
const traces=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-B','../../engine/open/turns/traces.py'],{cwd:'qa/turns'}))
const plates={}
await run('engine/open/turns/design-hashes.json',async page=>{
 for(const [key,src] of Object.entries(images)){
   const {sheet,front}=await page.evaluate(async({uri,border})=>{
     const im=new Image()
     im.src=uri
     await im.decode()
     const c=document.createElement('canvas')
     c.width=1440
     c.height=Math.round(im.naturalHeight*c.width/im.naturalWidth)
     const g=c.getContext('2d')
     g.imageSmoothingQuality='high'
     g.drawImage(im,0,0,c.width,c.height)
     const sheet=c.toDataURL('image/webp',.915)
     c.width=border;c.height=im.naturalHeight
     g.drawImage(im,0,0)
     return {sheet,front:c.toDataURL('image/png').split(',')[1]}
   },{uri:src,border:[9,17].includes(+key)?582:627})
   assert.equal(Buffer.from(front,'base64').toString('ascii',1,4),'PNG')
   assert.match(sheet,/^data:image\/webp;base64,/)
   assert.equal(traces[key]?.traces?.length,3)
   assert.equal(traces[key]?.frames?.length,3)
   plates[key]={front,src:sheet.slice(sheet.indexOf(',')+1),...traces[key],source:expected[key]}
 }
},{offline:true})
const bytes=gzipSync(JSON.stringify({version:1,plates}),{level:9})
fs.mkdirSync(dest,{recursive:true})
fs.writeFileSync(dest+'/plates.bin',bytes)
console.log('Designs',Object.keys(plates).length,'size',bytes.length)
