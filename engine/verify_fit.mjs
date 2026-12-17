// Capture actual post-skinning surfaces for quantitative attachment checks.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeData,Volume,Rig} from '../src/rig.js'
import {safeShape} from '../src/limits.js'
import {Motion} from '../src/motion.js'
import {facialPresets}from '../src/lib/expressions.js'
import {second,artist,revision,alt} from '../src/lib/artist.js'
const file='build/attachment-qa/'
fs.mkdirSync(file,{recursive:true})
const load=k=>new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer
const vol=new Volume(decodeData(load('fields')))
const R=['face','oral','atlas'].map(k=>new Rig(decodeData(load(k))))
const V={...second.values,...revision}
const cases=[
 ['basis',{}],['blink',{...V,close:1}],['asymmetric',{...V,innerEyeXBias:.79,innerEyeYBias:.66,upperLidBias:-.59}],['user1',artist.values],['user2',second.values],['studio',V],
 ['filled',{...V,cheekFill:1,buccalPad:.61,cheekLower:.64}],
 ['jaw',{...V,jaw:.40,part:.23}],['speech',V,4.094],
 ['smiling',{...V,smile:.74,squint:.2}],
 ['hollow',{...V,cheekFill:-.8,buccalPad:-.6,cheekLower:-.55}],
 ['head',{...V,skullWidth:.58,occiput:-.62,neckLength:.44,neckWidth:.56,earUp:.45}],
 ['narrow',{...V,mouthWidth:-.6,lowerLip:-.79,upperLip:-.77}],
 ['broad',{...V,mouthWidth:.67,lowerLip:.74,upperLip:.64}],
 ['sideLip',{...V,mouthWidth:.1,mouthWidthBias:.5,upperLip:.22,upperLipBias:.45,lowerLipBias:-.3}],
 ['pressLip',{...V,lipDepth:-.5,upperDepth:-.55,lowerDepth:-.68,cornerDepth:-.49}],
 ['lean',{...V,neckTension:.71,submental:-.43,jowl:-.31,jawEdge:.92,ramus:.74}]
]
for(let [key,preset]of [['male',V],['female',alt.values]]){
 for(let [index,entry]of facialPresets.entries())cases.push([key+'-expression'+index,{...preset,...entry[2]}])
}
const d=JSON.parse(fs.readFileSync('src/assets/demos.json')).find(d=>d.id==='sounds')
for(let r of R){
 fs.writeFileSync(file+r.kind+'.tri',r.conn)
 if(r.data.ID)fs.writeFileSync(file+r.kind+'.id',r.data.ID)
}
for(const [j,ctrl]of [['female',alt.values],['male',V]]){
 cases.push([j+'-blink-squint',{...ctrl,squint:.37,close:1}],[j+'-tight',{...ctrl,upperLid:-.49,lowerLid:.36,smile:.58,close:.51}])
}
for(let [name,q,t]of cases){
 let ctrl=safeShape(q),a=new Motion().evaluate(0,q,t?d:null,t||0,false)
 vol.solve(ctrl)
 for(let r of R){
  r.bind(vol,ctrl);r.pose(a,null,R[0])
  fs.writeFileSync(file+name+'.'+r.kind,r.pos)
 }
}
fs.writeFileSync(file+'inputs.json',JSON.stringify(cases))

