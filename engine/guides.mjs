// Native curve library. Build after tests/guide-quality.mjs to reuse the
// audited fitted centrelines. Apply the same final cloth contact as WebGL.
import {readFileSync as read,writeFileSync as write,mkdirSync}from'node:fs'
import {gunzipSync}from'node:zlib'
import * as T from 'three'
import {decodeData,Rig,Volume} from '../src/rig.js'
import {safeShape}from '../src/limits.js'
import {second,revision,alt}from'../src/lib/artist.js'
import {hairStyles,salonOrder}from'../src/lib/groom-styles.js'
import {clothVolume}from'../src/lib/cloth-volume.js'
import {onShoulder}from'../src/lib/drape.js'
import {shirtGeometry}from'../src/wardrobe.js'
import {makeEyes}from'../src/features.js'
import {secondary}from './blend_accessories.mjs'
import assert from'node:assert/strict'
const file=k=>decodeData(new Uint8Array(gunzipSync(read('build/'+k+'.bin'))).buffer)
const face=new Rig(file('face')),vol=new Volume(file('fields'))
vol.solve({});face.bind(vol,{})
const brow=secondary(face,new Rig(file('oral')),file('brows')).find(x=>x.name==='Brows')
const q=new T.Vector3(),garment=shirtGeometry(),eyes=makeEyes(new T.Group(),{})
const cloth=clothVolume(garment.index.array)
const root='build/native/'
mkdirSync(root,{recursive:true})
const save=(name,array)=>write(root+name,array)
const input=(name,type)=>{
 const x=read('build/gcheck/'+name)
 return new type(x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength))
}
const triangles=face.conn,UV=face.data.UV,map=new Map()
function key(x,y,z){return x+face.n*(y+face.n*z)}
const uv=new Float32Array(2*triangles.length)
for(let k=0;k<triangles.length;k++){
 uv[2*k]=UV[2*face.tris[k]]/65535;uv[2*k+1]=1-UV[2*face.tris[k]+1]/65535
 if(k%3===0)map.set(key(triangles[k],triangles[k+1],triangles[k+2]),k)
}
save('skin.f',triangles);save('uv.f',uv)
save('shirt.f',Uint32Array.from(garment.index.array))
save('brows.f',Uint32Array.from(brow.index))
const out={heads:[],grooms:[],order:salonOrder}
for(let [j,entry] of [0,7].entries()){
 const c=safeShape(j?alt.values:{...second.values,...revision})
 vol.solve(c);eyes.bind(vol,c)
 const skin=input(entry+'.skin',Float32Array)
 save(j+'.skin',skin)
 save(j+'.brows',brow.get(skin,null,'',c))
 const P=garment.attributes.position.array.slice()
 if(vol.posterior||vol.body)for(let k=0;k<P.length;k+=3)vol.add(P[k],P[k+1],P[k+2],P,k)
 save(j+'.shirt',P)
 out.heads.push(eyes.eyes.map(e=>[...e.position.toArray(),...e.scale.toArray(),e.material.uniforms.irisScale.value]))
}
for(let kind=0;kind<=5;kind++){
 const data=file(kind?'style'+kind:'groom')
 const I=data.support,U=data.uvBary,top=data.head.cap
 for(let [id,[title,ctrl]] of hairStyles.entries()){
  if((ctrl.cutStyle||0)!==kind)continue
  const h=kind>=2?1:0,meta=input(id+'.meta',Uint32Array),count=meta.length/3
  assert.equal(count,data.head.guides)
  const skin=input(id+'.skin',Float32Array)
  const sup=read(root+h+'.skin');assert.ok(Buffer.from(skin.buffer).equals(sup),'wrong base for style '+id)
  const shirt=read(root+h+'.shirt')
  cloth.refit(new Float32Array(shirt.buffer,shirt.byteOffset,shirt.byteLength/4))
  const P=input(id+'.lines',Float32Array),roots=new Float32Array(count*2)
  const flags=new Int32Array(count*5),strength=new Float32Array(count)
  let worst=0
  for(let g=0;g<count;g++){
    const start=meta[3*g],a=start*3,n=meta[3*g+1],tie=meta[3*g+2],zone=data.zones?.[g]||0
    const u=U[2*start]*.0001,v=U[2*start+1]*.0001
    const ix=map.get(key(I[a],I[a+1],I[a+2]))
    assert.notEqual(ix,undefined,'root '+id+'/'+g)
    for(let r=0;r<2;r++)roots[2*g+r]=u*uv[2*ix+r]+v*uv[2*ix+r+2]+(1.-u-v)*uv[2*ix+r+4]
    for(let j=0;j<3;j++)worst=Math.max(worst,Math.abs(P[a+j]-skin[3*I[a]+j]*u-skin[3*I[a+1]+j]*v-skin[3*I[a+2]+j]*(1-u-v)))
    const m=kind===2||kind===3?a+3*Math.floor(.52*n):a
    const side=P[m+2]<-120?3:Math.abs(P[m])>49&&P[m+1]<64?2:1
    flags.set([n,tie,side,ix/3,data.clusters?.[g]??g],5*g)
    strength[g]=data.style[7*g+1]
    if(kind>2&&zone)for(let j=0;j<n;j++){
      const i=a+3*j
      q.fromArray(P,i)
      onShoulder(q,q.x,q.y,q.z,q.y,zone,cloth).toArray(P,i)
    }
  }
  assert.ok(worst<.0001)
  save(id+'.points',P.subarray(top*3));save(id+'.rootUV',roots)
  save(id+'.flags',flags);save(id+'.width',strength)
  const entry={id,kind,title,head:h,count,points:P.length/3-top,error:worst}
  out.grooms.push(entry);console.log(id,title,count,entry.points,worst.toFixed(6))
 }
}
save('data.json',JSON.stringify(out,null,2))
