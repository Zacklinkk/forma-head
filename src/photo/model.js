// Matched coordinates between the detector and the actual rig. All source photos stay local.
import {turnID,turnCount,movingBoundary,turnGuide}from './turn.js'
import {smooth,clamp,rad} from '../rig.js'
import {headKeys}from './head-surface.js'
import {occlusion,at}from './head-scan.js'
export const oval=[127,234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454,356]
export const leftEye=[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7,33]
export const rightEye=[263,466,388,387,386,385,384,398,362,382,381,380,374,373,390,249,263]
export const brows=[[70,63,105,66,107],[46,53,52,65,55],[336,296,334,293,300],[285,295,282,283,276]]
export const mouth=[61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146,61]
export const gap=[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95,78]
export const nose=[[168,6,197,195,5,4,1,19,94,2],[129,98,97,2,326,327,358],[49,48,64,98,97],[279,278,294,327,326]]
export const traces=[oval,leftEye,rightEye,...brows,mouth,gap,...nose]
export const profileSteps=['鼻根凹点','鼻尖最前点','鼻底与上唇交界','上唇最前点','下唇最前点','下巴最前点','下巴最低点','可见一侧的外眼角','耳屏前缘','下颌角']
export const primary=[468,473,33,263,133,362,159,145,386,374,70,105,107,336,334,300,168,1,2,98,327,61,291,0,13,17,234,454,172,397,150,379,152]
export const regions=['眉眼','鼻部','口唇','脸型','表情','头形']
export const names=['瞳孔','眼角','眼睑','眉弓','鼻梁','鼻底','嘴角','唇线','颧部','下颌']
export const groupMap=[
 'eyeLevel eyeSize spacing orbit eyeDepth innerEyeX innerEyeY outerEyeX upperLid lowerLid slant upperArc lowerArc innerFold browBone browSpan browHeight browBody browInner browArch browTail browLength underEye',
 'nasal alar bridge tip rotation noseLength tipWidth wingY wingZ columella nostril rootWidth noseOffset noseRootX noseRootY',
 'mouthLevel mouthWidth upperLip lowerLip lipCurve lipSide cornerLevel cornerDepth lipPeak philtrum lipOffset lipDepth lipSupport upperDepth lowerDepth oralSupport eversion lowerEversion lips',
 'browPad browTurn malarTurn cheekTurn jawTurn earHollow ramusWidth ramusDepth jawTaper jawSlope malarSweep orbitTurn chinRound jawRound cheekX cheekY malarX templeY zygoma malar temple mandible jawDrop chin chinWidth chinOut jawArc lowerFace width masseter gonialShape lowerHeight midHeight cheekFill cheekLower jowl mentalPad maxilla chinOffset jawEdge ramus malarPad buccalPad',
 'smile squint eyeOpen jaw part wide round raise knit lipRaise',headKeys.join(' ')
].map(x=>x.split(' '))
export const getRegion=k=>/^brow(K|Thick|Density|Light|TailFine|Bend|Reach)/.test(k)?0:groupMap.findIndex(a=>a.includes(k.replace(/Bias$/,'')))
export const assigned=Array(488).fill(3),weights=Array(488).fill(.035)
function assign(G,a,w){for(let k of a){assigned[k]=G;weights[k]=w}}
assign(3,oval,1.48)
assign(3,[152,172,397,93,323,234,454],2.06)
assign(3,[50,280,101,330,205,425,116,345,123,352,199,175,18,200,32,262,57,287,212,432],.49)
assign(0,[...leftEye,...rightEye],.83)
assign(0,[33,133,362,263,159,145,386,374],2.56)
assign(0,[468,473],1.75)
assign(0,[...brows.flat()],.91)
assign(1,nose.flat(),.91)
assign(1,[168,1,2,98,327,4],2.53)
assign(2,mouth,1.11);assign(2,gap,.51)
assign(2,[61,291,0,13,14,17],2.18)
for(let j=478;j<488;j++){assigned[j]=j<481?1:j<483?2:j===485?0:3;weights[j]=j===487?1.4:6.94}
const N=turnID+turnCount
function cameraXY(q,i,yaw,pitch,D){
 const x=q[3*i],y=q[3*i+1]+12,z=q[3*i+2]+48
 const c=Math.cos(yaw),s=Math.sin(yaw),c1=Math.cos(pitch),s1=Math.sin(pitch)
 const X=x*c+z*s,Z=z*c-x*s
 const K=(D-63.7)/Math.max(64,D-Z*c1-y*s1)
 return [X*K,(-y*c1+Z*s1)*K]
}
export function hydrate(o){
 const P=Float64Array.from(o.P,t=>t/1000),columns={}
 for(let [k,s] of Object.entries(o.columns)){
  let col=columns[k]=new Float64Array(P.length)
  for(let i=0;i<s.length;i+=4){
   let l=s[i]*3
   for(let j=0;j<3;j++)col[l+j]=s[i+j+1]/1000
  }
 }
 const views=o.views.map(z=>{
  let extra=new Float64Array(N*2)
  for(let i=0;i<478;i++){
   const xy=cameraXY(P,i,z.angle*rad,0,o.D)
   extra[2*i]=z.image[i][0]-xy[0];extra[2*i+1]=z.image[i][1]-xy[1]
  }
  return {...z,extra}
 })
 return {...o,P,columns,views}
}
function lerpViews(model,v,k='angle'){
 const list=model.views
 let i=0
 while(i+1<list.length-1&&list[i+1][k]<v)i++
 const a=list[i],b=list[i+1],t=clamp((v-a[k])/(b[k]-a[k]))
 return [a,b,t]
}
export function headPose(model,img){
 const q=img.mat
 if(!q)return {yaw:90,pitch:0}
 const rough=Math.atan2(q[8],q[10])/rad
 const [a,b,f]=lerpViews(model,rough,'est')
 const yaw=a.angle+f*(b.angle-a.angle),pitch=-Math.asin(clamp(q[9],-.98,.98))/rad-2.9
 return {yaw,pitch,rough}
}
// Most controls affect only a small patch. Keep the coefficient order and
// skip exactly-zero rows. Use the same smooth falloff as the forward rig.
const compressed=new WeakMap()
function responses(model){
 let list=compressed.get(model)
 if(list)return list
 list=Object.entries(model.columns).map(([name,field])=>{
  const index=[],side=[]
  for(let j=0;j<field.length;j+=3){
    if(field[j]===0&&field[j+1]===0&&field[j+2]===0)continue
    const x=model.P[j]
    index.push(j);side.push(Math.sign(x)*smooth(0,10,Math.abs(x)))
  }
  return {name,paired:name+'Bias',field,index:Uint16Array.from(index),side:Float64Array.from(side)}
 })
 compressed.set(model,list)
 return list
}
export function geometry(model,values){
 const pos=new Float64Array(model.P)
 const sm=Math.max(0,values.smile||0)
 const edit={...values,lowerCover:clamp(.72*(2.01*(values.jaw||0)+.64*(values.part||0))),joyPull:sm*(.64+.34*sm),cheekRaise:clamp((values.cheekRaise||0)+sm*.21),squint:clamp((values.squint||0)+sm*.29)}
 for(const {name,paired,field,index,side}of responses(model)){
  const amount=edit[name]||0,bias=edit[paired]||0
  if(!amount&&!bias)continue
  for(let j=0;j<index.length;j++){
   const n=index[j],s=amount+bias*side[j]
   pos[n]+=s*field[n];pos[n+1]+=s*field[n+1];pos[n+2]+=s*field[n+2]
  }
 }
 return pos
}
// Camera center, log magnification, roll, yaw and pitch; all angular components
// in radians. Interpolate detector-dependent contour corrections only for sensed views.
export function project(model,P,cam,setup,out=new Float64Array(2*N)){
 const [tx,ty,scale,roll,yaw,pitch]=cam,D=setup.distance
 const [a,b,t]=lerpViews(model,yaw/rad),delta=setup.image?.offsets??setup.response
 const c=Math.cos(yaw),s=Math.sin(yaw),c1=Math.cos(pitch),s1=Math.sin(pitch)
 const r=Math.cos(roll)*Math.exp(scale),w=Math.sin(roll)*Math.exp(scale)
 for(let i of setup.ids){
  if(i>=turnID)continue
  const n=3*i,j=2*i
  let x=P[n],y=P[n+1]+12,z=P[n+2]+48
  if(setup.profile&&i>=485)x*=yaw>0?-1:1
  const X=x*c+z*s,Z=z*c-x*s,K=(D-63.7)/Math.max(64,D-Z*c1-y*s1)
  const u=X*K+(delta?.[j]||0)+(setup.profile?0:a.extra[j]*(1-t)+b.extra[j]*t)
  const v=(-y*c1+Z*s1)*K+(delta?.[j+1]||0)+(setup.profile?0:a.extra[j+1]*(1-t)+b.extra[j+1]*t)
  out[j]=tx+u*r-v*w;out[j+1]=ty+u*w+v*r
 }
 if(setup.spatial&&!setup.profile)movingBoundary(model,P,setup,out,D,c,s,c1,s1,r,w,tx,ty)
 return out
}
const W=new Set([...oval,...leftEye,...rightEye,...brows.flat(),...mouth,...gap,...nose.flat(),468,473])
// Reuse the reported rim for the optional landmark subset. Keep scale, crop
// and detector initialization identical to a full-point solve.
export const isRim=id=>W.has(id)
export function prepare(model,image,profile=false){
 let {points,expression={},distance}=image
 const pose=headPose(model,image),side=profile?(points[1][0]>points[8][0]?1:-1):Math.sign(pose.yaw)
 const yaw=profile?side*90:pose.yaw
 const ids=profile?Array.from({length:profileSteps.length},(_,j)=>478+j):Array.from({length:478},(_,j)=>j)
 const obs=new Float64Array(N*2),importance=new Float64Array(2*N)
 const half=Math.abs(yaw)>23,near=Math.min(1,Math.abs(yaw)/54)
 const setup={yaw,ids,obs,importance,profile,image,distance:distance||model.D}
 const cam=[0,0,0,0,yaw*rad,profile?0:clamp(pose.pitch,-11,11)*rad]
 const base=project(model,model.P,cam,setup)
 let c=0,u=0,v=0,x=0,y=0
 const fix=image.edits||{}
 for(let i of ids){
  const p=profile?points[i-478]:points[i]
  const far=smooth(4,42,side*model.P[3*i])*near
  let weight=weights[i]
  if(profile&&image.suggested&&!fix[i-478]){
   // A silhouette cannot fix an eye, tragus or gonial angle. Treat the
   // internal hints gently unless the operator actually corrects them.
   weight*=(image.synthetic?[.45,.96,.73,.55,.49,.83,.61,.25,.24,.16]:[.45,.96,.73,.55,.49,.83,.61,.046,.046,.035])[i-478]
  }
  if(!profile){
   weight*=1.-.83*far
   if(half&&oval.includes(i))weight*=.69
   if(half&&i>=468)weight*=.33
   if(!W.has(i)&&i<478)weight*=.7
   if(i===468||i===473)weight*=.76
   if(i===10||Math.abs(p[0]/image.w-.5)>.535||Math.abs(p[1]/image.h-.5)>.535)weight=0
   if(image.parts||image.plane?.map){
     const [px,py]=p
     const hair=occlusion(image,px,py,1.5*image.w/(image.parts||image.plane.map).w)
     // A clean tangency on a hair boundary has a single covered
     // column (3 of 9). Preserve the visible anchor at that boundary.
     // Reject occluded centres even if their neighbours are exposed.
     if([1,4,6].includes(at(image,px,py)))weight=0
     else weight*=1-smooth(1/3,2/3,hair)
   }
   if(fix[i])weight=12.
  }
  importance[i*2]=importance[i*2+1]=weight
  if(!profile&&[234,454,127,356].includes(i))importance[2*i+1]*=.38
  if(!profile&&[33,133,263,362].includes(i))importance[2*i+1]*=.77
  c+=weight
  x+=p[0]*weight;y+=p[1]*weight;u+=base[2*i]*weight;v+=base[2*i+1]*weight
 }
 if(c<8)throw Error('可用的面部标点太少，请减少手动排除的区域或改用清晰正面照。')
 x/=c;y/=c;u/=c;v/=c
 let A=0,B=0,H=0
 for(let i of ids){
  const [xx,yy]=profile?points[i-478]:points[i],w=importance[2*i],a=base[2*i]-u,b=base[2*i+1]-v
  A+=w*(a*(xx-x)+b*(yy-y));B+=w*(a*(yy-y)-b*(xx-x));H+=w*(a*a+b*b)
 }
 const mag=Math.max(.1,Math.hypot(A,B)/H),r=Math.atan2(B,A)
 cam[3]=r;cam[0]=v*Math.sin(r)-u*Math.cos(r);cam[1]=-u*Math.sin(r)-v*Math.cos(r)
 for(let i of ids){
  const [xx,yy]=profile?points[i-478]:points[i]
  obs[2*i]=(xx-x)/mag;obs[2*i+1]=(yy-y)/mag
 }
 setup.origin=[x,y];setup.mag=mag;setup.cam=cam
 return setup
}
export function report(model,P,setup,cam){
 const q=project(model,P,cam,setup)
 const xy=[],totals=Array.from({length:5},()=>[0,0])
 for(let i of setup.ids){
   if(i>=turnID)continue
   xy[i]=[q[2*i]*setup.mag+setup.origin[0],q[2*i+1]*setup.mag+setup.origin[1]]
   if(i<478&&!W.has(i))continue
   const d=Math.hypot(q[2*i]-setup.obs[2*i],q[2*i+1]-setup.obs[2*i+1])/Math.exp(cam[2])
   const key=assigned[i]
   if(!setup.importance[i*2])continue
   for(const k of [key,4]){totals[k][0]+=d;totals[k][1]++}
 }
 const turn=turnGuide(model,P,setup,cam)
 const contours=turn&&model.strips.map(t=>{
   const a=t.cross||t
   const row=Array.from({length:a.n},(_,j)=>[P[3*(a.start+j)],P[3*(a.start+j)+1],P[3*(a.start+j)+2]])
   if(t.cross){
     const maxX=Math.abs(row.at(-1)[0])
     const tail=Array.from({length:t.n},(_,j)=>[P[3*(t.start+j)],P[3*(t.start+j)+1],P[3*(t.start+j)+2]])
     for(let p of tail)if(p[2]<row.at(-1)[2]&&Math.abs(p[0])>maxX-3.5&&Math.abs(t.cross.height-p[1])<5)row.push(p)
   }
   return row
 })
 return {xy,turn,contours,averages:totals.map(([v,n])=>n?v/n:null),count:totals[4][1],cam:[...cam],mag:setup.mag}
}
