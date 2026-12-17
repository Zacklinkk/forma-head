// Bake absolute centerlines through the *same* renderer / static export path.
// Entries between the knots are test observations, not extra training data.
import fs from 'node:fs'
import {gunzipSync}from'node:zlib'
import assert from 'node:assert/strict'
import {Vector3}from'three'
import {decodeData,Volume,Rig}from'../../src/rig.js'
import {safeShape}from'../../src/limits.js'
import {hairGeometry}from'../../src/hair.js'
import {followScalp}from'../../src/lib/scalp-follow.js'
import {shapeStrands,strandsToGuides}from'../../src/lib/strand-bake.js'
import {alt}from'../../src/lib/artist.js'
import {hairStyles,salonOrder}from'../../src/lib/groom-styles.js'
import {liftFor,liftKnots}from'../../src/lib/groom-levels.js'
import {clothVolume}from'../../src/lib/cloth-volume.js'
import {onShoulder}from'../../src/lib/drape.js'
const root='build/v76/native-lift/'
fs.mkdirSync(root,{recursive:true})
const read=(path,type=Float32Array)=>{
  const b=fs.readFileSync(path)
  return new type(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
}
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const s=new Rig(open('face')),vol=new Volume(open('fields'))
const cloth=clothVolume(read('build/native/shirt.f',Uint32Array)),q=new Vector3()
cloth.refit(read('build/native/1.shirt'))
const lo=Math.round(liftFor('low').bulk*100),hi=Math.round(liftFor('high').bulk*100)
const count=Number(process.env.LIFT_KNOTS||8)
assert(Number.isInteger(count)&&count>=1&&count<=8)
const samples=Array.from({length:count*4+1},(_,j)=>Math.abs(j/(2*count)-1)*(j<count*2?lo:hi))
const book={knots:samples.filter((q,i)=>!(i%2)),samples,models:[]}
if(count===8)assert.deepEqual(book.knots,liftKnots.map(value=>Math.round(value*200)/2))
const delta=(a,b)=>{
  assert.equal(a.length,b.length)
  let d=0
  for(let i=0;i<a.length;i++)d=Math.max(d,Math.abs(a[i]-b[i]))
  return d
}
for(let kind=2;kind<=5;kind++){
 const data=open('style'+kind)
 const g=hairGeometry(2254,true,data),gs=g.userData.guides
 const update=followScalp(data,s,[g])
 for(const id of salonOrder){
   const [title,entry]=hairStyles[id]
   if(entry.cutStyle!==kind)continue
   const target=read('build/native/'+id+'.points')
   let checkBase=null,checkRoot=0,checkTie=0
   for(const v of [0,...samples.filter(t=>t!==0)]){
     const settings={...entry,bulk:v/100}
     const c=safeShape({...alt.values,...settings})
     vol.solve(c);s.bind(vol,c)
     update(s,{...settings,feminine:1})
     const P=strandsToGuides(g,shapeStrands(g,settings))
     for(let n=0;n<gs.length;n++){
       const {base,pts}=gs[n],zone=data.zones?.[n]||0
       if(kind>2&&zone)for(let j=0;j<pts.length;j++){
          const i=3*(base+j)
          q.fromArray(P,i)
          onShoulder(q,q.x,q.y,q.z,q.y,zone,cloth).toArray(P,i)
       }
       const k=3*(base-data.head.cap),p=3*base
       for(let t=0;t<3;t++)checkRoot=Math.max(checkRoot,Math.abs(P[p+t]-target[k+t]))
       if(zone===3){
          const join=Math.round(data.joins[n]*(pts.length-1)/65535)
          for(let t=join*3;t<join*3+3;t++)checkTie=Math.max(checkTie,Math.abs(P[p+t]-target[k+t]))
       }
     }
     const slice=P.subarray(data.head.cap*3)
     if(v===0){checkBase=delta(slice,target);assert(checkBase<.001,'Neutral '+id+' '+checkBase)}
     assert(slice.every(Number.isFinite))
     console.log(id,title,v,'base',checkBase,'root',checkRoot,'tie',checkTie)
     fs.writeFileSync(root+id+'_'+v+'.points',slice)
   }
   assert(checkRoot<.001&&checkTie<.001)
   book.models.push({id,title,count:gs.length,points:target.length/3,checkBase,checkRoot,checkTie})
 }
 g.dispose()
}
assert.equal(book.models.length,9)
fs.writeFileSync(root+'data.json',JSON.stringify(book,null,2)+'\n')

