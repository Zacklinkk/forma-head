import {turnAim} from './lib/look-turn.js'
import {presenter} from './lib/presenter.js'
// Articulatory targets, event timing and secondary motion for the face.
import {smooth,clamp,mix,seeded,rad} from './rig.js'
const {sin,cos,exp,max,min,abs}=Math
const bell=(x,s)=>exp(-.5*(x/s)**2)
const base={jaw:0,round:0,wide:0,part:0,press:0,bite:0,tongue:0}
const shape=(jaw,round,wide,part,press=0,bite=0,tongue=0)=>({jaw,round,wide,part,press,bite,tongue})
// In these targets, 1.0 jaw is the full 16.3 degree rig range. Lip parting is
// independent of jaw opening. The lower lip can keep covering the mandibular teeth.
const phon={
 close:shape(0,.014,0,0,.92),bite:shape(.036,.01,.19,.11,0,.70),
 a:shape(.412,.009,.106,.332),e:shape(.202,.029,.164,.244),i:shape(.082,0,.473,.235),
 o:shape(.268,.561,.0,.241),u:shape(.105,.69,0,.118),v:shape(.071,.576,.048,.138),
 z:shape(.041,.048,.237,.135,0,0,.28),sh:shape(.064,.261,.041,.125,0,0,.32),
 t:shape(.062,.0,.152,.131,0,0,.701),k:shape(.12,.02,.111,.185,0,0,.16),
 neutral:shape(.125,.026,.099,.152)
}
export function phoneme(py=''){
 const p=py.toLowerCase().replace(/ü/g,'v').replace(/[1-5]/g,'')
 let i=p.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxzcsryw])/u)?.[0]||''
 let f=p.slice(i.length)
 if((i==='y'||i==='j'||i==='q'||i==='x')&&f.startsWith('u'))f='v'+f.slice(1)
 if(i==='y'&&!f.startsWith('i')&&!f.startsWith('v'))f='i'+f
 if(i==='w'&&!f.startsWith('u'))f='u'+f
 const apical=/^(zhi|chi|shi|ri|zi|ci|si)$/.test(p)
 let onset=/^[bpm]$/.test(i)?'close':i==='f'?'bite':/^(zh|ch|sh|r)$/.test(i)?'sh':/^[zcsjqx]$/.test(i)?'z':/^[dtnl]$/.test(i)?'t':/^[gkh]$/.test(i)?'k':null
 let v=apical?(i.length>1||i==='r'?'sh':'z'):f.includes('a')?'a':f.includes('o')?'o':f.includes('e')?'e':f==='iu'?'u':f==='ui'?'i':f[0]||'neutral'
 if(!(v in phon))v='neutral'
 let tail=/[aio]u$|ao$/.test(f)?'u':/[eau]i$/.test(f)?'i':/n$/.test(f)?'t':v
 let glide=/^[uvi][aeoiu]/.test(f)?f[0]:null
 return {onset,v,tail,glide}
}
function blend(a,b,t){let o={};for(let k in base)o[k]=mix(a[k]||0,b[k]||0,t);return o}
function coarticulate(c,t){
 const {onset,v,tail,glide}=c.phon||(c.phon=phoneme(c.py))
 let vowel=phon[v],lead=phon[onset||glide||v]
 const dur=c.end-c.start, end=c.end-.02
 let onsetEnd=onset?clamp(c.vowel,c.start+Math.min(.055,.37*dur),c.start+.66*dur):c.start
 let a=smooth(onsetEnd-(onset==='close'?.01:.037),onsetEnd+.04,t)
 if(glide&&glide!==v&&dur>.126){
  const g=smooth(onsetEnd+.007,Math.min(c.end-.016,onsetEnd+.095),t)
  vowel=blend(phon[glide],vowel,g)
 }
 if(v!==tail&&dur>.14)vowel=blend(vowel,phon[tail],.77*smooth(onsetEnd+.39*(end-onsetEnd),end,t))
 return blend(lead,vowel,a)
}
function features(track,t) {
 if(!track.contour?.length)return null
 let hz=track.contourHz||50,pos=clamp(t*hz,0,track.contour.length-1)
 let e=0,p=0,k=0,sum=0
 for(let j=max(0,(pos|0)-5);j<=min(track.contour.length-1,(pos|0)+5);j++){
   let w=bell(j-pos,2.5),[a,f]=track.contour[j]
   sum+=w;e+=w*a;if(f!=null){p+=w*f;k+=w}
 }
 return [clamp(e/sum),k>.7?p/k:null]
}
function rawSpeech(track,t){
 const A={...base,energy:0,pitch:.48,accent:0,gesture:0,end:0,active:-1,closure:0}
 if(!track||t<-.15||t>track.duration+.09)return A
 let sum=0,p=0,e=0
 for(let j=0;j<track.cues.length;j++){
   let c=track.cues[j],dt=t-c.start
   if(c.start>t+.68)break
   if(c.end<t-.68)continue
   let m=(c.vowel+c.end)*.5,delta=t-m
   let accent=(.3+.7*c.energy)*(.46+.54*(c.pitch??.45))
   A.accent=max(A.accent,accent*bell(delta+.084,.143))
   let pause=track.cues[j+1]?.start-c.end>.126||j===track.cues.length-1
   A.gesture+=accent*(bell(delta-.024,.112)-.65*bell(delta+.111,.126))
   if(pause)A.end=max(A.end,bell(t-c.end-.014,.183))
   if(t>=c.start-.025&&t<c.end+.014)A.active=j
   if(dt<-.12||t>c.end+.11)continue
   let w=smooth(c.start-.094,c.start+.002,t)*(1-smooth(c.end-.082,c.end+.033,t))
   if(w<=0)continue
   let target=coarticulate(c,t+.014)
   if(c.phon.onset==='close'){
    let a=smooth(c.start-.086,c.start-.019,t)*smooth(c.vowel+.027,max(c.start+.021,c.vowel-.025),t)
    A.closure=max(A.closure,a)
   }
   for(let k in base)A[k]+=target[k]*w
   p+=(c.pitch??.5)*w;e+=(c.energy??.68)*w;sum+=w
 }
 let div=max(.99,sum),z=features(track,t+.024)
 for(let k in base)A[k]/=div
 A.energy=z?.[0]??(e/div)
 A.pitch=z?.[1]??(sum>.1?p/sum:.48)
 let a=mix(.70,1.08,A.energy)
 A.jaw*=a;A.part*=.77+.23*A.energy
 for(let k of ['jaw','part','wide','round','bite'])A[k]*=1-A.closure
 A.press=max(A.press,A.closure)
 return A
}
// Time-symmetric finite kernels give deterministic anticipatory motion, including seeking.
// Jaw recruitment is slower than the wet seal. Preserve exact stop closures at b, p and m.
export function atSpeech(track,t){
 const m=rawSpeech(track,t)
 if(!track||t<-.13||t>track.duration+.13)return m
 let jaw=0,part=0,round=0,wide=0,bite=0,tongue=0,press=0,wm=0,wl=0
 for(let j=-7;j<=7;j++){
  const d=j*.015,v=j?rawSpeech(track,t+d):m
  const a=bell(d,.046),b=bell(d,.032)
  jaw+=v.jaw*a;round+=v.round*a;wide+=v.wide*a;wm+=a
  part+=v.part*b;bite+=v.bite*b;tongue+=v.tongue*b;press+=v.press*b;wl+=b
 }
 const move=1.-m.closure
 // During sustained quiet intervals return smoothly to the stored neutral pose.
 const e=.78+.22*smooth(.018,.42,m.energy)
 m.jaw=jaw/wm*e*(1.-.981*m.closure)
 m.part=part/wl*move*e
 m.wide=wide/wm*(1.-.84*m.closure)
 m.round=round/wm*(1.-.789*m.closure)
 m.bite=bite/wl*move;m.tongue=tongue/wl
 m.press=max(m.closure,press/wl)
 return m
}
export class Motion {
 constructor(seed=17411){
   this.r=seeded(seed)
   this.nextGaze=.81;this.gaze=[0,0];this.prev=[0,0];this.gazeAt=0;this.gazeTime=.08
   this.nextBlink=2.21;this.blinkAt=-9;this.blinkN=0;this.blinkSpan=.32;this.now=0
   this.lastRate=17;this.lastA={};this.look=null;this.manualBlink=-10
   this.swallowAt=-4;this.pulse=-5;this.cueState=-1
 }
 moveExpression(at,from,to,keys,which){
  const deltas=keys.filter(k=>Number.isFinite(to[k])&&from[k]!==to[k])
    .map(k=>[k,from[k]||0,to[k]])
  this.expressionTransition={start:at,span:[.49,.56,.395,.46,.39,.68][which]||.48,deltas,which}
 }
 sampleExpression(at,c){
  const r=this.expressionTransition
  if(!r)return c
  const t=(at-r.start)/r.span
  if(t>=1||r.deltas.some(([k,a,b])=>c[k]!==b)){this.expressionTransition=null;return c}
  const v={...c}
  for(let [k,a,b]of r.deltas){
   const upper=['eyeOpen','raise','knit','innerRaise','squint','close'].includes(k)
   const delay=r.which===2?(upper?0:.14):k==='jaw'||k==='lipRaise'||k==='part'?.13:upper?.068:0
   const end=upper&&r.which===2?.78:k==='smile'?.915:1
   const u=smooth(delay,end,t)
   v[k]=mix(a,b,u)
  }
  return v
 }
 eyeBeat(){this.manualBlink=this.now}
 turn(){this.pulse=this.now}
 schedule(rate){
   let f=(this.r()+this.r()+this.r())/3
   this.nextBlink=this.now+(60/rate)*(.31+1.38*f)
 }
 static closure(t,len=.32){
   if(t<0||t>len)return 0
   let f=t/len
   if(f<.3125)return smooth(0,.3125,f)
   if(f<.386)return 1
   return (1-smooth(.386,1,f))**1.44
 }
 evaluate(now,c,track=null,playhead=0,allow=true){
   this.now=now
   c=this.sampleExpression(now,c)
   let t=now,v=allow?c.vitality??1:0
   const s=atSpeech(track,playhead),speaking=!!track
   const show=track?.id==='walkthrough'?presenter(playhead,Motion.closure):null
   const manualYaw=c.yaw||0
   if(show){
     c={...c,yaw:manualYaw+show.yaw,nod:(c.nod||0)+show.nod,roll:(c.roll||0)+show.roll,
         smile:(c.smile||0)+show.smile,squint:(c.squint||0)+show.squint,raise:(c.raise||0)+show.raise}
     v=0
   }
   const rate=(speaking?26:17)*(c.blinkRate??1)
   if(this.lastRate!==rate){this.nextBlink=t+max(0,this.nextBlink-t)*this.lastRate/rate;this.lastRate=rate}
   if(t>=this.nextBlink&&v>0){
     this.blinkAt=t
     this.blinkSpan=.283+this.r()*.069
     this.blinkN++;this.schedule(rate)
   }
   let blink=max(Motion.closure(t-this.manualBlink,.37),v?Motion.closure(t-this.blinkAt,this.blinkSpan):0)
   if(show)blink=max(blink,show.eyes)
   if(t>=this.nextGaze){
     this.prev=this.gaze;this.gazeAt=t
     this.gazeTime=.054+this.r()*.078
     const center=this.r()<.55,m=center?.024:(speaking?.096:.127)
     this.gaze=[(this.r()*2-1)*m,(this.r()*2-1)*m*.48]
     this.nextGaze=t+.48+this.r()*1.85
   }
   let b=smooth(this.gazeAt,this.gazeAt+this.gazeTime,t)
   let gx=mix(this.prev[0],this.gaze[0],b),gy=mix(this.prev[1],this.gaze[1],b)
   if(this.look&&this.look.until>t){
    let f=smooth(0,.18,this.look.until-t)
    gx=mix(gx,this.look.x,f);gy=mix(gy,this.look.y,f)
   }
   const A={},dur=t-this.pulse
   let pivot=0
   const turning=dur>0&&dur<3.15
   if(turning){
    pivot=25*smooth(0,.57,dur)-47*smooth(.84,1.75,dur)+22*smooth(2.05,3.08,dur)
   }
   let talk=speaking?(c.acting??1):0
   let body=sin(t*1.391-.26)
   let tone=(s.pitch-.48)*s.energy,run=speaking?playhead:0
   let emph=(s.accent-.17)*talk
   A.breathe=body*v
   A.yaw=(c.yaw||0)+pivot+v*(1.05*sin(.86*t)+.59*sin(1.63*t-.6))+talk*(1.92*sin(2.35*run)*s.accent+.9*sin(4.8*run)*s.accent)
   A.nod=(c.nod||0)+v*(.49*body+.33*sin(1.78*t))+talk*(.76*s.gesture-2.74*tone+1.04*s.end)+.051*abs(pivot)
   A.roll=(c.roll||0)+v*.54*sin(.64*t)+talk*(1.07*sin(run*1.5)*s.accent-.42*s.end)+.047*pivot
   A.gazeX=clamp((c.gazeX||0)+gx*v-.007*(A.yaw-(c.yaw||0)),-.4,.4)
   A.gazeY=clamp((c.gazeY||0)+gy*v+.008*(A.nod-(c.nod||0))-.049*blink,-.28,.31)
   const hint=track?.id==='smile'?(.53*smooth(.93,1.75,run)*(1.-smooth(2.06,3.25,run))+.22*bell(run-4.71,.32)):0
   A.smile=clamp((c.smile||0)+v*.022*(.55+.45*cos(t*1.19))+talk*(.064*s.energy+.091*s.end+hint),-.74,1)
   A.raise=clamp((c.raise||0)+v*.023*(1+sin(t*1.14))+(2.03*tone*.23+.29*s.accent+.068*s.end)*talk,0,1)
   A.knit=clamp((c.knit||0)+max(-tone,0)*.31*talk)
   A.squint=clamp((c.squint||0)+.29*max(A.smile,0)+.16*max(0,-tone)*talk)
   A.blinkL=max(blink,c.blinkL||0,c.close||0);A.blinkR=max(blink,c.blinkR||0,c.close||0)
   const closed=max(A.blinkL,A.blinkR)
   if(speaking||turning){
     // Blend into fixation so clicking Turn off-axis cannot snap both
     // pupils to the camera. Suppress independent idle glances mid-turn.
     const engagement=turning?smooth(0,.16,dur)*(1-smooth(2.92,3.15,dur)):0
     const drift=1-.95*engagement
     const idleX=A.gazeX,idleY=A.gazeY
     A.gazeX=clamp((c.gazeX||0)+.63*gx*v*drift,-.4,.4)
     A.gazeY=clamp((c.gazeY||0)+.61*gy*v*drift-.035*blink,-.28,.31)
     A.fixate=speaking?1:engagement
     if(!speaking){
       A.gazeX=mix(idleX,A.gazeX,engagement);A.gazeY=mix(idleY,A.gazeY,engagement)
     }
     A.aimYaw=manualYaw*smooth(9,32,abs(manualYaw))*.76+(show?.aimYaw||0)
     if(turning)A.aimYaw+=turnAim(dur,0,.57,27)-turnAim(dur,.84,1.75,51)+turnAim(dur,2.05,3.08,24)
     A.aimPitch=show?.aimPitch||0
     if(show)A.breathe=.65*sin(1.71*run-.48)
   }
   A.lookLift=(1-closed)*A.gazeY*3.5
   const joy=max(A.smile,0)
   A.joyPull=clamp(joy*(.64+.34*joy))
   A.cheekRaise=clamp((c.cheekRaise||0)+.21*joy)
   A.eyeOpen=(1.-closed)*clamp(c.eyeOpen||0)
   A.innerRaise=clamp((c.innerRaise||0)+.064*s.accent*talk)
   A.flare=clamp((c.flare||0)+v*.076*(.5+.5*body)+talk*(s.energy*.12+.08*s.end))
   A.sneer=clamp((c.sneer||0)+.029*s.energy*talk)
   let throatTime=t-this.swallowAt
   A.swallow=smooth(.055,.39,throatTime)*smooth(1.04,.48,throatTime)
   A.larynx=.24*body*v+talk*(s.energy*.68+.6*tone+.14*s.gesture)
   let force=c.articulation??1
   for(let k in base){
     const gain=k==='jaw'?(c.jawSpeech??1):1
     A[k]=clamp((c[k]||0)*(1-s.closure)*(speaking?1.-.82*smooth(.0,.46,s.energy):1.)+s[k]*force*gain)
   }
   // A rounded vowel narrows both commissures, while a front vowel
   // widens the whole mouth. Jaw, lip seal and cheek tension run on
   // different time constants, independent of the resting expression.
   if(speaking){
     const loud=clamp(.58*s.energy+.42*s.accent)
     const open=clamp(s.jaw*2.84)
     const accent=smooth(.04,.35,s.jaw)*(.73+.27*loud)
     const strength=clamp(force,0,1.26)
     A.jaw=clamp(A.jaw+(c.jawSpeech??1)*s.jaw*strength*(.195+.184*accent))
     A.part=clamp(A.part+s.part*strength*(.13+.16*open))
     const lateral=strength*(s.wide*2.44-.57*s.round-.56*s.jaw+.32*accent)
     A.lateralSpeech=lateral
     A.verticalSpeech=strength*(1.46*s.wide-2.64*s.jaw-.91*s.round+.25*s.accent*loud*(1-s.closure))
     A.depthSpeech=strength*(1.05*s.round-.82*s.wide+.36*s.jaw)
     A.speechBias=clamp(.059*Math.sin(run*2.46+.2)+.034*s.gesture,-.085,.085)
     A.cheekRaise=clamp(A.cheekRaise+.101*s.wide+.053*s.accent*loud)
     A.joyPull=clamp(A.joyPull+.106*s.wide-.063*s.round)
   }
   A.openSoft=A.jaw
   // Maintain the visible labial line over the incisors. Both lips translate
   // together, independently of jaw rotation and actual bilateral opening.
   const energy=clamp((s.jaw*1.19+s.part*.97+.62*s.wide+.39*s.bite)*force)
   A.speechRise=speaking?clamp((energy*.859+.21*s.wide+.882*s.jaw)*(1.-.63*s.round)*(1.-s.closure)):0
   const uncover=clamp((2.82*s.jaw+s.part+.26*s.wide+.34*s.round)*force)
   A.lowerCover=speaking?clamp((c.dentalCover??.65)*uncover*(1.-.58*A.bite)):0
   A.lipRaise=clamp(c.lipRaise||0)*(speaking?1.-.83*s.closure-.056*energy:1.)
   A.lowerCover=max(A.lowerCover,clamp(.72*(A.jaw*2.01+A.part*.64)))
   A.jawSide=(c.jawSide||0)+talk*.044*s.energy*sin(run*4.04)*(1.-s.closure)
   A.cue=s.active;A.accent=s.accent
   this.lastA=A
   return A
 }
}
