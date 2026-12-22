import {tieOffset}from './tie.js'
import {volumePath}from './volume-path.js'
import {clearNape}from './short-curl.js'
import {styleGuides}from './groom-pipeline.js'
import {guideDepth}from './hair-depth.js'
import {combTie}from './dressing.js'
import {inflation}from './blowout.js'
import {curveSpacing} from './comb-contact.js'
import {contactField} from './hair-contact.js'
import {relaxCurves,lockKeys}from './locks.js'
// Material attachment of each guide sample to the scalp. The bundled centreline
// is kept in a reference frame, so repeatedly switching presets has no drift.
import {smooth,clamp} from '../rig.js'
import {combKernel}from './comb.js'
import {flowKeys}from './hair-flow.js'
import {Vector3} from 'three'
export function loadGuides(data){
 const curves=[],meta=data.style
 let j=data.head.cap
 if(!meta||meta.length!==data.head.guides*7)throw Error('发束与头皮版本不一致')
 for(let a=0;a<meta.length;a+=7){
   let base=j,pts=[]
   for(let k=0;k<meta[a];k++){let i=j++*3;pts.push(new Vector3(.01*data.points[i],.01*data.points[i+1],.01*data.points[i+2]))}
   curves.push({pts,base,width:meta[a+1],slot:meta[a+2],free:meta[a+3],bank:meta[a+4],twist:meta[a+5],tint:meta[a+6]})
 }
 if(j*3!==data.points.length)throw Error('引导线索引与头皮版本不一致')
 return curves
}
export function followScalp(data,skin,objects){
 const {support:I,uvBary:W,points:p}=data
 const diff=new Float32Array(p.length),n=p.length/3
 for(let geo of objects){
   geo.userData.basePositions=geo.attributes.position.array.slice()
   if(geo.userData.pin.length!==geo.attributes.position.count)throw Error('毛发锚点数量不匹配')
 }
 let before=null,history='',base=null
 let lastRegistration,lastSculpt,epoch=0
 const layered=(data.head.kind||0)>=2
 const lift=layered?volumePath(data,diff):null
 const staticKeys=[...flowKeys,...lockKeys].filter(k=>!layered||k!=='bulk')
 const applyComb=combKernel(data),contact=contactField(data),light=guideDepth(data,objects)
 const updated=new Float32Array(p.length)
 // Rotate the card and the individual flyaways as the tangent changes.
 const frames=layered?new Float32Array(4*n):null
 const turns=data.head.kind?null:new Float32Array(data.head.guides*4)
 const anchors=turns?new Uint16Array(n):null
 if(turns){
   let first=data.head.cap
   for(let g=0;g<data.style.length;g+=7){
     anchors.fill(g/7,first,first+data.style[g]);first+=data.style[g]
   }
 }
 return function bind(S=skin,ctrl={},combs=[]){
  const fit=ctrl.hairFit||0,flank=ctrl.sideVolume||0,rear=ctrl.backVolume||0,frizz=ctrl.crownVolume||0
  const kind=data.head.kind||0
  const length=ctrl.hairLength||0,curl=ctrl.wave||0,ponytail=ctrl.ponyHeight||0
  // Sliders alone do not identify a fitted head. Volume solves compile a
  // registration function by value. Rig.bind creates new settings for every
  // sculpt pass, even when the caller mutates the same brush in place.
  const registration=S.volume?.character
  const sculpt=S.sculpted?S.settings:null
  if(registration!==lastRegistration||sculpt!==lastSculpt||(S.sculpted&&!sculpt)){
     epoch++
     lastRegistration=registration
     lastSculpt=sculpt
  }
  const skinKey=[epoch,['templeSpan','templeSpanBias','earHollow','ramusWidth','malarSweep','orbitTurn','ramusDepth','malarSweepBias','orbitTurnBias','jawSlope','jawTaper','earFold','earCrease','earTragus','feminine','crown','skullWidth','occiput','occiputHigh','occiputLow','nape','neckLength','neckWidth','neckDepth','neckLean','temple','width','foreheadHeight','foreheadDepth','browPad','browBone','browSpan','browHeight','browBody','browHeightBias','browSpanBias','browBodyBias','eyeLevel','eyeLevelBias','browInner','browArch','browTail','skullWidthBias','neckWidthBias','occiputBias','templeBias','ears','earRim','earUp','earScale','earTop','earTilt','earForward','earWidth','earRimBias','earUpBias','earScaleBias','earTopBias','earTiltBias','earForwardBias','earWidthBias','earsBias','earRimY','earRimYBias','earTopX','earTopXBias','templeY','templeYBias'].map(k=>ctrl[k]||0)].join(',')
  const signature=[...staticKeys.map(k=>ctrl[k]||0),length,curl,ponytail,fit,flank,rear,frizz,skinKey].join(',')
  const strokes=combs.length?JSON.stringify(combs):''
  const key=(layered?(ctrl.bulk||0)+'|':'')+strokes
  const unchanged=before===signature
  if(unchanged&&key===history)return
  history=key
  if(unchanged&&base)diff.set(base)
  else{
  before=signature
  const P=S.shape,R=S.rest
  let nextRoot=data.head.cap,nextStyle=0
  for(let i=0,j=0;i<n;i++,j+=3){
   let a=3*I[j],b=3*I[j+1],c=3*I[j+2],u=W[2*i]*.0001,v=W[2*i+1]*.0001,h=1-u-v
   const pinned=i===nextRoot
   if(pinned){
    nextRoot+=data.style[nextStyle];nextStyle+=7
   }
   let X=p[j]*.01,Y=p[j+1]*.01,Z=p[j+2]*.01
   let lift=0
   if((fit||flank||rear||frizz)&&i>=data.head.cap){
    lift=-.295*fit+.39*flank*smooth(37,73,Math.abs(X))*smooth(111,48,Y)+.34*rear*smooth(-108,-173,Z)+.286*frizz*smooth(56,119,Y)
    if(data.head.kind>1&&Y<22){
     lift*=.19+.81*smooth(-97.,34.,Y)
    }
    lift=clamp(lift,-.61,.6)
   }
   for(let t=0;t<3;t++){
    const rest=u*R[a+t]+v*R[b+t]+h*R[c+t],now=u*P[a+t]+v*P[b+t]+h*P[c+t]
    // Transport the free volume with the *scale* as well as the shift of its
    // support. An expanded parietal arc also expands the space between hairs.
    const ext=t===0?rest:t===1?rest-12:rest+74
    const expansion=clamp((now-rest)*ext/(ext*ext+280),-.27,.32)
    // The scalp sample is more precise than a packed point. Preserve
    // its barycentric position exactly when the rest of a lock is puffed out.
    diff[j+t]=pinned?now-.01*p[j+t]:now-rest+((1.+lift)*(1.+expansion)-1.)*(.01*p[j+t]-rest)
   }
  }
  if(kind>0){
   let vi=data.head.cap
   const tie=data.head.tie,seat=tie&&S.volume?.point(...tie)
   const [dy,dz]=tieOffset(kind,ponytail)
   for(let n=0;n<data.style.length;n+=7){
    const zone=data.zones[n/7],join=data.joins[n/7]/65535,sz=data.style[n]
    const base=vi*3,vary=data.style[n+6]
    for(let m=0;m<sz;m++,vi++){
     let i=vi*3,t=m/(sz-1),free=smooth(join,1.,t),end=smooth(.0,.83,t)
     let x=p[i]*.01,y=p[i+1]*.01,z=p[i+2]*.01
     if(kind===1){
       const add=.48*length
       for(let k=0;k<3;k++)diff[i+k]+=add*(p[i+k]-p[base+k])*.01
     }
     if(zone===3){
       const tip=smooth(join-.113,join,t)
       for(let k=0;k<3;k++)diff[i+k]+=tip*(seat[k]-tie[k]-diff[i+k])
       diff[i+1]+=tip*(dy-length*61.*free)
       diff[i+2]+=tip*dz
     }else if(zone>0){
       for(let k=0;k<3;k++)diff[i+k]*=1.-.86*free
       diff[i+1]-=length*(kind===2?40.:62.)*free
     }

    }
   }
  }
  styleGuides(data,S,ctrl,diff,objects,turns)
  if(layered)curveSpacing(data.head,data.style,data.joins,data.zones,p,diff)
  if(base)base.set(diff)
  }
  if((combs.length||layered)&&!base)base=diff.slice()
  // Tightly curled hair keeps a larger gap between the outer layer
  // and the lining as it bends over a shoulder.
  const rolls=kind===3?smooth(.29,.92,.58*(ctrl.barrel||0)+.42*(ctrl.wave||0)):0
  function settle(value){
    if(layered){diff.set(base);inflation(data,diff,value)}
    applyComb(diff,combs)
    clearNape(data,S,ctrl,diff)
    combTie(data,diff)
    relaxCurves(data,diff,2)
    if(S.conn){
      contact(diff,S,skinKey)
      relaxCurves(data,diff,6)
      contact(diff,S,skinKey)
      if(kind!==1){relaxCurves(data,diff,3);contact(diff,S,skinKey,true,rolls)}
    }
  }
  if(lift)lift(ctrl.bulk||0,strokes,unchanged,settle,S.conn?(mode='bend')=>contact(diff,S,skinKey,mode,rolls):null)
  else settle(0)
  light?.(diff)
  // Use the direction of the displaced shaft for the highlight, too.
  // Otherwise a bent lock still reflects light in the old comb direction.
  let head=data.head.cap
  for(let g=0;g<data.style.length;g+=7){
   const last=head+data.style[g]-1
   for(let k=head;k<=last;k++){
     const i=3*k,l=k===head?i:i-3,r=k===last?i:i+3
     const x=(p[r]-p[l])*.01+diff[r]-diff[l]
     const y=(p[r+1]-p[l+1])*.01+diff[r+1]-diff[l+1]
     const z=(p[r+2]-p[l+2])*.01+diff[r+2]-diff[l+2]
     const len=1/Math.sqrt(x*x+y*y+z*z+1e-14)
     updated[i]=x*len;updated[i+1]=y*len;updated[i+2]=z*len
     if(frames){
       const a=p[r]-p[l],b=p[r+1]-p[l+1],c=p[r+2]-p[l+2]
       // Shortest arc from the material tangent to the edited tangent.
       let u=b*z-c*y,v=c*x-a*z,w=a*y-b*x
       let h=Math.sqrt(a*a+b*b+c*c)/len+a*x+b*y+c*z
       if(h<1.e-6){
         const swap=Math.abs(a)>Math.abs(c)
         u=swap?-b:0;v=swap?a:-c;w=swap?0:b;h=0
       }
       const inv=1/Math.sqrt(h*h+u*u+v*v+w*w+1.e-12)
       frames[4*k]=u*inv;frames[4*k+1]=v*inv;frames[4*k+2]=w*inv;frames[4*k+3]=h*inv
     }
   }
   head=last+1
  }
  for(const g of objects){
   g.userData.styled=true
   const reorient=turns&&!!(ctrl.combAcross||ctrl.combBack)
   const direction=g.attributes.direction.array
   const pins=g.userData.pin,src=g.userData.basePositions,d=g.attributes.position.array
   for(let i=0,j=0;i<pins.length;i++,j+=3){
    let m=3*pins[i]
    if(pins[i]>=data.head.cap){
      direction[j]=updated[m];direction[j+1]=updated[m+1];direction[j+2]=updated[m+2]
    }
    d[j]=src[j]+diff[m];d[j+1]=src[j+1]+diff[m+1];d[j+2]=src[j+2]+diff[m+2]
    if(frames&&pins[i]>=data.head.cap){
      const t=4*pins[i],u=frames[t],v=frames[t+1],w=frames[t+2],h=frames[t+3]
      const x=src[j]-.01*p[m],y=src[j+1]-.01*p[m+1],z=src[j+2]-.01*p[m+2]
      const a=2*(v*z-w*y),b=2*(w*x-u*z),c=2*(u*y-v*x)
      d[j]+=h*a+v*c-w*b;d[j+1]+=h*b+w*a-u*c;d[j+2]+=h*c+u*b-v*a
    }
    if(reorient&&pins[i]>=data.head.cap){
      const r=anchors[pins[i]]*4,w=turns[r+3]
      if(!w)continue
      const x=turns[r],y=turns[r+1],z=turns[r+2]
      const a=(src[j]-.01*p[m])/75,b=(src[j+1]-.01*p[m+1])/97,c=(src[j+2]-.01*p[m+2])/98
      const tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a)
      d[j]+=75*(w*tx+y*tz-z*ty)
      d[j+1]+=97*(w*ty+z*tx-x*tz)
      d[j+2]+=98*(w*tz+x*ty-y*tx)
    }
   }
   g.attributes.position.needsUpdate=g.attributes.direction.needsUpdate=true
  }
  return diff
 }
}
