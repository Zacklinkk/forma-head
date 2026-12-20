import {estimate}from './estimate.js'
import {getRegion}from './model.js'
import {clamp,smooth}from '../rig.js'
import {commonBand}from '../tuning.js'

const offset=new Set(['noseRootX','noseOffset','lipOffset','chinOffset'])
const depthIndex={bridge:'nose',tip:'nose',maxilla:'maxilla',chinOut:'chin',mentalPad:'chin'}
const eyeActions=/^(eyeSize|upperLid|lowerLid|upperArc|lowerArc|brow)/
// Only the first, real frame enters supervised inference. A synthetic
// second view must never appear to provide independent anatomical evidence.
export function conditioned(model,images,old,opts){
 if(!opts.learned||opts.rimOnly||!model.regression||!images[0])return null
 const im=images[0],yaw=Math.abs(im.pose?.yaw??0)
 if(yaw>51||im.synthetic||im.profile||im.excluded?.strokes?.length)return null
 const m=model.regression,q=opts.proposal||estimate(m,im)
 if(!q)return null
 const regions=opts.regions||[],both=opts.asymmetry
 const raw=opts.learned==='prediction',tilt=1-.46*smooth(28,51,yaw)
 const loss=raw?0:smooth(.017,.118,q.overflow||0)
 const gain=raw?1:clamp(opts.trust??1)*tilt
 const attenuation=1-.51*loss
 const v={...old},active=[]
 for(let i=0;i<m.keys.length;i++){
    const key=m.keys[i],plain=key.replace(/Bias$/,''),g=getRegion(key)
    if(g<0||g>=4||regions[g]===false)continue
    if(!both&&(key!==plain||offset.has(key)))continue
    const restore=depthIndex[key]?opts.depth?.[depthIndex[key]]||0:0
    // Move extrapolations back along a *whole shape* residual, never let
    // a dozen independent sliders saturate on a low contrast photograph.
    const [lo,hi]=key===plain?commonBand(plain):[-.39,.39]
    const a=q.values[key],p=m.average?.[i]??m.center[i]
    const estimated=raw?clamp(a,lo,hi):clamp(p+(a-p)*attenuation,lo,hi)
    const c=raw?1:gain*(1-restore)
    v[key]=(old[key]||0)*(1-c)+estimated*c
    active.push(key)
 }
 if(!active.length)return null
 let warp=null
 if(opts.field!==false&&![0,1,2,3].some(g=>regions[g]===false)){
    const {radius,nodes}=q.warp
    const k0=m.keys.length
    const strength=(opts.projection??1)*gain
    const coeff=q.warp.coeff.map((t,j)=>t.map((a,l)=>{
       const p=m.average?.[k0+3*j+l]??m.center[k0+3*j+l]
       return strength*(p+attenuation*(a-p))
    }))
    if(!both){
      for(let j=0;j<nodes.length;j++){
        if(nodes[j][0]>0){
          for(let f=0;f<3;f++){
            const s=f===0?-1:1
            coeff[j][f]=(coeff[j][f]+s*coeff[j+1][f])*.5
            coeff[j+1][f]=s*coeff[j][f]
          }
        }else if(!nodes[j][0])coeff[j][0]=0
      }
    }
    warp=bound({nodes,radius,coeff})
 }
 return {values:v,warp,overflow:q.overflow,attenuation,active,raw}
}
export function uncertainty(k,g,options){
 const real=options.realViews>1
 if(g===4)return 1
 if(options.corrected)return .87
 if(options.pinned&&(/Turn|ramus|earHollow|jawTaper|jawSlope|malarSweep/.test(k)))return 1
 if(options.raw)return .001
 if(/Turn|ramusWidth|ramusDepth|earHollow|jawTaper|jawSlope|malarSweep/.test(k))return real?.79:clamp(.26*(options.editGain??1),.025,.75)
 let p=g===0?(eyeActions.test(k)?.46:.39):g===1?.25:g===2?.31:.19
 if(k==='width'||k==='spacing'||k==='mouthWidth')p+=.12
 if(k==='lowerFace'||k==='chinWidth'||k==='jawArc'||k==='jowl'||k==='chinRound'||k==='jawRound')p+=.11
 if(real)p=.37+.95*p
 if(k.endsWith('Bias'))p*=.72
 return clamp(p*(options.editGain??1),.024,1.2)
}
// Impose the same vector- and slope-limits after mixing two fields. The
// extra lateral knots have zero prior, so older 67-knot records remain valid.
export function bound({nodes,radius,coeff},sites=[]){
 let maxD=0,maxG=0
 const d=new Float64Array(3),g=new Float64Array(9)
 for(const x of nodes.concat(sites)){
   d.fill(0);g.fill(0)
   for(let j=0;j<nodes.length;j++){
     const t=nodes[j],a=x[0]-t[0],b=x[1]-t[1],c=x[2]-t[2],s=-1/(radius[j]*radius[j])
     const f=.5*(a*a+b*b+c*c)*s
     if(f< -12)continue
     const h=Math.exp(f)
     for(let l=0;l<3;l++){
       const w=h*coeff[j][l]
       d[l]+=w;g[3*l]+=a*w*s;g[3*l+1]+=b*w*s;g[3*l+2]+=c*w*s
     }
   }
   maxD=Math.max(maxD,Math.hypot(...d));maxG=Math.max(maxG,Math.hypot(...g))
 }
 if(!Number.isFinite(maxD+maxG))throw Error('拟合场出现非有限位移')
 const k=Math.min(1,5.2/Math.max(.001,maxD),.31/Math.max(.001,maxG))
 return {nodes,radius,coeff:coeff.map(x=>x.map(a=>+(a*k).toFixed(6)))}
}
export function composeWarp(prior,delta,amount=1,points){
 if(!prior)return delta
 if(!delta)return prior
 const {nodes,radius}=delta
 if(nodes.length<prior.nodes.length)throw Error('拟合场节点不匹配')
 const coeff=delta.coeff.map((x,j)=>x.map((a,k)=>amount*a+(prior.coeff[j]?.[k]||0)))
 const sites=[]
 if(points)for(let i=0;i<points.length;i+=12)sites.push([points[i],points[i+1],points[i+2]])
 return bound({nodes,radius,coeff},sites)
}
