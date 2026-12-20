import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unpack} from '../engine/open/assets.mjs'
import {regress} from '../src/photo/estimate.js'
const {files,rig,count}=unpack()
const page=readFileSync('Forma.html','utf8')
const tags=[...page.matchAll(/<script src="\.\/kit\/([a-z0-9-]+\.js)"><\/script>/g)].map(m=>m[1])
assert.deepEqual(tags,Object.keys(files))
assert.match(page,/globalThis.FORMA_QUICK=true/)
assert(!page.includes('window.lab=')&&!page.includes('window.calibrate='))
assert(!/<script[^>]+src=["']https?:/i.test(page))
assert.deepEqual(Object.keys(rig).sort(),'P columns D views idx weights strips regression'.split(' ').sort())
const m=rig.regression
assert.equal(m.source?.method,'synthetic-render-ridge-v1')
assert.equal(m.styleIndex,113)
assert.equal(m.keys.length,113)
assert.equal(m.nodes.length,99)
const X={xyz:Array(468*3).fill(0),xy:Array(468*2).fill(0),nuisance:Array(12).fill(0),local:Array(49*m.indices.length).fill(0)}
const first=regress(m,X)
assert.equal(first.length,113+1+3*99)
assert.deepEqual(first,m.bias)
X.xyz[4]=.15
assert(regress(m,X).some((v,i)=>v!==first[i]))
console.log(count,'verified assets,',tags.length,'packs,',m.keys.length,'controls,',m.nodes.length,'surface nodes')
