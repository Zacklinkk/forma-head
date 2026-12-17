import fs from 'node:fs'
import {ribbonData,baseShell} from './procedural_hair.mjs'
const curves=ribbonData(),K=baseShell()
const starts=[],pts=[],meta=[]
for(let g of curves){starts.push(pts.length/3);meta.push(g.pts.length,g.slot,g.free,g.tint);for(let p of g.pts)pts.push(...p)}
fs.writeFileSync('build/guide-meta.f32',new Float32Array(meta))
fs.writeFileSync('build/guide-xyz.f32',new Float32Array(pts))
fs.writeFileSync('build/cap-xyz.f32',new Float32Array(K.map(k=>k.p.toArray()).flat()))
console.log('Baked',curves.length,pts.length/3,'and',K.length,'root shell')


fs.writeFileSync('build/guide-style.f32',new Float32Array(curves.flatMap(g=>[g.pts.length,g.width,g.slot,g.free,g.bank,g.twist,g.tint])))
