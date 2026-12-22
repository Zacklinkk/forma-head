// Recover the exact PNG design inputs from the separate gallery without
// running any of its JavaScript. Never use embedded names as paths.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const html=readFileSync(process.argv[2]||'deliver/Forma-Hair.html','utf8')
const start='<script type="application/json" id="library">'
const pos=html.indexOf(start),end=html.indexOf('</script>',pos+start.length)
assert(pos>=0&&end>pos)
const media=JSON.parse(html.slice(pos+start.length,end))
const expected=JSON.parse(readFileSync(new URL('design-hashes.json',import.meta.url)))
const folder='qa/turns/ideal'
const files=[]
for(const id of [7,15,18,8,10,16,9,11,17]){
 const file=media.find(x=>x.id===id)?.ideal
 assert(file?.startsWith('data:image/png;base64,'))
 const data=Buffer.from(file.split(',')[1],'base64')
 assert.equal(createHash('sha256').update(data).digest('hex'),expected[id])
 const path=folder+'/'+id+'.png'
 if(existsSync(path))assert(readFileSync(path).equals(data),'Existing file differs at '+path)
 else files.push([path,data])
}
mkdirSync(folder,{recursive:true})
for(const [path,data] of files)writeFileSync(path,data,{flag:'wx'})
console.log('9 design sheets checked in '+folder)
