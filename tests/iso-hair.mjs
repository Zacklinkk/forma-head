// Extract one actual set of guide ribbons, before fitting. The identical groom is
// transferred to every external head using local scalp shells.
import fs from 'node:fs'
import {gunzipSync}from'node:zlib'
import {rig,baseline,getVertices,rigAPI,vol}from'../engine/photo-lab.mjs'
import {hairStyles}from'../src/lib/groom-styles.js'
import {hairGeometry}from'../src/hair.js'
import {followScalp}from'../src/lib/scalp-follow.js'
const packed=rigAPI.decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/groom.bin'))).buffer)
const g=hairGeometry(2254,false,packed)
const shapes={...baseline,...hairStyles[4][1]}
getVertices(shapes)
const update=followScalp(packed,rig,[g])
update(rig,shapes,[])
const save=(name,d)=>fs.writeFileSync('build/v75/iso/'+name,Buffer.from(d.buffer,d.byteOffset,d.byteLength))
save('H',g.attributes.position.array)
save('HF',new Uint32Array(g.index.array))
save('HD',g.attributes.strand.array)
save('P',rig.shape)
console.log('hair mesh',g.attributes.position.count,g.index.count/3)

