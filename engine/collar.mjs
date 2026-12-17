import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeData,Volume,Rig}from'../src/rig.js'
import {safeShape}from'../src/limits.js'
import {second,revision,alt}from'../src/lib/artist.js'
import {knitRig} from '../src/lib/knit.js'
import {shirtGeometry}from'../src/wardrobe.js'
import * as T from 'three'
const path='build/'+(process.env.FOLDER||'collar')+'/'
fs.mkdirSync(path,{recursive:true})
const get=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const skin=new Rig(get('face')),vol=new Volume(get('fields')),shirt=shirtGeometry()
const poseKnit=knitRig(shirt.attributes.position.array)
const m=new T.Matrix4(),pivot=new T.Vector3(0,-49,-78)
const cases=[
 ['neutral',{},0,0,0],['turn',{...second.values,...revision},46,16,12],['reverse',alt.values,-48,-18,-14],
 ['back',{neckWidth:.84,neckDepth:.8,nape:.9,neckLength:.84},-32,-19,18],
 ['compressed',{neckWidth:-.9,neckLength:-.95,neckDepth:-.64,neckLean:-.76,nape:.72},39,21,-12],
 ['female',{feminine:1,neckWidth:-.66,neckLean:.78},44,16,-11],
 ['max',{feminine:1,neckWidth:1,neckDepth:1,neckLength:-1,nape:1,neckLean:-1},-52,23,21],
 ['nape',{neckLean:-1,nape:1},0,0,0]
]
// Cover coupled positions of the neck, base shape and head rotation.
function halton(i,b){
 let u=0,w=1
 while(i){w/=b;u+=(i%b)*w;i=Math.floor(i/b)}
 return u*2-1
}
for(let j=1;j<=Number(process.env.EXTRA||0);j++){
 const z=b=>halton(j,b),end=b=>j%4?z(b):Math.sign(z(b))
 const p={feminine:j%3?j%2:(1.+z(2))*.5,neckLength:end(3),neckWidth:end(5),neckLean:end(7),neckDepth:end(11),nape:end(13),neckTension:end(17),occiputLow:z(23)}
 let angles=[end(29)*52,end(31)*24,end(37)*21]
 if(j%5===0){
   p.neckWidth=-.66-.34*Math.abs(z(5));p.neckLean=.78+.22*Math.abs(z(7))
   angles=[j%2?51:-51,20,j%2?-17:17]
 }
 cases.push(['sample'+j,p,...angles])
}
fs.writeFileSync(path+'shirt.F',Uint32Array.from(shirt.index.array))
fs.writeFileSync(path+'skin.F',skin.conn)
fs.writeFileSync(path+'cases.json',JSON.stringify(cases))
for(const [name,c,yaw,pitch,roll] of cases){
 let props=safeShape(c)
 vol.solve(props);skin.bind(vol,props)
 let rv=new T.Quaternion().setFromEuler(new T.Euler(pitch*Math.PI/180,yaw*Math.PI/180,roll*Math.PI/180,'YXZ'))
 m.makeRotationFromQuaternion(rv)
 let q=pivot.clone().applyQuaternion(rv)
 m.setPosition(pivot.x-q.x,pivot.y-q.y,pivot.z-q.z)
 skin.pose({},m.clone().invert().elements,null,true)
 let skinPoints=skin.pos,p=new T.Vector3()
 for(let i=0;i<skinPoints.length;i+=3)p.fromArray(skinPoints,i).applyMatrix4(m).toArray(skinPoints,i)
 let cloth=shirt.attributes.position.array.slice()
 for(let i=0;i<cloth.length;i+=3)vol.add(cloth[i],cloth[i+1],cloth[i+2],cloth,i)
 fs.writeFileSync(path+name+'.rest',cloth)
 if(!process.env.STATIC)poseKnit(cloth.slice(),cloth,m.elements,m.clone().invert().elements,props)
 fs.writeFileSync(path+name+'.shirt',cloth);fs.writeFileSync(path+name+'.skin',skinPoints)
}
