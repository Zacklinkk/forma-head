import fs from 'node:fs'
const dist=(process.env.OUT_DIR||'site/dist')+'/'
const out=process.argv[2]||'deliver/Forma.html'
const template=fs.readFileSync(dist+'index.html','utf8')
const js=fs.readFileSync(dist+'app.js','utf8').replace(/<\/script/gi,'<\\/script')
const css=fs.readFileSync(dist+'ui.css','utf8')
if(/window\.lab=/.test(js))throw Error('Run the production build before packaging')
const A={'reference.jpg':fs.readFileSync('source/head/reference.jpg').toString('base64')}
for(const k of ['left1.png','right1.png'])A[k]=fs.readFileSync('source/multiview/'+k).toString('base64')
for(let filename of fs.readdirSync(dist+'assets'))A[filename]=fs.readFileSync(dist+'assets/'+filename).toString('base64')
const s=template.replace('<link rel="stylesheet" href="./ui.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="./app.js"></script>',()=>'<script>globalThis.FORMA_SALON='+process.argv.includes('--salon')+';globalThis.FORMA_PROBE='+process.argv.includes('--probe')+';globalThis.FORMA_QUICK='+process.argv.includes('--quick')+';globalThis.FORMA_ASSETS='+JSON.stringify(A)+'</script>\n<script>'+js+'</script>')
fs.mkdirSync('deliver',{recursive:true});fs.writeFileSync(out,s)
console.log(out,fs.statSync(out).size,'bytes with',Object.keys(A).length,'bundled data files')
