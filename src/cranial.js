// Shared posterior skull, cervical and ocular support fields.
// A small number of analytical coordinates continue past the facial FEM lattice.
import {sideKeys,planes,sideAmounts}from './lib/facial-planes.js'
export const freeKeys=['malarX','cheekX','cheekY','templeY','jawRound','chinRound','lobeX','earTopX','earRimY','mouthLevel','noseRootX','noseRootY']
export const vaultKeys=[...freeKeys,...sideKeys,'crown','skullWidth','occiput','occiputHigh','occiputLow','nape','neckLength','neckWidth','neckDepth','neckFront','throat','neckLean','foreheadHeight','foreheadDepth','eyeLevel','browSpan','browHeight','browBody','noseOffset','lipOffset','chinOffset','lowerHeight','midHeight']
export const auricleKeys=['earScale','earUp','earForward','earTop','earTilt','earWidth','earLobe','earRim','earBowl','earRoot','helixTurn','earJoin','earFold','earTragus','earCrease']
export const orbitKeys=['innerEyeX','innerEyeY','outerEyeX','upperLid','lowerLid','upperArc','lowerArc','innerFold','browInner','browArch','browTail','browLength','underEye']
export const noseKeys=['wingY','wingZ','nostril','rootWidth','noseLength','tipWidth','columella']
export const borderKeys=['jawEdge','ramus','neckTension','jowl','submental','gonialShape','cheekLower']
export const dentalKeys=['incisors','toothDepth','biteDepth']
export const lipKeys=['cornerDepth','lipSupport','oralSupport','upperLip','lowerLip','upperDepth','lowerDepth']
export const canthalKeys=['eyeSize','upperLid','lowerLid','upperArc','lowerArc']
import {browKeys} from './lib/brow-curve.js'
export const trimKeys=[...browKeys,'browThick','browDensity','browLight','browBend','browReach','browTailFine','lashLength','lashCurl','lashDensity','lashWidth','lashLower']
export const pairs=[...sideKeys,...freeKeys.slice(0,5),...freeKeys.slice(6,9),...trimKeys,'eyeLevel','browSpan','browHeight','browBody','orbit','spacing','malar','zygoma','browBone','mandible','jawDrop','jawArc','lowerFace','alar','malarPad','buccalPad','cheekFill','masseter','temple','ears','cornerLevel','cornerDepth','lipSide','mouthWidth','upperLip','lowerLip','upperDepth','lowerDepth','eversion','lowerEversion','lipPeak','eyeSize','eyeDepth','slant','irisSize',...auricleKeys,...orbitKeys,'wingY','wingZ','nostril','jawEdge','ramus','jowl','gonialShape','cheekLower','occiput','skullWidth','neckWidth']
export const isPaired=k=>pairs.includes(k)
export function sideValue(values,k,sign=0){return (values[k]||0)+(values[k+'Bias']||0)*sign}
export function bilateral(V,k,sign,amount){
 if(!sign||!isPaired(k)){V[k]=amount;if(isPaired(k))V[k+'Bias']=0;return}
 let other=sideValue(V,k,-sign)
 V[k]=(amount+other)*.5
 V[k+'Bias']=sign*(amount-other)*.5
}
const S=(a,b,x)=>{let f=Math.min(1,Math.max(0,(x-a)/(b-a)));return f*f*(3-2*f)}
const bell=q=>Math.exp(-.5*q*q)
export function broad(c,x,y,z,P,i=0) {
 const abs=Math.abs(x),side=Math.sign(x)*S(0,16,abs)
 let dx=0,dy=0,dz=0
 // Broad translations use the same material coordinates in the face,
 // socket, internal atlas, teeth, eyes and mouth return surfaces.
 if(y>-133&&y<76&&z> -93&&abs<88){
  const face=S(-86,-9,z)*S(77,55,abs)
  const orbital=S(-34,-9,y)*S(30,13,y)*S(6,19,abs)*S(66,42,abs)*S(-44,7,z)
  const lev=c.eyeLevel+side*c.eyeLevelBias
  dy+=3.55*lev*orbital
  const brow=bell((abs-32.)/21)*S(4,16,y)*S(42,27,y)*S(1,14,z)*S(3,13,abs)
  dx+=side*(c.browSpan+side*c.browSpanBias)*5.12*brow
  dy+=(c.browHeight+side*c.browHeightBias)*4.28*brow
  dy+=(c.browBody+side*c.browBodyBias)*.49*(y-21.86)*brow
  const nose=S(-61,-44,y)*S(12,-26,y)*S(35,10,abs)*S(4,25,z)
  dx+=c.noseOffset*4.71*nose
  const oral=S(-99,-80,y)*S(-41,-63,y)*S(54,23,abs)*S(-8,17,z)
  dx+=c.lipOffset*4.64*oral
  const mental=S(-71,-105,y)*S(62,26,abs)*S(-44,8,z)*S(-133,-114,y)
  dx+=c.chinOffset*5.48*mental
  // Independent vertical proportions, tapered into the cheeks and underjaw.
  const mid=S(1,-48,y)*S(-116,-50,y),lower=S(-47,-108,y)*S(-143,-119,y)
  dy-=(mid*c.midHeight*5.53+lower*c.lowerHeight*5.96)*face*S(-133,-114,y)
 }
 if(y>-132&&y<83&&z>-136&&z<47&&c.free){
  // Wide, smoothly overlapping support fields evaluated in the same rest
  // frame for the skin, underlying attachments, teeth and bony landmarks.
  if(abs>4&&z>-65){
   const L=k=>c[k]+side*c[k+'Bias']
   const pad=bell((abs-43.)/18)*bell((y+51.)/25.)*S(-49.,8.,z)*S(6.,26.,abs)*S(-119.,-96.,y)
   dx+=side*(4.84*L('cheekX')*pad+4.23*L('malarX')*bell((abs-45.)/18)*bell((y+25.)/15.)*S(-52.,3.,z))
   dy+=4.3*L('cheekY')*pad+5.1*L('templeY')*bell((y-24.)/21.)*S(-65.,-27.,z)*S(46.,69.,abs)
  }
  if(y<-56&&z>-84){
    const upper=S(-62.,-103.,y)*S(-132.,-114.,y)*S(-45.,12.,z)*S(61.,24.,abs)
    // Round the corners either side of the chin without narrowing the
    // whole mouth or shrinking the height of its central point.
    const roll=c.chinRound*upper
    dy+=roll*(3.65*bell((abs-20.)/9.)-1.67*bell(x/8.4))
    dx-=side*roll*(2.45*bell((abs-22.)/8.4))
    const edge=(c.jawRound+side*c.jawRoundBias)*S(-56.,-84.,y)*S(-121.,-98.,y)*S(1.,-18.,z)*S(-84.,-57.,z)*S(23.,49.,abs)
    dx-=side*edge*3.7*bell((y+79.)/10.)
    dy+=3.8*edge*bell((abs-54.)/8.)
  }
  if(y<26&&y>-68&&abs>49&&z<-37){
   const a=S(49.,74.,abs)*S(-132.,-96.,z)*S(-37.,-58.,z)*S(-68.,-48.,y)*S(26.,11.,y)
   dx+=side*a*((c.lobeX+side*c.lobeXBias)*6.*S(-24.,-44.,y)+(c.earTopX+side*c.earTopXBias)*6.5*S(-26.,6.,y))
   dy+=a*4.61*(c.earRimY+side*c.earRimYBias)*bell((y+16.)/11.)
  }
  const nose=bell(x/8.)*S(-37.,-8.,y)*S(17.,2.,y)*S(-13.,14.,z)
  dx+=nose*c.noseRootX*3.8;dy+=nose*c.noseRootY*3.63
  dy+=5.*c.mouthLevel*S(-110.,-83.,y)*S(-36.,-61.,y)*S(56.,23.,abs)*S(-27.,11.,z)
 }
 if(y>-42||z<-50){
  const crown=S(4,104,y),back=S(-65,-156,z),half=S(-111,-36,y)
  const width=(c.skullWidth||0)+side*(c.skullWidthBias||0)
  dx+=x*width*.136*S(-42,48,y)*S(19,-40,z)
  const fore=S(13,65,y)*S(-63,4,z)*S(76,44,abs)
  dy+=c.crown*15.2*crown+c.foreheadHeight*9.1*fore
  dz+=c.foreheadDepth*7.8*fore
  const occ=(c.occiput||0)+side*(c.occiputBias||0)
  dz-=16.9*occ*back*half
  dz-=12.2*c.occiputHigh*back*bell((y-52)/34.)+11.1*c.occiputLow*back*bell((y+37)/27.)
  dx+=x*.057*back*half*occ
  dy+=(2.3*c.occiputHigh-2.62*c.occiputLow)*back*half
 }
 if(y< -46){
  const around=S(-46,-94,y)*S(-222,-154,y)*S(98,49,abs)
  const neck=around*S(-7,-48,z)
  const trap=around*S(-88,-141,z)
  dx+=(c.neckWidth+side*c.neckWidthBias)*x*.177*neck
  dz+=(z+91)*.155*c.neckDepth*neck-7.8*trap*c.nape
  const sub=around*bell((z+36)/21)*bell(x/38)*S(-96,-122,y)
  dz+=sub*7.7*c.neckFront
  dz-=c.neckLean*14.5*S(-85,-190,y)
  dy-=c.neckLength*21.1*S(-69,-189,y)*(.29+.71*S(18,-48,z))
 }
 P[i]+=dx;P[i+1]+=dy;P[i+2]+=dz
 if(c.leftPlane)planes(c,x,y,z,P,i)
}
export function broadControls(c){
 const d={}
 for(let k of vaultKeys){d[k]=c[k]||0;d[k+'Bias']=c[k+'Bias']||0}
 if(sideKeys.some(k=>d[k]||d[k+'Bias'])){d.leftPlane=sideAmounts(d,-1);d.rightPlane=sideAmounts(d,1)}
 d.free=freeKeys.some(k=>d[k]||d[k+'Bias'])
 return d
}
export function jawDepth(values,x,y,z,id){
 const upper=(id>=31&&id<=44)||id===59,lower=(id>=45&&id<=58)||id===60
 if(!upper&&!lower)return [0,0]
 // Shift the whole dentition at the occlusal plane, preserving individual crown heights.
 const yOffset=(values.incisors||0)*1.87
 return [yOffset,(values.toothDepth||0)*2.2+(values.biteDepth||0)*(upper?1.02:-.89)]
}
