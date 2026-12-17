// Evaluate the same guide samples after a scripted head turn, before
// individual filament offsets. Include the neck and the garment solver.
import fs from'node:fs'
import * as T from'three'
import {gunzipSync}from'node:zlib'
import {Rig,Volume,decodeData,rad}from'../src/rig.js'
import {safeShape}from '../src/limits.js'
import {Motion}from '../src/motion.js'
import {second,revision,alt}from'../src/lib/artist.js'
import {hairStyles}from'../src/lib/groom-styles.js'
import {followScalp}from'../src/lib/scalp-follow.js'
import {hairDynamics,liveOffset}from'../src/lib/hair-motion.js'
import {clothVolume}from '../src/lib/cloth-volume.js'
import {knitRig}from '../src/lib/knit.js'
import {shirtGeometry}from '../src/wardrobe.js'
import {onShoulder}from'../src/lib/drape.js'
import {hairGeometry}from'../src/hair.js'
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const skin=new Rig(open('face')),volume=new Volume(open('fields'))
const root='build/'+(process.env.SERIES||'poses')+'/'
fs.mkdirSync(root,{recursive:true})
const selection=(process.env.IDS||hairStyles.map((_,j)=>j).join(',')).split(',').map(Number)
const json=[],p=new T.Vector3(),q=new T.Quaternion(),m=new T.Matrix4(),inv=m.clone()
const save=(key,arr)=>fs.writeFileSync(root+key,arr)
save('faces',skin.conn)
const garment=shirtGeometry(),baseCloth=garment.attributes.position.array,knit=knitRig(baseCloth)
save('shirt.F',Uint32Array.from(garment.index.array))
const cloth=clothVolume(garment.index.array)
for(let kind=0;kind<6;kind++){
 const all=selection.filter(j=>(hairStyles[j][1].cutStyle||0)===kind)
 if(!all.length)continue
 const d=open(kind?'style'+kind:'groom'),g=hairGeometry(2254,true,d),gs=g.userData.guides
 const follow=followScalp(d,skin,[g]),b=hairDynamics(d,[g],gs)
 const pins=g.userData.pin,attrs=g.attributes
 const randomStep=Number(process.env.STRIDE||9)
 for(const id of all){
  const [name,ctrl]=hairStyles[id],base=kind>=2?alt.values:{...second.values,...revision}
  const c=safeShape({...base,...ctrl})
  volume.solve(c);skin.bind(volume,c)
  b.refit(follow(skin,{...ctrl,feminine:kind>=2?1:0}))
  b.reset()
  const bound=baseCloth.slice(),posed=bound.slice()
  if(volume.posterior||volume.body)for(let j=0;j<bound.length;j+=3)volume.add(bound[j],bound[j+1],bound[j+2],bound,j)
  const mo=new Motion();mo.turn()
  for(let j=0;j<=170;j++){
    const A=mo.evaluate(j/60,{},null,0,false)
    b.solve(A,1/60)
    if(![0,24,49,81,113,149].includes(j))continue
    m.makeRotationFromQuaternion(q.setFromEuler(new T.Euler(A.nod*rad,A.yaw*rad,A.roll*rad,'YXZ')))
    p.set(0,-49,-78).applyQuaternion(q)
    m.setPosition(-p.x,-49-p.y+(A.breathe||0)*.33,-78-p.z)
    inv.copy(m).invert()
    skin.pose(A,inv.elements,null,true)
    b.roots.update(skin)
    const tag=id+'-'+j
    const P=attrs.position.array,allPos=[],drape=[]
    knit(bound,posed,m.elements,inv.elements,c)
    if(kind>2)cloth.refit(posed)
    let rootMotion=0,n=0

    for(let h=(id%randomStep);h<gs.length;h+=randomStep){
     const curve=gs[h]
     const rootIndex=d.head.cap+2*(curve.base-d.head.cap),zone=d.zones?.[h]||0
     let last
     for(let r=0;r<curve.pts.length;r++){
      const k=rootIndex+2*r,i=k*3
      const u=r/(curve.pts.length-1)
      if(u>0&&u<.09)continue
      const v=ctrl.spring??1
      const x=.5*(P[i]+P[i+3])+liveOffset(g,k,0,v)
      const y0=.5*(P[i+1]+P[i+4]),y=y0+liveOffset(g,k,1,v)
      const z=.5*(P[i+2]+P[i+5])+liveOffset(g,k,2,v)
      p.set(x,y,z)
      if(kind>2&&zone>.5)onShoulder(p.applyMatrix4(m),x,y,z,y0,zone,cloth).applyMatrix4(inv)
      if(p.y> -173.)allPos.push(p.x,p.y,p.z,u)
      if(kind>1){
       p.applyMatrix4(m)
       if(p.y< -99.)drape.push(p.x,p.y,p.z,h,zone,r)
       if(last&&(p.y+last.y)< -198.)drape.push((p.x+last.x)/2,(p.y+last.y)/2,(p.z+last.z)/2,h,zone,r-.5)
       last??=new T.Vector3();last.copy(p)
      }
      if(!r)rootMotion=Math.max(rootMotion,Math.hypot(...[0,1,2].map(l=>liveOffset(g,k,l,1,false))))
     }
     n++
    }
    const ar=new Float32Array(allPos)
    if(!ar.every(Number.isFinite)||rootMotion>1e-5)throw Error('motion '+tag)
    save(tag+'.lines',ar)
    save(tag+'.skin',skin.pos)
    if(kind>1){
     save(tag+'.shirt',posed)
     save(tag+'.drape',new Float32Array(drape))
    }
    json.push({id,name,tag,yaw:+A.yaw.toFixed(2),pitch:+A.nod.toFixed(2),rootMotion,guides:n})
  }
  console.log(id,name,json.slice(-6).map(v=>v.yaw).join('/'))
 }
 g.dispose();b.texture.dispose();b.roots.texture.dispose()
}
fs.writeFileSync(root+'poses.json',JSON.stringify(json))
