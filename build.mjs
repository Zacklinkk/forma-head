import {build} from 'esbuild'
import {visionPlugin,copyVision}from './engine/vision.mjs'
import fs from 'node:fs'
const dev=process.argv.includes('--test')
const dest=process.env.OUT_DIR||(dev?'web':'site/dist')
fs.mkdirSync(dest+'/assets',{recursive:true})
for(let file of ['groom.bin','style1.bin','style2.bin','style3.bin','style4.bin','style5.bin','atlas.bin','face.bin','oral.bin','fields.bin','complexion.webp','complexion-alt.webp','brows.bin'])fs.copyFileSync('build/'+file,dest+'/assets/'+file)
for(let file of fs.readdirSync('src/assets'))if(file.endsWith('mp3')||file.endsWith('txt')||file.endsWith('woff2'))fs.copyFileSync('src/assets/'+file,dest+'/assets/'+file)
if(!dev){
 fs.copyFileSync('build/portrait.webp',dest+'/assets/portrait.webp')
 copyVision(dest)
 fs.copyFileSync('build/segment.bin',dest+'/assets/segment.bin')
 fs.copyFileSync('build/photo.bin',dest+'/assets/photo.bin')
}
await build({plugins:[visionPlugin],define:{__FORMA_CASES__:String(process.argv.includes('--cases')),__FORMA_ARTIST__:String(process.argv.includes('--artist')),__FORMA_TEST__:String(process.argv.includes('--qa'))},entryPoints:['src/'+(dev?'diagnose':'app')+'.js'],bundle:true,format:'iife',target:'es2020',minify:!dev,legalComments:'inline',outfile:dest+'/app.js'})
if(dev)fs.writeFileSync(dest+'/index.html','<!doctype html><meta charset="utf-8"><style>*{margin:0}body{background:radial-gradient(ellipse at 50% 36%,#f6f8fa,#bdc6cf)}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script src="app.js"></script>')
else{
 fs.copyFileSync('src/index.html',dest+'/index.html');fs.writeFileSync(dest+'/ui.css',fs.readFileSync('src/ui.css','utf8')+'\n'+fs.readFileSync('src/photo/ui.css','utf8')+'\n'+fs.readFileSync('src/probe/probe.css','utf8'))
}

