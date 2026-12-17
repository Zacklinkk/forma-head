import fs from'node:fs'
import {gunzipSync}from'node:zlib'
import {decodeData,Volume,Rig}from'../src/rig.js'
import {moveEdges,edgeKeys}from'../src/lib/hairline.js'
import {followScalp}from'../src/lib/scalp-follow.js'
import {alt,second,revision}from'../src/lib/artist.js'
import {safeShape}from'../src/limits.js'
import {strict as assert}from'node:assert'
const open=k=>decodeData(new Uint8Array(gunzipSync(fs.readFileSync('build/'+k+'.bin'))).buffer)
const s=new Rig(open('face')),v=new Volume(open('fields'))
const root='build/hairlines'
fs.mkdirSync(root,{recursive:true})
const report=[]
fs.writeFileSync(root+'/skin.u32',s.conn)
for(let kind=0;kind<6;kind++){
 const d=open(kind?'style'+kind:'groom')
 const base=kind>=2?alt.values:{...second.values,...revision}
 const large={...base,foreheadHeight:.55,skullWidth:.79,temple:.49,occiput:.47,occiputHigh:.61,ears:.29,neckWidth:.4}
 const small={...base,foreheadHeight:-.65,skullWidth:-.7,temple:-.58,occiput:-.43,occiputHigh:-.66,ears:-.44}
 const options={...Object.fromEntries(edgeKeys.map(k=>[k,{[k]:1}])),high:{frontEdge:1,cornerEdge:1,centerPeak:-.8,napeEdge:.93,sideburns:-.76},low:{frontEdge:-1,cornerEdge:-.8,centerPeak:1,napeEdge:-1,sideburns:1}}
 const pins=new Uint32Array(d.head.guides)
 for(let i=0,j=d.head.cap;i<pins.length;i++){pins[i]=j;j+=d.style[7*i]}
 const g={userData:{pin:pins},attributes:{position:{array:new Float32Array(pins.length*3),count:pins.length},direction:{array:new Float32Array(pins.length*3)}}}
 for(let i=0;i<pins.length;i++)for(let k=0;k<3;k++)g.attributes.position.array[i*3+k]=d.points[3*pins[i]+k]*.01
 const update=followScalp(d,s,[g])
 for(const [name,c]of Object.entries(options)){
   const big=name==='high',little=name==='low',cfg=big?large:little?small:base
   const t=safeShape(cfg)
   v.solve(t);s.bind(v,t)
   update(s,t)
   const before=g.attributes.position.array.slice()
   let count=0,high=0,mean=0,n=0,roots=g.attributes.position.array
   const delta=update(s,{...t,...c})
   assert.ok(delta.every(Number.isFinite))
   let max=0
   for(let j=0;j<roots.length;j+=3){
    let dist=Math.hypot(roots[j]-before[j],roots[j+1]-before[j+1],roots[j+2]-before[j+2])
    if(dist>.05){high=Math.max(high,dist);count++;mean+=dist}
   }
   if(big||little){
    const key=kind+'-'+name
    fs.writeFileSync(root+'/'+key+'.skin',s.shape)
    fs.writeFileSync(root+'/'+key+'.roots',roots)
   }
   update(s,t)
   for(let i=0;i<roots.length;i++)assert.equal(roots[i],before[i])
   report.push({name,kind,count,high,mean:mean/Math.max(1,count)})
 }
 console.log('reanchored',kind,report.filter(t=>t.kind===kind).map(t=>t.name+' '+t.count+'/'+t.high.toFixed(1)).join(' '))
}
fs.writeFileSync('qa/hairline.json',JSON.stringify(report,null,2))
