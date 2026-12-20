import fs from 'node:fs'
const dist=(process.env.OUT_DIR||'site/dist')+'/'
const out=process.argv[2]||'deliver/Forma.html'
const template=fs.readFileSync(dist+'index.html','utf8')
const js=fs.readFileSync(dist+'app.js','utf8').replace(/<\/script/gi,'<\\/script')
const css=fs.readFileSync(dist+'ui.css','utf8')
if(/window\.lab=/.test(js))throw Error('Run the production build before packaging')
// This legacy build also uses the reviewed practice views. Never read a
// personal portrait or an unreviewed directory into the delivered page.
import {unpack} from './open/assets.mjs'
unpack('qa/offline-input')
const A={}
for(const k of ['example.jpg','side-a.jpg','side-b.jpg'])
 A[k]=fs.readFileSync('qa/offline-input/'+k).toString('base64')
const known=JSON.parse(fs.readFileSync('kit/manifest.json')).assets
for(const filename of fs.readdirSync(dist+'assets')){
 if(Object.hasOwn(known,filename)||filename==='NOTICE.txt'||filename.endsWith('.LICENSE.txt'))
  A[filename]=fs.readFileSync(dist+'assets/'+filename).toString('base64')
}
const s=template.replace('<link rel="stylesheet" href="./ui.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="./app.js"></script>',()=>'<script>globalThis.FORMA_SALON='+process.argv.includes('--salon')+';globalThis.FORMA_PROBE='+process.argv.includes('--probe')+';globalThis.FORMA_QUICK='+process.argv.includes('--quick')+';globalThis.FORMA_ASSETS='+JSON.stringify(A)+'</script>\n<script>'+js+'</script>')
fs.mkdirSync('deliver',{recursive:true});fs.writeFileSync(out,s)
console.log(out,fs.statSync(out).size,'bytes with',Object.keys(A).length,'bundled data files')
