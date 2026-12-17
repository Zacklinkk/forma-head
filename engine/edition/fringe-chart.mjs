// Bake material coordinates for the free locks of the four layered cuts.
// Do not evaluate the haircut selector against the current photograph.
import {readFileSync,writeFileSync}from'node:fs'
import {gunzipSync}from'node:zlib'
import {decodeData,Volume,Rig}from'../../src/rig.js'
import {safeShape}from'../../src/limits.js'
import {alt}from'../../src/lib/artist.js'
const open=k=>decodeData(new Uint8Array(gunzipSync(readFileSync('build/'+k+'.bin'))).buffer)
const skin=new Rig(open('face')),vol=new Volume(open('fields'))
const c=safeShape(alt.values)
vol.solve(c);skin.bind(vol,c)
const V=skin.shape,lines=[]
for(let kind=2;kind<=5;kind++){
 const {head,points:P,uvBary:W,support:I,style}=open('style'+kind)
 // Store only the x offset of the root, at the same precision as the
 // packed rest position plus the live Float32 deformation.
 const delta=new Map()
 let pos=head.cap
 for(let id=0;id<head.guides;id++){
   const n=style[id*7],i=pos,j=i*3
   pos+=n
   if(n!==21&&n!==23&&n!==27)continue
   const u=W[2*i]*.0001,v=W[2*i+1]*.0001,w=1-u-v
   const x=u*V[3*I[j]]+v*V[3*I[j+1]]+w*V[3*I[j+2]]
   delta.set(id,Math.fround(x-.01*P[j]))
 }
 const first=Math.min(...delta.keys()),last=Math.max(...delta.keys())
 const offsets=new Float32Array(last-first+1)
 for(let [id,x]of delta)offsets[id-first]=x
 console.log('material',kind,first,last,delta.size)
 lines.push(' '+kind+':['+first+','+head.guides+',"'+Buffer.from(offsets.buffer).toString('base64')+'"]')
}
const file=`// Generated with node engine/edition/fringe-chart.mjs on the neutral scalp.
// A photo or a brush moves the root. It cannot change which tuft was cut.
const source={
`+lines.join(',\n')+`
}
const decoded={}
export function materialWidth(kind,id,rest){
 const v=source[kind]
 if(!v||id<v[0]||id>=v[1])return rest
 if(!decoded[kind]){
    const bytes=Uint8Array.from(atob(v[2]),c=>c.charCodeAt(0))
    decoded[kind]=new DataView(bytes.buffer)
 }
 const view=decoded[kind],p=4*(id-v[0])
 return p<view.byteLength?rest+view.getFloat32(p,true):rest
}
`
writeFileSync('src/lib/fringe-chart.js',file)
