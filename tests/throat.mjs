import fs from 'node:fs'
import {gunzipSync}from 'node:zlib'
import {decodeData,Volume,Rig}from '../src/rig.js'
import {safeShape}from '../src/limits.js'
import {second,revision,alt}from '../src/lib/artist.js'
import * as T from 'three'
const dir='build/throat/'
fs.mkdirSync(dir,{recursive:true})
const get=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const [skin,atlas]=['face','atlas'].map(k=>new Rig(get(k)))
const volume=new Volume(get('fields'))
const V={...second.values,...revision}
const tests=[
 ['neutral',{},0,0,0,{}],['source',V,0,0,0,{}],['female',alt.values,0,0,0,{}],
 ['swallow',V,0,0,0,{swallow:1}],['throatUp',{...V,throatHeight:1,throat:1},0,0,0,{}],
 ['throatDown',{...V,throatHeight:-1,throat:1,throatSoft:-1},0,0,0,{}],
 ['flat',{...V,throat:-1},0,0,0,{}],['width',{...V,throatWidth:.8,throat:.4},0,0,0,{}],
 ['left',V,49,15,10,{}],['up',V,15,-22,-3,{}],
 ['turn',alt.values,-47,11,6,{larynx:.7,swallow:.8}],
 ['femaleTall',{...alt.values,neckFront:-.95,neckLength:.8,neckDepth:-.96,neckLean:.74},-17,-13,12,{larynx:.6}],
 ['max',{neckWidth:.93,neckLength:-.9,neckDepth:1,neckFront:-1,throat:.87,throatHeight:.96,nape:1,neckLean:-1},-52,21,19,{swallow:1}],
 ['thin',{neckWidth:-.9,neckLength:.88,neckDepth:-.76,neckFront:-1,throatHeight:-.95,throat:.84,nape:.4,neckLean:.9},28,-17,-11,{}]
]
fs.writeFileSync(dir+'cases.json',JSON.stringify(tests))
fs.writeFileSync(dir+'skin.f',skin.conn)
fs.writeFileSync(dir+'atlas.id',atlas.data.ID)
const m=new T.Matrix4(),pivot=new T.Vector3(0,-49,-78)
for(const [name,c,yaw,pitch,roll,A] of tests){
 const t=safeShape(c)
 volume.solve(t)
 let rv=new T.Quaternion().setFromEuler(new T.Euler(pitch*Math.PI/180,yaw*Math.PI/180,roll*Math.PI/180,'YXZ'))
 m.makeRotationFromQuaternion(rv)
 let q=pivot.clone().applyQuaternion(rv)
 m.setPosition(pivot.x-q.x,pivot.y-q.y,pivot.z-q.z)
 for(let r of [skin,atlas]){
  r.bind(volume,t)
  r.pose(A,m.clone().invert().elements,skin,true)
  const p=new T.Vector3()
  for(let j=0;j<r.pos.length;j+=3)p.fromArray(r.pos,j).applyMatrix4(m).toArray(r.pos,j)
  fs.writeFileSync(dir+name+'.'+r.kind,r.pos)
 }
}
