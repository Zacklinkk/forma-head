// Exercise the packed observation basis with known projections. No
// detector, network, Blender inputs, learned subject IDs or browser.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {solveSPD} from '../src/lib/positive-system.js'
import {readBasis,fitBasis,referenceFeatures,transferUncertainty} from '../src/photo/gnm-shape.js'
import {genderAdjustedBase,resolveGenderState,applyGenderExtras} from '../src/photo/gender.js'
import {enrich} from '../src/photo/gnm-guide.js'
import {adjustEstimate} from '../src/photo/estimate.js'
const exact=solveSPD([4,0,1,3],[6,7],2)
assert(Math.abs(exact[0]-1)<1e-9&&Math.abs(exact[1]-2)<1e-9)
const prefix='Object.assign(globalThis.FORMA_ASSETS,'
const data=JSON.parse(readFileSync('kit/litert.js','utf8').slice(prefix.length,-3))
const doc=name=>JSON.parse(gunzipSync(Buffer.from(data[name+'.bin'],'base64')))
const basis=readBasis(doc('gnm'))
assert.equal(basis.mean.length,1989)
assert.equal(basis.modes.length,1989*76)
assert(basis.edges.length>100)
assert(basis.edges.flat().every(i=>i>=0&&i<663))
assert.throws(()=>readBasis({...doc('gnm'),B:'AA=='}))
const regression=doc('transfer')
assert.equal(regression.source.method,'gnm-v4-synthetic-residual-v1')
function sample(angle,motion){
 const w=720,h=850,x=w/2,y=313,D=880,scale=2.6
 const c=Math.cos(angle),s=Math.sin(angle)
 const xyz=Array.from(basis.mean,(v,i)=>v+.51*basis.modes[i*76]+motion*basis.modes[i*76+48])
 const glr=Array.from({length:663},(_,i)=>{
    const j=3*i,u=xyz[j],v=xyz[j+1],z=xyz[j+2],q=scale*D/(D-z*c+u*s)
    return [x+(u*c+z*s)*q,y-v*q,1.9]
 })
 const points=glr.slice(0,478).map(p=>p.slice())
 points[468]=[x-31*c*scale,y,0];points[473]=[x+31*c*scale,y,0]
 return {points,w,h,glr,mat:[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,-88,1]}
}
const front=sample(0,0),side=sample(.51,.74)
const fitted=fitBasis(basis,[front,side,{...front,synthetic:true},{...side,profile:true}])
assert.equal(fitted.views.length,2)
assert.equal(fitted.shape.length,48)
assert(Math.abs(fitted.shape[0]-.51)<.08)
for(const v of fitted.views){
 assert(v.error<.09&&v.confidence>.95)
 assert.equal(v.motion.length,28)
 const sigma=transferUncertainty(v)
 assert(sigma[1]>.5&&sigma[1]<1.15)
 const features=referenceFeatures(basis,fitted,v)
 assert.equal(features.aligned.length,1326)
 const keys=Array(113).fill('width')
 const prediction=()=>new Array(114).fill(0)
 const reference={features,confidence:1,operator:regression}
 const y=adjustEstimate(keys,prediction(),reference)
 assert(y.every(Number.isFinite)&&y.some(x=>Math.abs(x)>.00001))
 assert.deepEqual(adjustEstimate(keys,prediction(),{...reference,confidence:.12}),prediction())
}
assert(Math.abs(fitted.views[1].motion[0]-.74)<.18)
assert(Math.abs(fitted.views[0].camera[4])<.01)
assert(Math.abs(fitted.views[1].camera[4]-.51)<.01)
const sparse=sample(0,.1)
for(let j=12;j<600;j++)sparse.glr[j][0]=0
assert.equal(fitBasis(basis,[sparse]),null)
const other=sample(0,.1)
other.glr[1][0]+=210
assert.equal(fitBasis(basis,[other]),null)
const visibility=sample(.23,.17)
for(let j=12;j<74;j++)visibility.glr[j]=[0,0,1]
for(let j=100;j<116;j++)visibility.glr[j][0]+=72
const guarded=fitBasis(basis,[visibility])
assert(guarded.views[0].count<=601)
assert(Math.abs(guarded.shape[0]-.51)<.12)
front.gnmGuide={};side.gnmSigmas=[]
assert.equal(await enrich([front,side],false),null)
assert(!front.gnmGuide&&!side.gnmSigmas)
const base={feminine:0,photoFeminine:0,lashLength:-.21}
const selected=resolveGenderState('auto',{isFemale:true,confidence:.98,targetFeminine:1})
const next=genderAdjustedBase(base,selected)
assert.equal(next.feminine,1)
assert.equal(next.photoFeminine,0)
assert(next.browThick<0)
assert.equal(applyGenderExtras({},base,next,1).feminine,1)
assert.equal(applyGenderExtras({},base,next,.4).feminine,.4)
assert.equal(genderAdjustedBase(base,selected,[false,true,true,false]).feminine,0)
assert.equal(genderAdjustedBase(next,resolveGenderState('male',null)).feminine,0)
assert.equal(resolveGenderState('auto',{confidence:.21},1).fallback,true)
console.log('GNM packed basis, pose, shared shape, local expressions, visibility, residual and rig selection passed')
