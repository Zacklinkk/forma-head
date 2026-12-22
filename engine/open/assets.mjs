// Validate all scripts and unpack data as bytes, without executing asset JS.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

const sha=data=>createHash('sha256').update(data).digest('hex')
export function unpack(output){
  const {files,assets,format}=JSON.parse(readFileSync('kit/manifest.json'))
  assert.equal(format,1)
  const allowed=('face.bin fields.bin oral.bin brows.bin complexion.webp complexion-alt.webp atlas.bin groom.bin plates.bin '+
    'style1.bin style2.bin style3.bin style4.bin style5.bin points.bin locator.bin segment.bin vision.bin photo.bin glr.bin litert.bin gnm.bin transfer.bin '+
    'hello.mp3 intro.mp3 question.mp3 slight.mp3 smile.mp3 sounds.mp3 syllables.mp3 walkthrough.mp3 portrait.webp example.jpg side-a.jpg side-b.jpg').split(' ')
  assert.deepEqual(Object.keys(assets).sort(),allowed.sort())
  assert.deepEqual(readdirSync('kit').filter(k=>!k.startsWith('.')).sort(),[...Object.keys(files),'manifest.json'].sort())
  if(output)mkdirSync(output,{recursive:true})
  const seen=new Set()
  let rig
  for(const [name,record] of Object.entries(files)){
    assert.match(name,/^[a-z0-9-]+\.js$/)
    const script=readFileSync('kit/'+name,'utf8')
    assert.equal(sha(script),record.sha256,'Corrupted pack '+name)
    const prefix='Object.assign(globalThis.FORMA_ASSETS,'
    assert(script.startsWith(prefix)&&script.endsWith(');\n'))
    const data=JSON.parse(script.slice(prefix.length,-3))
    for(const [key,value] of Object.entries(data)){
      assert(allowed.includes(key)&&!seen.has(key),key)
      seen.add(key)
      const bytes=Buffer.from(value,'base64')
      assert.equal(value,bytes.toString('base64'))
      assert.deepEqual(assets[key],{pack:name,bytes:bytes.length,sha256:sha(bytes)},key)
      if(key==='photo.bin')rig=JSON.parse(gunzipSync(bytes))
      if(output)writeFileSync(join(output,key),bytes)
    }
  }
  assert.equal(seen.size,allowed.length)
  return {files,rig,count:seen.size}
}

if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dest='qa/train'
  const {rig}=unpack(dest+'/input')
  const {P,columns,D,views,idx,weights,strips}=rig
  const {keys,nodes,radius,indices}=rig.regression
  writeFileSync(dest+'/base.gz',gzipSync(JSON.stringify({P,columns,D,views,idx,weights,strips})))
  writeFileSync(dest+'/schema.json',JSON.stringify({keys,nodes,radius,indices}))
  writeFileSync(dest+'/face_landmarker.task',gunzipSync(readFileSync(dest+'/input/points.bin')))
  mkdirSync(dest+'/learn',{recursive:true})
  console.log('Prepared',dest,'without fitted weights in base.gz')
}
