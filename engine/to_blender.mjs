import {secondary} from './blend_accessories.mjs'
// Export the same welded meshes and the response of each control into a Blender interchange.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {decodeData,Rig,Volume,shapeKeys,actionKeys,clamp,smooth} from '../src/rig.js'
import {hairGeometry} from '../src/hair.js'
import {makeEyes,makeGlasses} from '../src/features.js'
import {knitAnchor} from '../src/lib/knit.js'
import {shirtGeometry} from '../src/wardrobe.js'
import {Motion} from '../src/motion.js'
import {shapeStrands,strandsToGuides}from '../src/lib/strand-bake.js'
import {followScalp}from '../src/lib/scalp-follow.js'
import {whorlKeys}from '../src/lib/whorl.js'
import {flowKeys}from '../src/lib/hair-flow.js'
import {hairDynamics}from '../src/lib/hair-motion.js'
import {canthalKeys,pairs,trimKeys}from '../src/cranial.js'
import {second,revision}from '../src/lib/artist.js'
import {safeShape}from '../src/limits.js'
const root='build/blender/'
fs.mkdirSync(root,{recursive:true})
const data=k=>{
 const b=gunzipSync(fs.readFileSync('build/'+k+'.bin'))
 return decodeData(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
}
const classes={Float32Array:'<f4',Uint16Array:'<u2',Uint32Array:'<u4',Int16Array:'<i2',Uint8Array:'u1',Int8Array:'i1'}
let f=fs.openSync(root+'project.bin','w'),off=0
function save(a){
 const row=[off,a.length,classes[a.constructor.name]]
 if(!row[2])throw Error('unknown data '+a.constructor.name)
 fs.writeSync(f,a);off+=a.byteLength
 if(off%4){fs.writeSync(f,new Uint8Array(4-off%4));off+=4-off%4}
 return row
}
const rigs=['face','oral','atlas'].map(n=>new Rig(data(n)))
const v=new Volume(data('fields'))
const biases=pairs.map(k=>k+'Bias')
const styles=[...flowKeys.filter(k=>![...whorlKeys,'separation','layers','waveSpace','taperHeight','frameLength','frameAngle','partLow','templeArc'].includes(k)),'hairFit','sideVolume','backVolume','crownVolume','fringeLen','bulk','disorder','parting','sweep']
const geometryKeys=[...shapeKeys,...biases]
const preset=safeShape({...second.values,...revision})
preset.orbit-=.43*preset.eyeSize
const baseline={smile:preset.smile,squint:preset.squint,knit:preset.knit,blinkL:preset.close,blinkR:preset.close}
const meta={labels:JSON.parse(fs.readFileSync('src/lib/labels.json')),rigs:[],extra:[],morphs:[...geometryKeys,...styles,...actionKeys,'tongue','openFix','sealL','sealR'],shapeKeys:geometryKeys,styles,biases,preset,baseline,actionKeys,frames:[],anchors:{}}
const group=new T.Group(),eyeballs=makeEyes(group,{}),glasses=makeGlasses(group,{})
function solve(vals){
 v.solve(vals)
 eyeballs.bind(v,vals)
 for(let r of rigs)r.bind(v,vals)
 glasses.bind(v,vals,rigs[0])
 rigs[0].pose({},null,null,true)
 rigs[2].pos.set(rigs[2].shape);rigs[2].followLids(rigs[0]);rigs[2].shape.set(rigs[2].pos)
}
function places(){
 return Object.fromEntries([...eyeballs.eyes,glasses.frame].map(o=>[o.name,[...o.position,...o.scale]]))
}
solve({})
for(let r of rigs)r.basis=r.shape.slice()
meta.anchors.rest=places()
for(let r of rigs){
 let a={kind:r.kind,p:save(r.basis),f:save(r.conn),jaw:save(r.jaw),neck:save(r.neck),ao:save(r.data.ao),shapes:{},parts:r.head.parts}
 if(r.kind==='skin'){
  let uv=new Float32Array(r.tris.length*2)
  for(let j=0;j<r.tris.length;j++){
    const k=r.tris[j]*2
    uv[2*j]=r.data.UV[k]/65535;uv[2*j+1]=1-r.data.UV[k+1]/65535
  }
  a.loopUV=save(uv)
 }else{
   a.id=save(r.data.ID);a.tendon=save(r.data.tendon);a.root=save(r.data.root)
 }
 meta.rigs.push(a)
}
function morph(r,name,m){
 let peak=0
 for(let x of m)peak=Math.max(peak,Math.abs(x))
 if(peak<.0001)return
 const sc=peak/32767
 let m16=Int16Array.from(m,x=>Math.round(x/sc))
 meta.rigs[rigs.indexOf(r)].shapes[name]=[save(m16),sc]
}
const extras=secondary(rigs[0],rigs[1],data('brows'))
for(let c of extras){
 c.out={name:c.name,p:save(c.base),f:save(c.index),jaw:save(c.jaw),neck:save(new Float32Array(c.jaw.length)),shapes:{}}
 meta.extra.push(c.out)
}
function sampleParts(k,skin,oral,ctrl={}){
 for(let c of extras){
  const values=c.get(skin,oral,k,ctrl)
  const delta=Float32Array.from(values,(x,i)=>x-c.base[i])
  const peak=delta.reduce((v,a)=>Math.max(v,Math.abs(a)),0)
  if(peak<.018)continue
  const scale=peak/32767
  c.out.shapes[k]=[save(Int16Array.from(delta,y=>Math.round(y/scale))),scale]
 }
}
const templeObjects=glasses.frame.children.filter(o=>['Hinge','Temple'].includes(o.name))
const templeShapes=new Map(templeObjects.map(o=>[o,{base:o.geometry.attributes.position.array.slice(),shapes:{}}]))
function change(base,arr,key,out,threshold=.006){
 const d=new Float32Array(arr.length);let abs=0.
 for(let i=0;i<arr.length;i++){
   d[i]=arr[i]-base[i];abs=Math.max(abs,Math.abs(d[i]))
 }
 if(abs<threshold)return
 const sc=abs/32767
 out[key]=[save(Int16Array.from(d,x=>Math.round(x/sc))),sc]
}
const packed=data('groom'),h=hairGeometry(2254,true,packed),gs=h.userData.guides
const attach=followScalp(packed,rigs[0],[h])
const addStyle=opt=>strandsToGuides(h,shapeStrands(h,opt))
attach(rigs[0],{})
const sampleBase=addStyle({}),sample0=sampleBase.slice(3*packed.head.cap),hairShapes={},capShapes={}
const shell0=sampleBase.slice(0,3*packed.head.cap)
function groomDelta(k,vals){
 attach(rigs[0],vals)
 const sample=addStyle(vals)
 change(sample0,sample.subarray(3*packed.head.cap),k,hairShapes,.02)
 change(shell0,sample.subarray(0,3*packed.head.cap),k,capShapes,.02)
}
for(let k of geometryKeys){
 if(trimKeys.includes(k.replace(/Bias$/,''))){
   meta.anchors[k]=meta.anchors.rest
   rigs[0].scleras=[[-31.62,-.04,15.7],[31.62,-.04,15.7]]
   sampleParts(k,rigs[0].basis,rigs[1].basis,{[k]:1})
   continue
 }
 const vals=k==='eyeSize'?{eyeSize:1,orbit:.43}:k==='eyeSizeBias'?{eyeSizeBias:1,orbitBias:.43}:{[k]:1}
 solve(vals)
 const clean=k.replace(/Bias$/,'')
 if(['feminine','crown','skullWidth','occiput','occiputHigh','occiputLow','nape','neckWidth','neckDepth','neckLength','neckLean','foreheadDepth','foreheadHeight','width','temple','earUp','earTop','ears','earScale','earForward','earTilt','browPad','browBone','browHeight','browBody','browSpan','eyeLevel','templeY','earRimY','earTopX'].includes(clean))groomDelta(k,vals)
 for(let [o,e]of templeShapes)change(e.base,o.geometry.attributes.position.array,k,e.shapes)
 meta.anchors[k]=places()
 sampleParts(k,rigs[0].shape,rigs[1].shape,vals)
 for(let r of rigs)morph(r,k,Float32Array.from(r.shape,(x,i)=>x-r.basis[i]))
}
solve({})
for(let k of styles)groomDelta(k,{[k]:1})
for(let r of rigs){
 for(let name of [...actionKeys,'swallow']){
   if((name==='larynx'||name==='swallow')&&r.laryngeal){
     r.pose({[name]:1},null,null,true)
     const moved=r.pos.slice()
     r.pose({},null,null,true)
     morph(r,name,Float32Array.from(moved,(x,i)=>x-r.pos[i]))
     continue
   }
   const I=r.data[name+'I'],D=r.data[name+'D']
   if(!I)continue
   const sc=r.head.morphs[name],m=new Float32Array(r.rest.length)
   for(let j=0;j<I.length;j++)for(let k=0;k<3;k++)m[3*I[j]+k]=D[3*j+k]*sc
   if(r.kind==='atlas'){
    rigs[0].pose({[name]:1},null,null,true)
    r.pos.set(r.basis)
    for(let j=0;j<m.length;j++)r.pos[j]+=m[j]
    r.followLids(rigs[0])
    for(let j=0;j<m.length;j++)m[j]=r.pos[j]-r.basis[j]
   }
   morph(r,name,m)
 }
 if(r.kind==='skin')for(const key of canthalKeys)for(const sign of [-1,1]){
  let m=new Float32Array(r.rest.length),I=r.data[key+'I'],D=r.data[key+'D']
  if(!I)continue
  for(let j=0;j<I.length;j++)if(sign*r.rest[3*I[j]]>0)m[3*I[j]+1]=-D[3*j+1]*r.head.morphs[key]
  morph(r,'seal_'+key+'_'+(sign<0?'R':'L'),m)
 }
 if(r.kind==='oral'){
   r.pose({tongue:1})
   morph(r,'tongue',Float32Array.from(r.pos,(x,i)=>x-r.rest[i]))
 }
 if(r.kind==='skin'){
   let m=new Float32Array(r.rest.length),R=r.rest
   for(let j=0;j<r.n;j++){
    let i=j*3,w=r.jaw[j]
    if(w>.26)m[i+2]=smooth(-94,-76,R[i+1])*smooth(-59,-72,R[i+1])*smooth(34,15,Math.abs(R[i]))*smooth(4,19,R[i+2])*w*1.9
   }
   morph(r,'openFix',m)
 }
}
for(let k of actionKeys){
 rigs[0].pose({[k]:1})
 sampleParts(k,rigs[0].pos,rigs[1].rest)
}
function mesh(g,name){
 const index=g.index?.array||Uint32Array.from({length:g.attributes.position.count},(_,i)=>i)
 const attr=g.attributes
 let m={name,p:save(attr.position.array),f:save(index)}
 if(attr.uv)m.uv=save(attr.uv.array)
 meta.extra.push(m);return m
}
const shirt=shirtGeometry(),shirtMeta=mesh(shirt,'Shirt')
shirtMeta.shapes={}
const orig=shirt.attributes.position.array
shirtMeta.neck=save(Float32Array.from({length:orig.length/3},(_,j)=>knitAnchor(orig[3*j],orig[3*j+1],orig[3*j+2])))
shirtMeta.jaw=save(new Float32Array(orig.length/3))
for(const key of geometryKeys.filter(k=>k.startsWith('neck')||k==='nape'||k==='feminine')){
 v.solve({[key]:1});const mod=orig.slice()
 for(let i=0;i<orig.length;i+=3)v.add(orig[i],orig[i+1],orig[i+2],mod,i)
 change(orig,mod,key,shirtMeta.shapes)
}

glasses.frame.children.forEach((o,i)=>{let m=mesh(o.geometry,o.name);m.side=i;m.shapes=templeShapes.get(o)?.shapes})

let count=gs.reduce((n,g)=>n+g.pts.length,0)
let pts=new Float32Array(count*3),prop=new Float32Array(gs.length*7),j=0
for(let [k,g] of gs.entries()){
 prop.set([g.pts.length,g.width,g.slot,g.free,g.bank,g.twist,g.tint],k*7)
 for(let q of g.pts)q.toArray(pts,3*j++)
}
meta.hair={points:save(sample0),prop:save(prop),n:gs.length,shapes:hairShapes}
let t=h.index.array.slice(0,h.userData.baseCount),nv=Math.max(...t)+1
meta.cap={p:save(shell0),f:save(t),shapes:capShapes}
const track=JSON.parse(fs.readFileSync('src/assets/demos.json','utf8'))[0]
const motion=new Motion(17411)
const fps=25,offset=18,total=Math.ceil(track.duration*fps)+offset+28
meta.audio={file:track.file,start:offset+1,text:track.text,duration:track.duration,fps,cues:track.cues}
for(let frame=1;frame<=total;frame++){
 let t=(frame-1)/fps,at=t-offset/fps
 let a=motion.evaluate(t,{...preset,vitality:.92},at>0&&at<track.duration?track:null,at,true)
 let fade=smooth(.08,.62,t)*smooth((total-1)/fps,(total-1)/fps-.84,t)
 let y=12.*smooth(1.9,3.41,t)-18.7*smooth(3.49,5.31,t)+6.7*smooth(5.93,7.2,t)
 a.yaw+=y
 for(let k in a)if(k!=='cue')a[k]=(a[k]-(baseline[k]||0))*fade
 meta.frames.push(a)
}
// Bake the same damped chains per cluster as the page. Sampling the
// low-rank vector field by guide index keeps child curves inexpensive.
const dynamics=hairDynamics(packed,[],gs)
solve(preset)
const deltas=attach(rigs[0],preset)
dynamics.refit(deltas)
let channels=new Float32Array(meta.frames.length*dynamics.groupN*6*3),idx=0
for(let [j,act] of meta.frames.entries()){
 dynamics.solve(act,j?1/fps:0)
 for(let i=0;i<dynamics.groupN*6;i++)for(let k=0;k<3;k++)channels[idx++]=dynamics.pixels[4*i+k]
}
meta.dynamics={clusters:dynamics.groupN,path:save(channels)}
fs.closeSync(f);fs.writeFileSync(root+'project.json',JSON.stringify(meta))
console.log(off/1e6,'MB',meta.rigs.map(m=>[m.kind,m.p[1]/3,m.f[1]/3,Object.keys(m.shapes).length]),'groom',gs.length,'curves',count,'points',total,'frames')

