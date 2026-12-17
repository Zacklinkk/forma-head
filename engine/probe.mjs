import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeData,Rig,Volume} from '../src/rig.js'
import {Motion} from '../src/motion.js'
import {safeShape} from '../src/limits.js'
const dir=process.argv[2]||'active'
const build=process.env.BASELINE||'build'
const path='build/'+dir+'/'
mkdirSync(path,{recursive:true})
function data(name){
 let d=gunzipSync(readFileSync(build+'/'+name+'.bin'));return decodeData(d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength))
}
const rig=['face','oral','atlas'].map(n=>new Rig(data(n))),V=new Volume(data('fields'))
const load=(file)=>JSON.parse(readFileSync(file,'utf8')).settings.values
const v1=load('source/artist/user.json'),v2=load('source/artist/user2.json')
const v3={...v2,...JSON.parse(process.env.EDIT||'{}')}
let freeze=safeShape(v3)
let poses={initial:{},user1:v1,user2:v2,revision:v3,nosupport:{...freeze,maxilla:0},nothick:{...freeze,lips:0},nolong:{...freeze,philtrum:0},noalar:{...freeze,nasal:0,alar:0,rotation:0,tip:0,bridge:0},noshape:{...freeze,maxilla:0,lips:0,philtrum:0},noexpression:{...freeze,smile:0},thin:{cheekFill:-1},full:{cheekFill:1}}
let i=0
for(let [key,C] of Object.entries(poses)){
 const u=i++<4?safeShape(C):C, M=new Motion()
 V.solve(u)
 let A=M.evaluate(0,C,null,0,false)
 for(let r of rig){
  if(!r.done){writeFileSync(path+r.kind+'.tri',r.conn);if(r.data.ID)writeFileSync(path+r.kind+'.id',r.data.ID);r.done=1}
  r.bind(V,u);r.pose(A)
  writeFileSync(path+key+'.'+r.kind,r.pos)
 }
}
writeFileSync(path+'edits.json',JSON.stringify(freeze,null,2))

