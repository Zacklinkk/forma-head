// Compile a closed list of redistributable runtime assets for file://.
// Run in a clean checkout after reviewing attribution and input provenance.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
const root=process.argv[2]
if(!root)throw Error('node engine/pack-kit.mjs <reviewed asset directory>')
const groups={
  body:'face.bin fields.bin oral.bin brows.bin complexion.webp complexion-alt.webp',
  anatomy:'atlas.bin',
  groom:'groom.bin plates.bin',
  style1:'style1.bin',style2:'style2.bin',style3:'style3.bin',style4:'style4.bin',style5:'style5.bin',
  vision:'points.bin locator.bin segment.bin vision.bin',
  solver:'photo.bin',
  glr:'glr.bin',litert:'litert.bin gnm.bin transfer.bin',
  voice:'hello.mp3 intro.mp3 question.mp3 slight.mp3 smile.mp3 sounds.mp3 syllables.mp3 walkthrough.mp3',
  example:'portrait.webp example.jpg side-a.jpg side-b.jpg'
}
if(process.argv.includes('--bootstrap'))delete groups.example
const manifest={format:1,files:{},assets:{}}
const sha=data=>createHash('sha256').update(data).digest('hex')
mkdirSync('kit',{recursive:true})
for(const [id,names] of Object.entries(groups)){
  const pack=id+'.js',data={}
  for(const key of names.split(' ')){
    const bytes=readFileSync(join(root,key))
    if(key==='plates.bin'){
      const expected=JSON.parse(readFileSync(new URL('open/turns/design-hashes.json',import.meta.url)))
      const {version,plates}=JSON.parse(gunzipSync(bytes))
      if(version!==1||Object.keys(plates).length!==Object.keys(expected).length||
         Object.keys(expected).some(id=>plates[id]?.source!==expected[id]||plates[id]?.traces?.length!==3||
           !plates[id]?.front?.startsWith('iVBORw0KGgo')))
        throw Error('Unrecognised design references')
    }
    if(key==='photo.bin'&&JSON.parse(gunzipSync(bytes)).regression.source?.method!=='synthetic-render-ridge-v1')
       throw Error('Only the public synthetic operator can be packaged')
    if(key==='transfer.bin'&&JSON.parse(gunzipSync(bytes)).source?.method!=='gnm-v4-synthetic-residual-v1')
       throw Error('Invalid synthetic transfer operator')
    if(key==='glr.bin'&&sha(gunzipSync(bytes))!=='3bc19356b095dd4973e9781c771eb0838787f7dc5c3e1544b56c7670d01cb174')
       throw Error('Unexpected GLR model')
    manifest.assets[key]={pack,bytes:bytes.length,sha256:sha(bytes)}
    data[key]=bytes.toString('base64')
  }
  const script='Object.assign(globalThis.FORMA_ASSETS,'+JSON.stringify(data)+');\n'
  manifest.files[pack]={sha256:sha(script)}
  writeFileSync('kit/'+pack,script)
}
writeFileSync('kit/manifest.json',JSON.stringify(manifest,null,2)+'\n')
console.log(Object.keys(manifest.assets).length,'assets packed')
