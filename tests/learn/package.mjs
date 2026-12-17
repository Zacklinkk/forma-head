import fs from 'node:fs'
import {gzipSync,gunzipSync}from 'node:zlib'
const source=process.argv[2]||'pilot'
const file=fs.readFileSync('build/v76/'+source+'.json')
const values=JSON.parse(file),shape=JSON.parse(gunzipSync(fs.readFileSync('build/photo.bin')))
if(!shape.strips||shape.strips.length!==29||values.average.length!==values.keys.length+values.nodes.length*3)throw Error('incomplete surface basis')
fs.writeFileSync('build/regression.json',file)
shape.regression=values
const compressed=gzipSync(JSON.stringify(shape),{level:8})
fs.writeFileSync('build/photo.bin',compressed)
console.log(source,compressed.length)
