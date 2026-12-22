// Numerical regression of the actual public guides. Uses the same root
// remapping, contact and secondary motion implementation as the renderer.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry} from 'three'
import {unpack} from '../engine/open/assets.mjs'
import {Rig,Volume,decodeData} from '../src/rig.js'
import {safeShape} from '../src/limits.js'
import {alt} from '../src/lib/artist.js'
import {loadGuides,followScalp} from '../src/lib/scalp-follow.js'
import {hairDynamics,liveOffset} from '../src/lib/hair-motion.js'
import {hairStyles,hairKeys} from '../src/lib/groom-styles.js'
import {shirtGeometry} from '../src/wardrobe.js'
import {clothVolume} from '../src/lib/cloth-volume.js'
import {onShoulder} from '../src/lib/drape.js'
import {tieOffset} from '../src/lib/tie.js'

const dir='qa/groom/assets'
unpack(dir)
function asset(key){
 const z=gunzipSync(fs.readFileSync(dir+'/'+key+'.bin'))
 return decodeData(z.buffer.slice(z.byteOffset,z.byteOffset+z.length))
}
const rig=new Rig(asset('face')),vol=new Volume(asset('fields'))
const shirt=shirtGeometry(),cloth=clothVolume(shirt.index.array)
const positions=shirt.attributes.position.array
const bottom=positions.reduce((lo,y,i)=>i%3===1?Math.min(lo,y):lo,Infinity)
assert(bottom<=-565,'Clothing must continue behind the long hair')
cloth.refit(positions)
for(const x of [-125,0,125])for(const height of [310,370,415,455,495,545])
 for(const back of [false,true])assert(cloth.depth(x,height,back)>60,'Missing shoulder support below the collar')
const base={...alt.values}
for(const k of hairKeys)delete base[k]

