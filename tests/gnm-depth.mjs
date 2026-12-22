// Numerical regression of the public depth prior. All inputs below are
// derived from the distributed rig and synthetic training statistics.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Rig,decodeData} from '../src/rig.js'
import {fieldBasis} from '../src/photo/field.js'
import {bound} from '../src/photo/learned.js'
import {readSupport,supportDepth,supportWeight} from '../src/photo/gnm-depth.js'

function unpack(file,key){
 const js=readFileSync('kit/'+file+'.js','utf8')
 const packed=JSON.parse(js.slice('Object.assign(globalThis.FORMA_ASSETS,'.length,-3))
 return gunzipSync(Buffer.from(packed[key+'.bin'],'base64'))
}
const raw=JSON.parse(unpack('litert','gnm')).depth
const ref=readSupport(raw),pop=ref.population
assert.equal(ref.mean.length,5023*3)
assert.equal(ref.triangles.length,9728*3)
assert.equal(ref.delta.length,48*ref.mean.length)
assert.equal(readSupport(undefined),null)
assert.throws(()=>readSupport({...raw,step:[]}))
assert.throws(()=>readSupport({...raw,xyz:'AQA='}))
assert.throws(()=>readSupport({...raw,population:{...pop,band:0}}))
assert(pop.rows>=1100&&pop.rows<=1536)
assert.equal(supportWeight(pop,pop.center),0)
assert.equal(supportWeight(pop,[NaN,...pop.center]),0)

// Unwhiten a known score without the test set or any photograph.
function head(score){
 const delta=Array(48).fill(0)
 for(let j=0;j<48;j++){
    let v=(j%2?1:-1)*score/Math.sqrt(48)
    for(let k=0;k<j;k++)v-=pop.inverse[j*48+k]*delta[k]
    delta[j]=v/pop.inverse[j*48+j]
 }
 return pop.center.map((x,j)=>x+delta[j])
}
assert(Math.abs(supportWeight(pop,head(pop.extent+pop.band/2))-.5)<1e-6)
const shape=head(pop.extent+pop.band+.2)
assert.equal(supportWeight(pop,shape),1)
const skin=unpack('body','face')
const {rest}=new Rig(decodeData(skin.buffer.slice(skin.byteOffset,skin.byteOffset+skin.length)))
const field=fieldBasis()
const base={...field,coeff:field.nodes.map((_,i)=>[.018*Math.cos(i),.02*Math.sin(i),0])}
const vertices=Float64Array.from(rest)
for(let j=0;j<vertices.length;j+=3){
 const x=vertices[j],y=vertices[j+1]
 vertices[j+2]+=4.5*Math.exp(-(x*x+(y+40)**2)/320)
}
const experiment={ref,rest,field,shape,confidence:1,vertices,warp:base}
for(const modify of [{confidence:.18},{shape:pop.center},{gain:0},{vertices:[]},{shape:[1]},{ref:null},{shape:[Infinity,...shape]}])
 assert.equal(supportDepth({...experiment,...modify}),null)
const fit=supportDepth(experiment)
assert(fit&&fit.after<fit.before&&fit.n>=250)
const {coeff}=fit.warp
assert(Math.max(...coeff.map(p=>Math.abs(p[2])))>.05)
const checked=bound(fit.warp)
for(let i=0;i<field.nodes.length;i++){
 assert.deepEqual(coeff[i].slice(0,2),base.coeff[i].slice(0,2))
 assert(coeff[i].every(Number.isFinite))
 assert(Math.abs(checked.coeff[i][2]-coeff[i][2])<1e-4)
 const [x,y,z]=field.nodes[i]
 const mate=field.nodes.findIndex(p=>p[0]===-x&&p[1]===y&&p[2]===z)
 if(mate!==-1)assert.equal(coeff[i][2],coeff[mate][2])
}
assert(base.coeff.every(p=>p[2]===0))
// No per-view mouth, blink or gaze coefficients feed this neutral surface.
assert.deepEqual(supportDepth({...experiment,shape:[...shape,...Array(28).fill(.8)]}).warp,fit.warp)
const shifted=Float64Array.from(vertices,(v,i)=>v+[1,-1,2][i%3])
const moved=supportDepth({...experiment,vertices:shifted})
assert(moved&&Math.abs(moved.after-fit.after)<.15)
console.log('GNM depth, sampling, symmetry, XY preservation, safety and expression separation',fit.n,fit.before.toFixed(3),fit.after.toFixed(3))
