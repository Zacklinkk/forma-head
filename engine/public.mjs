// Public, file://-compatible distribution. No dataset, production build
// directory, private preset, remote callback or post-install step is used.
import {build} from 'esbuild'
import {glrWorker} from './glr-worker.mjs'
import {visionPlugin} from './vision.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'

const read = f => readFileSync(f,'utf8').replaceAll('\r\n','\n')
const sha = data => createHash('sha256').update(data).digest('hex')
const manifest = JSON.parse(read('kit/manifest.json'))
const single = process.argv.includes('--single'), qa = process.argv.includes('--qa')
const target = qa ? 'qa/editor.html' : single ? 'deliver/Forma.html' : 'Forma.html'
const data = {}, tags = []
for(const [name,record] of Object.entries(manifest.files)){
  if(!/^[a-z0-9-]+\.js$/.test(name)) throw Error('Invalid asset path')
  const contents=read('kit/'+name)
  if(sha(contents)!==record.sha256)throw Error('Damaged resource kit/'+name)
  tags.push(single||qa ? '<script>'+contents+'</script>' : '<script src="./kit/'+name+'"></script>')
}
for(const f of ['NOTICE.txt','three.LICENSE.txt','lucide.LICENSE.txt','mediapipe.LICENSE.txt','pinyin-pro.LICENSE.txt','hair-shader.LICENSE.txt']){
  data[f]=Buffer.from(read('src/assets/'+f)).toString('base64')
}
if(manifest.assets['glr.bin'])data['glr-worker.js']=Buffer.from(await glrWorker()).toString('base64')
const boot='<script>globalThis.FORMA_QUICK='+!qa+';globalThis.FORMA_ASSETS='+JSON.stringify(data)+'</script>'
const verify='<script>if(!'+JSON.stringify(Object.keys(manifest.assets))+'.every(k=>globalThis.FORMA_ASSETS[k])){document.getElementById("loading").innerHTML=\'<b>缺少编辑器资源</b><p>请解压整个项目并保留 Forma.html 旁的 kit 文件夹，或下载单文件版。</p><a href="https://github.com/Zacklinkk/forma-head/releases/latest/download/Forma.html">下载单文件版</a>\';globalThis.FORMA_INCOMPLETE=true}</script>'
const result=await build({plugins:[visionPlugin],define:{__FORMA_CASES__:'false',__FORMA_ARTIST__:'true',__FORMA_TEST__:String(qa)},entryPoints:['src/app.js'],bundle:true,format:'iife',target:'es2020',minify:true,legalComments:'inline',write:false})
const script=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const css=['src/ui.css','src/photo/ui.css','src/probe/probe.css'].map(read).join('\n')
if(!qa && script.includes('window.lab='))throw Error('Debug interface must be off')
let page=read('src/index.html')
  .replace('<link rel="stylesheet" href="./ui.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="./app.js"></script>',()=>[boot,...tags,verify,'<script>if(!globalThis.FORMA_INCOMPLETE){'+script+'\n}</script>'].join('\n'))
if(!page.includes('globalThis.FORMA_ASSETS=')||!page.includes('<style>'))throw Error('Missing script or stylesheet')
mkdirSync(dirname(target),{recursive:true})
writeFileSync(target,page)
console.log(target,Buffer.byteLength(page),'bytes',Object.keys(manifest.assets).length,'resources',sha(page).slice(0,16))