function evaluate(id,variant){
 const ctrl=safeShape({...base,...hairStyles[id][1],...variant})
 vol.solve(ctrl)
 rig.bind(vol,ctrl,[])
 const C=shirt.attributes.position.array.slice()
 if(vol.posterior||vol.body)for(let i=0;i<C.length;i+=3)vol.add(C[i],C[i+1],C[i+2],C,i)
 cloth.refit(C)
 const data=asset('style'+ctrl.cutStyle),guides=loadGuides(data)
 const {head,zones,joins,points:P}=data
 assert.equal(guides.length,head.guides)
 const geometry=new BufferGeometry()
 // One vertex per centreline sample. The renderer attaches two sides
 // of a ribbon and several filaments to these same material indices.
 const size=P.length/3
 geometry.userData.pin=Uint32Array.from({length:size},(_,j)=>j)
 geometry.setAttribute('position',new BufferAttribute(Float32Array.from(P,x=>x*.01),3))
 geometry.setAttribute('direction',new BufferAttribute(new Float32Array(P.length),3))
 const motion=hairDynamics(data,[geometry],guides)
 const dress=followScalp(data,rig,[geometry])
 const d=dress(rig,ctrl,[])
 motion.refit(d)
 assert(d.every(Number.isFinite))
 // Pose by a displacement equal to each vertex position, to read the
 // material-space point selected by the live follicle binder.
 motion.roots.update({shape:rig.shape,pos:Float32Array.from(rig.shape,v=>v*2)})
 let rootError=0,pinError=0,segments=0,longest=0,reversed=0,sharp=0
 const tie=head.tie&&vol.point(...head.tie)
 const [dy,dz]=tieOffset(head.kind,ctrl.ponyHeight||0)
 // Sample free ponytails and the back panel of long cuts relative to
 // the cloth. Exclude curvature of the shoulders from the measured width.
 const levels=head.kind===3?[139,163,183,205,222,245,270,300,320]:[139,154,173,195,212]
 const profile=levels.map(height=>({height,gaps:[]}))
 const q={}
 for(let g=0;g<guides.length;g++){
   const {base,pts}=guides[g],n=pts.length,zone=zones[g]
   const pin=zone===3?Math.round(joins[g]*(n-1)/65535):-1
   let a,b,c,l=0,dx,dy0,dz0
   for(let h=0;h<n;h++){
     const j=3*(base+h)
     const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
     if(!h){
       const i=4*(g+1),r=motion.roots.texture.image.data
       rootError=Math.max(rootError,Math.hypot(x-r[i],y-r[i+1],z-r[i+2]))
     }
     if(h===pin){
       pinError=Math.max(pinError,Math.hypot(d[j]-tie[0]+head.tie[0],
        d[j+1]-tie[1]+head.tie[1]-dy,d[j+2]-tie[2]+head.tie[2]-dz))
     }
     q.x=x;q.y=y;q.z=z
     if(zone&&head.kind>2)onShoulder(q,x,y,z,y,zone,cloth)
     if(h){
       if((zone===3||zone===2&&head.kind===3)&&h>pin&&b>y&&y<=-139)for(const {height,gaps} of profile){
         if(-b<=height&&height< -y){
           const u=(height+b)/(b-y)
           const xx=a+(x-a)*u,zz=c+(q.z-c)*u
           gaps.push(-zz-94-cloth.depth(xx,height,true))
         }
       }
       const u=x-a,v=y-b,w=q.z-c,length=Math.hypot(u,v,w)
       longest=Math.max(length,longest)
       segments++
       if(h>=2&&h!==pin+1&&Math.min(l,length)>.36){
         const cosine=(u*dx+v*dy0+w*dz0)/(length*l)
         if(cosine<0)sharp++
         if(cosine<-.34)reversed++
       }
       dx=u;dy0=v;dz0=w;l=length
     }
     a=x;b=y;c=q.z
   }
 }
 const depth=profile.filter(v=>v.gaps.length>=400).map(({height,gaps})=>{
   gaps.sort((a,b)=>a-b)
   const pick=f=>gaps[Math.floor(gaps.length*f)]
   return [+height, +pick(0).toFixed(1),+(pick(.9)-pick(.1)).toFixed(1),gaps.length]
 })
 if(head.tie){
   assert(depth.length>=2,'Insufficient samples past the shoulder')
   for(const [height,clearance,width] of depth){
     assert(clearance>1,'Shoulder penetration at '+height)
     assert(width>5,'Flattened ponytail at '+height)
   }
 }
 if(head.kind===3){
   for(const [height,clearance,width] of depth){
     assert(clearance>1,'Back panel intersects the shirt at '+height)
     if(height<=245)assert(width>4,'Flattened underlayer at '+height)
   }
   if(id===16){
     const q=depth.find(a=>a[0]===245)
     assert(q&&q[2]>15,'Large waves lost their thickness over the back')
   }
   if(id===8)assert(depth.some(a=>a[0]===245&&a[2]>8),'Long hair collapsed behind the shoulders')
 }
 const speed={}
 for(let j=0;j<=20;j++){
   motion.solve({yaw:26*Math.sin(j*.081),nod:4*Math.sin(.08*j)},1/40)
 }
 assert(motion.pixels.every(Number.isFinite))
 for(let j=0;j<guides.length;j++){
   const {base,pts}=guides[j],k=pts.length-1,zone=zones[j]
   const distance=i=>Math.hypot(...[0,1,2].map(u=>liveOffset(geometry,i,u,1,false)))
   assert(distance(base)<.0001)
   if(zone===3)assert(distance(base+Math.round(joins[j]*k/65535))<.0001)
   speed[zone]=Math.max(speed[zone]||0,distance(base+k))
 }
 assert(speed[1]>.01&&speed[head.tie?3:2]>.01)
 const stroke={anchor:[67,44,-68],vec:[11,4,7],radius:79,mirror:true}
 const saved=d.slice(),changed=dress(rig,ctrl,[stroke])
 assert(changed.some((x,j)=>Math.abs(saved[j]-x)>.1))
 for(let i=0;i<guides.length;i++)for(let k=0;k<3;k++){
   const {base,pts}=guides[i],j=3*base+k
   assert(Math.abs(saved[j]-changed[j])<.0001)
   if(zones[i]===3){
     const h=j+3*Math.round(joins[i]*(pts.length-1)/65535)
     assert(Math.abs(saved[h]-changed[h])<.0001)
   }
 }
 const restored=dress(rig,ctrl,[])
 assert(restored.every((x,j)=>Math.abs(saved[j]-x)<.0001))
 motion.roots.texture.dispose();motion.texture.dispose();geometry.dispose()
 const summary={id,variant:!!variant,guides:guides.length,segments,sharp,reversed,depth,
   rootError:+rootError.toFixed(6),pinError:+pinError.toFixed(6),longest:+longest.toFixed(2)}
 console.log(JSON.stringify(summary))
 assert(rootError<.001&&pinError<.01)
 assert(reversed/segments<.00008&&sharp/segments<.001)
 assert(longest<40)
 return summary
}
const ids=process.argv.slice(2).map(Number)
const cases=ids.length?ids:[7,15,18,8,10,16,9,11,17]
const results=cases.map(k=>evaluate(k))
if(!ids.length)for(const k of [15,18,11,17])results.push(evaluate(k,
 {skullWidth:.46,crown:-.34,templeSpan:.28,neckWidth:.21,earScale:.22,frontEdge:.2,sideVolume:.28,occiput:.21}))
if(!ids.length){
 // Lowering the front layer must not detach the roots or move the tie.
 for(const k of [7,8,10,16,18])for(const t of [-1,1]){
   const setting={frontEdge:.96*t,fringeDrop:-.72*t,cornerEdge:.71*t}
   results.push({...evaluate(k,setting),...setting})
 }
 // At the front-to-temple transition a low fringe can span the gap
 // between two contact directions. Test it at two non-default volumes.
 for(const k of [7,8,10,16,18])for(const bulk of [-.56,.665]){
   const setting={frontEdge:-.96,fringeDrop:.72,cornerEdge:-.71,bulk}
   results.push({...evaluate(k,setting),...setting})
 }
 // Tucking a lock over the rim should preserve its length and attachment.
 // Check both stops as well as a left/right asymmetric comb.
 for(const k of [7,15,18,8,10,16])for(const [earReveal,sideTuck] of
      [[0,0],[1,0],[.48,k%2?-.86:.86]]){
   const sample=evaluate(k,{earReveal,sideTuck})
   if(k===15&&earReveal===0)assert.equal(sample.reversed,0,'A short curl hooks under the covered ear')
   results.push({...sample,earReveal,sideTuck})
 }
}
fs.writeFileSync('qa/groom/measurements.json',JSON.stringify(results,null,2))
console.log('Groom, anchors, comb replay and motion checked for',results.length,'cases')
