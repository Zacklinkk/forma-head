// Keep the earlier silhouettes as a second appearance for the same
// preset. Only public numeric signatures are used. Run from a checkout
// with v7.8.0 history or supply the path to that version as argument 1.
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {W,H} from '../../src/photo/silhouette.js'
const sha='05de122be45e085ea1a5b3914f628e3201384a36'
const load=p=>JSON.parse(process.argv[2]?fs.readFileSync(process.argv[2]+'/'+p,'utf8'):
  execFileSync('git',['show',sha+':'+p],{encoding:'utf8'}))
const a=load('src/lib/groom-shapes.json'),b=load('src/lib/groom-detail.json')
const out={}
for(const id of [7,8,9,10,11,15,16,17,18]){
 const mask=a[id],field=b[id].field
 assert.equal(mask.reduce((s,n,j)=>j%2?s:s+n,0),W*H)
 assert.equal(field.length,14*16*3)
 const {width,high,end}=b[id]
 out[id]={mask,field,width,high,end}
}
fs.writeFileSync('src/lib/groom-previous.json',JSON.stringify(out)+'\n')
