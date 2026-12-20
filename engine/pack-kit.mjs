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
  groom:'groom.bin',
  style1:'style1.bin',style2:'style2.bin',style3:'style3.bin',style4:'style4.bin',style5:'style5.bin',
  vision:'points.bin locator.bin segment.bin vision.bin',
  solver:'photo.bin',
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
    if(key==='photo.bin'&&JSON.parse(gunzipSync(bytes)).regression.source?.method!=='synthetic-render-ridge-v1')
       throw Error('Only the public synthetic operator can be packaged')
    manifest.assets[key]={pack,bytes:bytes.length,sha256:sha(bytes)}
    data[key]=bytes.toString('base64')
  }
  const script='Object.assign(globalThis.FORMA_ASSETS,'+JSON.stringify(data)+');\n'
  manifest.files[pack]={sha256:sha(script)}
  writeFileSync('kit/'+pack,script)
}
writeFileSync('kit/manifest.json',JSON.stringify(manifest,null,2)+'\n')
console.log(Object.keys(manifest.assets).length,'assets packed')
