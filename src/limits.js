import {clamp}from './rig.js'
import {isPaired,sideValue} from './cranial.js'
const fields=[
 [['jawTaper','jawSlope','jawRound','chinRound','jawTurn'],1.66],
 [['malarSweep','orbitTurn','malarTurn','cheekTurn'],1.48],
 [['ramusWidth','ramusDepth','earHollow'],1.57],
 [['nasal','bridge','alar','tip','rotation'],1.49],
 [['chin','lowerFace','chinWidth','jawArc','chinOut','mandible','jawDrop','masseter','mentalPad'],1.7],
 [['malar','zygoma','temple','cheekFill','width','malarPad','buccalPad','browPad'],1.66],

 [['cornerLevel','lipCurve','lipPeak'],1.42],

 [['jawEdge','ramus','jowl','neckTension','submental','gonialShape'],1.66],
 [['innerEyeX','innerEyeY','innerFold'],1.39],
 [['upperLid','lowerLid','upperArc','lowerArc'],1.42],
 [['crown','occiput','occiputHigh','occiputLow','skullWidth'],1.86]
]
export function safeShape(v){
 const t={...v,oralSupport:v.oralSupport??v.lips??0}
 for(const [keys,h]of fields){
   const gain=d=>d>h?(h+.22*(d-h))/d:1
   const a=gain(Math.hypot(...keys.map(k=>v[k]||0)))
   if(!keys.some(k=>v[k+'Bias'])){
     if(a!==1)for(let k of keys)t[k]=(v[k]||0)*a
     continue
   }
   const sideGain=s=>gain(Math.hypot(...keys.map(k=>sideValue(v,k,s))))
   const l=sideGain(1),r=sideGain(-1)
   for(const k of keys){
     if(!isPaired(k)){t[k]=(v[k]||0)*a;continue}
     const x=sideValue(v,k,1)*l,y=sideValue(v,k,-1)*r
     t[k]=(x+y)*.5;t[k+'Bias']=(x-y)*.5
   }
 }
 if(t.eyeSize||t.eyeSizeBias){
  const orbit=s=>clamp(sideValue(t,'orbit',s)+.43*sideValue(t,'eyeSize',s),-1.12,1.12)
  const l=orbit(1),r=orbit(-1);t.orbit=(l+r)*.5;t.orbitBias=(l-r)*.5
 }
 return t
}

