// Hair is groomed in the head frame, in millimetres. Each entry in a
// section describes a direction, curvature, length and depth. The scalp
// references are reattached when moving a follicle. The child material
// IDs and the elastic remain fixed.
import {brush,lane,unit,noise,fract,hash}from './salon-curves.js'
import {brushBrow,roundedCurtain,partRoll}from './salon-part.js'
import {shoulderTurn,crownSweep,relaxPart,fallAtPart}from './salon-crown.js'
import {finishBob,finishLoose}from './salon-finish.js'
import {placeForelock}from './hairline.js'
import {silk,mantle,innerPart} from './salon-ribbons.js'
import {envelope,combProfile,refineShell}from './salon-envelope.js'
import {clamp,smooth as S,mix} from '../rig.js'
const {abs,min,max,sin,cos,atan2,sqrt,round,hypot,PI}=Math
// A low-frequency, head-relative support surface. Reference radii are
// transported with the actual skull, including a photo registration. The
// triangle-based three-axis contact pass handles the local scalp and ears.
function support(skin,c){
 const at=(...v)=>skin.volume?.point(...v)||v
 const x0=at(-73,27,-72),x1=at(73,27,-72)
 const top=at(0,109,-77),rear=at(0,27,-176),nose=at(0,63,4)
 const fit=c.hairFit||0
 return {
   rx:clamp((x1[0]-x0[0])*.5,58,94),cx:(x0[0]+x1[0])*.5,
   ry:clamp(top[1]-12,81,121),rz:clamp(-74-rear[2],86,124),front:nose[2]-4,
   sx:11*(c.sideVolume||0)-6*fit,sy:12*(c.crownVolume||0)-8*fit,
   sz:13*(c.backVolume||0)-8*fit
 }
}
function controls(skin,c){
 const get=k=>clamp(c[k]||0,-1,1)
 const fields=['wave','barrel','separation','layers','topFlow','templeFlow','napeFlow',
   'rootAir','disorder','lockSpread','tipTurn','blowout','fringeLen','parting','sweep',
   'partLow','faceVeil','hemTurn','curtain','tailBloom','templeArc','frameLength','frameAngle',
   'hairLength','waveSpace','sideTuck','partCurve','graduation','waveShift',
   'earReveal','templeLift','tailArc','tailSwing','fringeDrop']
 const p=Object.fromEntries(fields.map(k=>[k,get(k)]))
 p.head=support(skin,c)
 p.air=5.8+11*p.blowout+8*p.rootAir
 p.loose=clamp(.49+.29*p.lockSpread+.22*p.disorder)
 p.curl=.42*p.wave+.58*p.barrel
 p.part=28*p.parting
 return p
}

// The cross sections are expressed in the moving head frame. Outer width
// and occipital depth peak at different heights. Separating those axes
// avoids a round cap when adding air to the cheek-level silhouette.
function loose(A,p,cut){
 const {root,theta,r,s,child,fine,n,rand,front}=A
 const bob=cut===2,under=n===25,H=p.head
 const short=bob?S(.03,-.40,p.hairLength):0
 const flip=bob?0:S(.05,.96,p.hemTurn)
 const [x,y,z]=root,side=theta<0?-1:1
 const lower=bob?S(-.51,.15,p.hairLength):0
 const v=clamp((under?.11:.09+.84*rand)+.09*fine+.07*child)
 const layer=under?0:v<.37?1:v<.71?2:3
 const [az,leader,shape]=lane(theta,5.6+.81*p.separation,layer,p.separation,cut)
 const deviation=p.loose*(.72*r+.28*child)
 const a=abs(az),flank=S(.56,1.55,a),rim=S(1.36,2.05,a)
 const behind=S(.06,.85,p.sideTuck*side)
 const clear=clamp(.56*p.earReveal+.64*behind-.33*p.faceVeil+.28)
 const bank=clamp(a+.058*deviation+.043*shape+.052*side*p.sweep-.085*p.templeFlow*rim,.006,2.58)
 const theta1=bank-(.26*clear+.15*p.earReveal)*rim
 const dx=side*sin(theta1),dz=-cos(theta1)
 const warm=2.8*leader+2.3*deviation+1.5*shape
 const extra=clamp((p.curl-.36)*2.4)
 const glam=extra*S(.05,.72,p.waveSpace)*(1-short)
 const cushion=(3+p.air*(.29+.61*v)+warm)*(under?.62:1)
 const crest=H.sy+.73*cushion+2.7*leader+3.4*S(45,98,y)
 const height=31+9*leader+3*deviation+5*p.topFlow
 const rx=H.rx+H.sx+cushion+3*p.templeArc*rim,rz=H.rz+H.sz+.8*cushion
 const path=[root]
 const from=unit((x-H.cx)/H.rx,(y-12)/H.ry,(z+74)/H.rz)
 const to=unit(dx,(height-12)/H.ry,dz)
 // Part the crown in two banks. The roots are exact, the outer layer
 // can lift before it turns down towards the temple.
 const peak=S(41,99,y)*S(-143,-25,z)
 const part=peak*(p.part+12*p.partCurve*sin((z+18)*.046)-.08*x)
 for(let h=1;h<=6;h++){
   const t=h/7,emerge=S(0,.43,t),arc=sin(PI*t)
   const shift=(part*.63+6*shape+2*child+6*side*p.templeLift)*sin(PI*t**.81)
   const f=unit(mix(from[0],to[0],t)+shift/86,
     mix(from[1],to[1],t)+.142*arc,
     mix(from[2],to[2],t)-arc*(.093*p.topFlow+.06*leader+.043*deviation))
   const taper=S(.71,.99,f[1])
   const ax=H.cx+f[0]*(H.rx+(H.sx+cushion)*emerge+4*arc*peak),
     ay=12+f[1]*(H.ry+crest*emerge)+peak*arc*(3.3+3*shape+9*p.templeLift),
     az=-74+f[2]*((f[2]>0?93+H.front:H.rz)+(f[2]<0?H.sz+.75*cushion:cushion)*emerge)+4*taper*shape
   const ease=S(0,.32,t)
   path.push([mix(x,ax,ease),mix(y,ay,ease),mix(z,az,ease)])
 }
 path.push([H.cx+dx*rx,height,-74+dz*(dz>0?89+H.front+cushion:rz)])
 // Design the cut line independently of the lift. Taper the lining
 // and the veil at the neckline, keep a continuous core under the tips.
 const fall=clamp(.5+.42*shape+.08*deviation)
 const natural=(bob?9:19)*deviation+(bob?3.4:6.)*child
 const length=p.hairLength
 let bottom=bob?
    -122-53*length+(9+11*p.graduation)*(1-flank)-6*rim+natural+9*short+10*p.layers*fall:
    -272-105*length+25*extra-66*glam+(22+23*p.graduation)*flank+natural+26*p.layers*(fall-.28)
 if(!bob){
    bottom=mix(bottom,-187-24*length+6*shape+natural*.47+6*fall,flip)
    bottom=mix(bottom,-168+12*shape+7*r,under?.78:0)
 }
 const speed=(bob?.078:.052)*(1-.29*p.waveSpace)
 const lateral=clamp((bank-1.57)/.80)
 const phase=2.8*p.waveShift+side*.65+.64*bank+1.28*leader+.67*shape+.19*deviation
 const curl=(bob?17.9:22+7*glam)*p.curl*(.62+.54*v+.075*s)
 const count=bob?10:20
 for(let h=1;h<=count;h++){
   const t=h/count,tip=S(.65,1,t)
   const q=mix(height,bottom,t),brow=S(38,-7,q)
   const temple=S(44,-31,q),release=S(-28,-121,q)
   const u=(6-q)*speed+phase+.55*sin(9*bank+layer*.44)
   const lift=curl*brow*(.76+.24*v)
   // One travelling guide per family, plus a small transverse rotation
   // within the family. Detail is coherent all the way to the tips.
   const crest=sin(u)+.19*sin(2*u+.14)
   const out=lift*crest+1.7*deviation*brow
   const twist=lift*cos(u+.9*shape+.41*layer)
   const bend=tip*p.tipTurn*(bob?9:16)
   const air=(3+3*extra+6*glam+3*p.blowout+(6+6*glam)*v+3.8*leader)*temple
   const arc=bank-(clear*.61+.14*p.earReveal)*rim*brow-.11*temple*p.templeFlow
   const softness=brow*(3*deviation+2.5*shape)
   const a1=mix(theta1,arc,temple)
   const Fx=sin(a1),Fz=-cos(a1)
   const rounding=S(5,-104,q),neck=S(-28,-96,q)
   let tx=(rx+air+out+softness)*Fx+.49*twist*Fz
   let tz=-74+(min(rz,106+H.sz)+.56*air+.73*out+softness)*Fz+.46*twist*Fx
   let ty=q
   if(bob){
     // Long outer tips swing under the jaw. Short curled pieces
     // spring around it and expose the ear rather than covering the eye.
     const inv=rounding*(9+2*leader+4*lower)+tip*(10+6*lower+4*shape)
     tx+=Fx*(bend-inv+short*(6*tip+7*twist*.1))
     tz+=-Fz*(inv-bend)+neck*(13+.4*air)+5*tip+short*rim*tip*9
     tz-=S(.9,1.65,bank)*brow*(5*clear+short*1.6)
     ty+=tip*(6*leader+2.8*s+6*short*sin(.61*side+5*bank))
   }else{
     const line=S(-99,-202,q)
     // The nape fills the occipital hollow. The two shoulder routes
     // meet above the collar. Only their free ends fall on opposite
     // sides of the fabric. A short layer can end on the shoulder top.
     const face=front?clamp((bank-1.66)/.65+.20*shape+.16*s):0
     const neckline=S(-47-26*p.partLow,-148-20*p.partLow,q)
     const strand=clamp(a/1.64)
     const hem=S(.83,1,t)*S(.32,1,flip)
     const flare=hem*(21+19*v+9*shape+7*deviation)
     const lengthwise=1-.56*line
     const flow=7*glam+3*extra+6*p.layers
     const off=3.5*s+5.2*deviation
     const weight=clamp(.5*(sin(bank*8+side+shape)+1))
     const turn=S(-108,-223,q)
     const lengths=front?mix(102+28*glam,42-12*glam,face)+6*v+off:sin(strand*1.55)*(90+12*v+4*glam+off)
     const width=lengths+(front?1:strand)*(flow*line+.83*out+.66*twist+flare+bend+5*r)
       -(front?1:strand)*(11+29*glam)*S(.8,1.,t)
     const frontZ=-65+18*face+15*weight+74*turn+4*leader+2.4*off+12*glam
     const backZ=-151-18*v+34*strand**3-45*turn+3.3*off
     const necklineZ=front?frontZ:backZ
     const close=(front?1:S(.62,1.55,a))*release
     const bridge=front?-85+26*face+12*deviation-14*clear:-151+53*strand*strand+4*off
     tx=mix(tx,front?max(29,width):width,neckline)
     tz=mix(tz,mix(bridge,necklineZ,line),close)
     tz+=neckline*((front?1:-1)*(.50*out+.6*twist+11*hem+5*s)+9*deviation)
     if(!front){
       tz+=S(.75,.24,strand)*release*(15+5*leader-39*turn-10*hem)
       tz-=S(-105,-169,q)*(1-S(-181,-257,q))*13
       tz-=S(-130,-220,q)*18*strand
     }
     tx+=.23*twist*lengthwise+.27*lift*shape
     ty+=tip*(10*shape+9*r+4*child+18*hem*flank)-S(.62,.91,t)*hem*13
   }
   path.push([H.cx+side*tx,ty,tz])
 }
 return path
}

// A swept updo follows the surface to the elastic. The length after the
// elastic is an independent hanging guide with a widening cross section.
function tied(A,p,high,seat){
 const {root,r,s,rand,child}=A,H=p.head
 const [x,y,z]=root,[u,v,w]=seat,side=x<0?-1:1
 const a=unit((x-H.cx)/H.rx,(y-12)/H.ry,(z+74)/H.rz)
 const b=unit(u/H.rx,(v-12)/H.ry,(w+74)/H.rz)
 const sideward=S(-123,-19,z)*S(18,64,abs(x))
 const arc=atan2(a[0],a[2])
 const rib=noise(arc*3.66+1.17*a[1])*.68+noise(arc*6.4-.65*a[1])*.32
 const top=S(25,89,y),level=.13+.87*rand
 const line=[root]
 for(let i=1;i<=8;i++){
   const t=i/9,h=sin(PI*t),fade=S(0,.31,t)*S(1,.61,t)
   // For a low knot, roots at the forehead are nearly antipodal to
   // the target. Bend the arc upwards before normalizing the chord.
   const route=high?.015:.68*S(-129,3,z)
   const bias=.25*sideward+.06*p.topFlow+.025*shapeSlope(r,p)+route*(1-.57*sideward)
   const q=unit(mix(a[0],b[0],t)+h*(side*(.063+.69*route)*sideward+.062*rib+.091*p.parting*top),
     mix(a[1],b[1],t)+h*(bias+.035*s+p.templeFlow*.068-.11*S(-8,-52,y)),
     mix(a[2],b[2],t)+h*(.048*shapeSlope(s,p)-.057*p.napeFlow))
   const loft=fade*((3.1+.77*p.air)*level+3.2*rib+1.35*r+1.6*p.disorder*child)
   const X=H.cx+q[0]*(H.rx+loft+fade*H.sx),
     Y=12+q[1]*(H.ry+loft+H.sy*fade)+fade*(high?3.:1.5)*top,
     Z=-74+q[2]*((q[2]<0?H.rz:96+H.front)+loft+fade*H.sz)
   const out=S(.68,1,t)
   line.push([mix(X,u,out),mix(Y,v-(high?10:-8),out),mix(Z,w+10,out)])
 }
 line.push(seat)
 const tail=[seat]
 // On the far side of the elastic the tuft first follows the direction
 // of the knot, then hangs in gravity. Use a curved centreline with
 // elliptical sections rather than extruding the scalp direction.
 const length=(high?310-27*p.curtain:166)+108*p.hairLength+24*r+9*child-29*rand*p.layers+16*p.graduation*s
 const phi=2*PI*hash(A.id*1.23+.72)+.21*s+.13*child
 const radius=sqrt(rand),crest=sin(phi)*radius
 // From the hair tie, a set of concentric arcs turns towards gravity.
 // Sample the highest-curvature portion near the elastic more densely.
 const fan=high?26+26*p.tailBloom:23+44*p.tailBloom
 const lift=clamp(21+13*p.tailArc+4*r+4*child,9,45)
 const span=clamp(47+11*p.tailArc+15*crest+5*s+4*child,26,81)
 const drop=19+10*r+6*s
 if(high)for(let k=1;k<=8;k++){
    const t=k/8,q=1-t
    const y=v+3*q*t*(q*lift+t*(lift*1.61))-drop*t*t*t
           +(12*crest+2*child)*sin(t*PI)
    const z=w-span*(3*q*t*(.36*q+t)+t*t*t)
    const x=u+cos(phi)*radius*(.5*fan*t+4*sin(PI*t))+t*(2*r+3*child)
    tail.push([x,y,z])
 }
 const start=tail.at(-1)
 for(let i=1;i<=18;i++){
   const t=i/18,tip=S(.68,1,t)
   const h=S(.0,high?.29:.34,t)
   const g=S(.0,.66,t)
   // Keep a few sections together past the elastic. The outer layer
   // spirals in depth and shifts phase toward the ends.
   const stream=round(6*phi/PI)*PI/6
   const shift=cos(stream*3+.28)*.73+sin(stream*2)*.42
   const phase=2*p.waveShift+side*.09+(14.8-3.5*p.waveSpace)*t+.42*shift
   const rot=phi+(.64+.32*rand)*sin(phase+.51*sin(phi))*h+.67*t+shift*.28*t
   // Wind neighbouring locks around the same long arc, staggering their
   // crests in depth to keep the outline soft when seen in profile.
   const sway=phase+.81*cos(2*phi)+.37*r+.22*child+.46*shift-.55*t
   const wave=(high?19+23*p.curl:14+17*p.curl)*h
   const bloom=radius*fan*(.68+.29*g-(high?.36:.42)*tip+.07*cos(phase))
   const x=mix(start[0],u+cos(rot)*bloom,h)+wave*(.27+.17*radius)*sin(sway)+14*p.tailSwing*g+4*child*h+9*shift*g+6*radius*sin(2*phase+shift)*tip
   const y=mix(start[1],v-length,t)+h*(7*s+3*r)+(high?0:14*p.tailArc)*sin(t*PI)+tip*(23*shift+9*child-11*high)
   const around=(high?-1:1)*sin(rot)*bloom
   const back=high?w-45:w-8
   const contact=high?S(36,-196,y):S(-74,-180,y)
   // Ease towards the back of the garment as the hair falls.
   // Contact is solved separately, against the actual moving fabric.
   const mantle=high?14-9*p.curtain:-8
   const end=-160-32*S(-48,-191,y)-mantle+4*s
   const path=(high?.052:.062)*(-y)+(high?1.8:1.4)+.46*side+.47*shift+.67*r+1.6*p.waveShift
   const rim=S(-12,-135,y)*(.45+.55*radius)
   const spiral=rim*(15+16*p.curl+6*r)
   // Loose ends split at the last turn. Keep a shorter inner group
   // beneath each lock instead of cutting the full width at one length.
   const endWave=path*.74+2.1*stream+r*.4
   const flick=g*(.3+.7*tip)*(.47+.61*hash(A.id*6.78))
   const fly=hash(3.145*A.id+.274)
   const stray=g*S(.79,.98,fly)
   const z=mix(start[2],mix(back,end,contact),h)+h*(4*s+6*r+5*p.napeFlow+around*.64)+
       wave*(high?.43+.12*tip:.70+.08*tip)*cos(sway)+12*p.tipTurn*tip-4*g*(1+shift)+3*h*(1-tip)
   tail.push([x+.48*spiral*sin(path)+flick*11*sin(endWave)+stray*9*cos(rot),
     y+flick*(11*cos(endWave)+7*r-3*s),
     z+spiral*cos(path)+flick*14*cos(endWave)-stray*(16+3*r)])
 }
 return [line,tail]
}
function shapeSlope(x,p){return x*(.49+.36*p.disorder+.15*p.lockSpread)}

// Short free locks and the two curtain banks are cut across the whole
// front hairline. A family keeps the same cut on all heads and all views.
function frame(A,p,kind){
 const {root,r,s,child,n,rand,fine,theta,id}=A
 const [x,y,z]=root,side=theta<0?-1:1,H=p.head
 const tied=kind>=4,bob=kind===2,short=n!==27
 const width=clamp(H.rx/73,.81,1.19)
 const angle=p.frameAngle,skew=p.part*(short?.25:.52)

 const veil=clamp(.5+.41*p.faceVeil+.27*r),opening=p.earReveal
 const depth=H.front*.7+1.8*child
 const path=[root]


 if(A.fringe){
   // The fringe follows the forehead and parts into narrow wedges.
   // Guide width and density thin out towards the central part.
   const cell=hash(id+11.68)
   const tuft=side*(tied?Math.round(9*cell)*4.65+1.6+1.6*s:Math.round(8*cell)*5.3-.9+2.1*s)
   const target=clamp(tuft+2.1*s+.063*x+skew*.29+child*1.1,-43,43)
   const bend=4*p.sweep+(tied?3.3*s-side*(3+3*cell+1.9*r):5*s)
   const edge=tied?5.8-9*S(22,44,abs(target))+3.1*child+4.5*sin(tuft*.38)
                  :11.3-17*S(23,47,abs(target))+2.8*child+6.6*sin(tuft*.38)
   const tip=edge-11*p.fringeLen-6*p.fringeDrop-5.2*r
   const e=25+depth-14*(target/53)**2
   path.push([mix(x,target,.21)+bend,y+5+4*r,z+7],
     [mix(x,target,.38)+bend,min(y+5,74+4*r),e-6],
     [mix(x,target,.61)+bend,56+5*r,e+1.2],
     [mix(x,target,.87)+bend*.73+2.5*sin(.41*tuft),35+4*r,e+(tied?6.3:3.8)+3*r],
     [target+(tied?side*(4+2.7*r):0),tip,e-(tied?.7:1.9)+3.3*s])
   return path
 }
 const swept=S(-.18,.52,-side*p.parting)
 const crest=5+7*p.blowout+11*p.templeLift+6*p.templeArc+3*noise(id)+2*r
 const fall=12+18*veil+11*p.fringeLen+9*swept+4*s
 const bang=rand*veil
 const front=depth+(short?2.8:8.6)+4.6*bang+4.1*r
 const h=min(y+crest,113+H.sy)
 const X=v=>side*width*v+H.cx
 const Y=short?clamp(y-16,38,73):69-.28*fall
 const apex=short?x*.69+X(19):skew+X(24-5*swept)
 const a=short?max(abs(x)+5,51-6*bang):43-10*bang
 const tuck=clamp(.76*opening+.54*S(0,.81,side*p.sideTuck))
 const wispy=A.wisp
 const e=tuck*(wispy?.2:1)
 const ang=angle*8
 const sideFlow=4*s+3*child
 path.push([mix(x,apex,.33),y+4+1.3*s,z+8.2],
   [apex,h+1.7*r,mix(z,front,.62)+7])
 if(!short)path.push([apex*.87+X(6),max(Y+10,h-8-.19*fall),front+6.2+6*swept])
 path.push([X(a)+skew*.42,Y+(short?0:-.33*fall)+8*e,front+7+2*p.topFlow],
   [X(57-4.1*bang+3*r)+skew*.12,35+4*r-9*bang+7*e,front-3-10*e],
   [X(66+3*r+2*s-4*bang),12+4*r+11*e,front-18-4*angle-18*e])
 if(wispy){
   const len=clamp((tied?78:82)+25*s+32*p.frameLength+15*p.hairLength,24,152)
   const roll=tied?.78+p.curl:.66+.82*p.curl
   for(let j=1;j<=7;j++){
     const t=j/7,u=7*t+side*.77+.5*r
     path.push([X(69+ang+2.8*child+6*roll*sin(u)+4*t*p.tipTurn),
       14-t*len,-24-13*e+7*s+10*roll*cos(u+1)-5*ang*.24-8*t])
   }
 }else{
   const sweptBack=tied?1:clamp(tuck+(.29+.2*rand)*S(.0,.92,p.templeFlow)+.19*s+.23)
   const rear=mix(-11,-115,sweptBack)
   const arc=5*angle+2.5*r
   const fall=mix(bob?82:116,58,sweptBack)+(short?-14:0)+p.frameLength*31+11*child+20*rand
   path.push([X(73+sideFlow+arc),-5+sweptBack*18+6*r,-18+3*s-35*sweptBack],
     [X(85+sideFlow+arc+4*p.curl),-20+sweptBack*21+5*r,-21+5*child-45*sweptBack],
     [X(89+sideFlow+.3*ang+6*p.curl),-35+9*s,-18+8*child-76*sweptBack],
     [X(77+6*r+arc+6*s),-fall*.79,rear-5+10*child],
     [X(65+6*rand+9*p.tipTurn+6*s),-fall,rear+4*r+11*p.curl])
 }
 return path
}

// A continuous face-framing lock. Its part, highest point and first
// turn lie on different planes. A front view alone cannot set the depth.
function fringeBank(A,p,cut){
 const {root,theta,id,s,child,r,rand}=A,H=p.head
 const side=theta<0?-1:1, bob=cut===2
 const tucked=S(.08,.71,side*p.sideTuck+.42*p.earReveal)
 const swept=S(-.18,.63,-side*p.parting)
 const short=bob?S(-.08,-.41,p.hairLength):0
 const curl=S(.27,.86,p.curl)
 const flip=S(.15,.93,p.hemTurn)
 const thin=hash(id*3.2276+.61)
 const row=hash(id*7.62+.37)
 const bank=clamp(1.33*row-.24)
 const lift=2+7*p.templeLift+6*p.rootAir+4*rand+3*r+3*child
 const depth=H.front+3*child+6*rand+3*s-3
 const shift=p.part+6*p.partCurve
 const arc=lift*(.47+.72*swept)
 const sway=6*sin(.95+side+3.4*row)+3.4*child+3*s
 const X=x=>H.cx+side*(x*H.rx/73+sway*.61)
 const Y=y=>y+(H.ry-97)*.72+H.sy*.63+3*r
 const [x,y,z]=root
 const center=15+9*rand+6*p.topFlow+4*s
 const outer=26+13*rand+5*child
 const path=[root,[mix(x,shift,.45)+side*(4+2*r),y+3+4*rand,z+5+4*s]]
 const sep=shift+side*(8+4*s+5*child)
 const raising=short*Math.max(0,.8*s+.9*child)
 path.push([sep,Y(93+arc+4*s)+5*raising,clamp(z+23,-12,depth+33)],
    [shift*.71+X(center),Y(83+arc+5*p.blowout)+5*raising,depth+6+7*swept+7*bank],
    [shift*.42+X(outer),Y(64+arc*.65-6*p.fringeLen-2*bank),depth+11+4*p.faceVeil+4*swept+8*bank])
 const edge=10+6*bank-10*p.faceVeil-7*swept
 const height=33-16*p.fringeLen+7*tucked+6*s
 const split=thin*(1-.67*tucked)
 const temple=14*p.frameAngle+5*r-6*bank
 path.push([X(41+edge),height+5*s+6*thin,depth+10+6*p.faceVeil+6*split+5*bank],
    [X(58+edge+5*bank),height-16+5*rand,depth+8+4*child+6*split+2*s],
    [X(70+edge+7*bank+8*curl),height-29+6*rand,depth-15+5*split-16*tucked])
 const mid=side*.25+rand*3+p.waveShift*2+3.2*short
 const cross=clamp(tucked*(.37+.71*bank)+(bob?.29:.44)+.17*s)
 const turn=(bob?94:124)+26*p.frameLength+27*p.hairLength+12*r+8*child-10*flip
 const len=max(36,turn-26*short-29*cross)
 for(let i=1;i<=9;i++){
   const t=i/9,u=mid+t*(short?6.6:4.8)
   const bend=sin(u)*curl*(10+4*short)
   const end=S(.53,1,t)
   const along=76+17*bank+11*curl-6*split+(6+5*short)*sin(PI*t)
   const fin=15*end*(p.tipTurn*.73-1-.38*split+1.4*flip)
   path.push([X(along+fin+bend+temple*.56-9*split*sin(PI*t)),
      mix(height-29,-len,t)+end*(2+6*short)*cos(u-.53),
      -31-6*s-13*bank-56*cross*S(.0,.58,t)+11*split+curl*12*cos(u)+8*child+6*end])
 }
 return path
}

// Smooth short kinks in the designed curve before contacts and comb
// strokes. The roots, tips and elastic are Dirichlet boundaries.
function fair(P,d,first,n,join){
 const stop=3*join
 for(let pass=0;pass<2;pass++)for(let h=1;h<n-1;h++){
    const j=3*(pass===0?h:n-1-h)
    if(j===stop)continue
    for(let k=j+3*first;k<j+3*first+3;k++)
      d[k]+=.184*((P[k-3]-2*P[k]+P[k+3])*.01+d[k-3]-2*d[k]+d[k+3])
 }
}

// Curl the exposed layer along an arc measured from the part. Each
// sector shares a path, with lightly staggered windings. The lining
// remains close to the nape so it does not fill the negative space.
function airCurl(A,p,path,amount){
 const {theta,rand,child,id,s,r}=A,H=p.head
 const side=theta<0?-1:1
 const a=abs(theta)
 const bank=Math.round(4.3*a+.45*rand+side*.11)
 const arc=mix(a,bank/4.3,.69)+.016*child+.022*s
 const ear=S(1.24,2.34,arc)
 const exposure=clamp(.35+.48*p.earReveal+.38*p.sideTuck*side)
 const outer=hash(5.67*bank+3.2*side)
 const spread=hash(bank*31.6+16*side)
 const free=hash(id*.77)
 const wisp=S(.80,.99,free)*(.5+.5*A.fine)
 const phi=.85*p.waveShift+4.6*outer+.24*r+.16*child+.24*s
 const layer=S(.25,.79,rand)
 const arm=p.curl*(13+10*spread+14*wisp)
 const extent=1+.092*spread+.082*(p.hairLength+.49)-.048*ear+.09*wisp
 const fall=.08+.30*outer+.36*(1-layer)+.14*s
 const [x,y,z]=A.root
 for(let j=1;j<path.length;j++){
   const t=j/(path.length-1)
   const u=t*(15.-2*p.waveSpace+1.6*spread)+phi
   const lift=S(0,.31,t),turn=S(.16,.58,t),bevel=S(.73,1,t)
   const cut=S(.02,.69,t)
   // Envelope of a full arc from crown to the occipital fold.
   const theta=(.055+1.29*cut+.82*S(.45,1,t)+.08*r+.056*child)*extent
   const shift=ear*exposure*(.16+.74*turn)
   const sweep=arc-.84*shift-.05*turn+.085*p.templeFlow+.031*s
   const radial=sin(theta),curve=arm*sin(u)
   const atten=.67+.33*layer
   const rise=1.8+H.sy+5*p.blowout
   const roll=arm*(cos(u)+.11*sin(2*u))*(.51+.49*turn)
   const curl=roll*(1.22+.4*wisp)+2.5*s+1.5*child+2*r
   const shell=-4+(H.sx+6+12*layer+9*wisp+5*outer)+curve*atten
   const temples=ear*turn
   const tip=(13+6*fall)*bevel
   const dx=(H.rx+shell+2*wisp+8*temples)*radial-tip
   const dz=(H.rz+H.sz+shell-H.sx-6-8*turn)*radial-tip
   const ax=H.cx+side*(sin(sweep)*dx-cos(sweep)*curl-4*bevel*ear)
   const az=-74-cos(sweep)*dz-sin(sweep)*curl-12*temples+13*bevel
   const ay=12+(H.ry+rise+5*layer+6*wisp+curve*.55)*cos(theta)-41*(p.hairLength+.49)*turn
             -bevel*(14-9*ear+4*r+5*child)+roll*(.17+.3*turn)+3*s
   const target=[mix(x,ax,lift),mix(y,ay,lift),mix(z,az,lift)]
   const w=amount*(.67+.31*S(.04,.3,t))
   for(let k=0;k<3;k++)path[j][k]=mix(path[j][k],target[k],w)
 }
 return path
}

// On a short curl the wave breaks above the ear. A handful of families
// on each radial layer share a turn. Per-strand deviations stay small, so
// the highlight follows a curl rather than an unstructured noisy surface.
function frenchBob(A,p){
 const {root,n,r,s,rand,child,theta,id}=A
 const side=theta<0?-1:1,a=abs(theta),H=p.head
 const outer=hash(id*.77)
 const bank=Math.round(4.2*a+.59*outer)
 const f=hash(2.17*bank-56*side)
 const surface=clamp(.21+.64*rand+.13*s+.14*f)
 const lock=hash(bank*46.34+42*side)
 const [x,y,z]=root
 const exposure=clamp(.67*p.earReveal+.36*p.sideTuck*side+.13*s+.12)
 const fly=S(.83,.995,outer) * (.39+.61*A.fine)
 const outward=hash(16*bank+2.531*side)
 const ear=S(1.22,1.95,a)
 const off=clamp(a-.87*ear*exposure+.054*s+.044*r+.037*child,0,2.28)
 const fx=sin(off),fz=-cos(off)
 const A0=unit((x-H.cx)/H.rx,(y-12)/H.ry,(z+74)/H.rz)
 const width=H.rx+H.sx+3+p.air*(.21+.65*surface)
 const depth=H.rz+H.sz+1+p.air*(.2+.59*surface)
 const angle=.12*side+.27*s+6.2*lock+p.waveShift*2.5+.24*child+.47*r
 const change=p.curl*(9+8.4*surface+3.4*f)
 const phase=angle-2.2*fx+1.12*S(.05,.94,surface)+.22*rand
 const approach=.41*p.templeLift+1
 const onFace=S(1.55,2.53,a),fade=S(.16,.97,outer)
 const path=[root]
 for(let j=1;j<=6;j++){
   const t=j/6,h=S(0,.46,t)
   const [u,v,w]=unit(mix(A0[0]*side,fx,t)+t*(1-t)*p.parting*.42,
     mix(A0[1],.36,t)+.11*approach*sin(t*PI),mix(A0[2],fz,t))
   const wave=(5.2*surface+6.1*fly)*sin(phase+6.2*t)+fly*7*sin(PI*t)
   const tx=H.cx+side*u*(width+wave)
   const ty=12+v*(H.ry+H.sy+p.air*(.13+.81*surface)+wave+3.8*rand)
   const tz=-74+w*((w>0?85+H.front+9*surface:depth)+wave)
   path.push([mix(x,tx,h),mix(y,ty,h),mix(z,tz,h)])
 }
 const [X,Y,Z]=path.at(-1)
 const hem=-91-41*(p.hairLength+.49)+17*outer+7*f+6*r+5*s+3*child+15*onFace+7*p.graduation*ear-9*S(1.2,.35,off)
 for(let j=1;j<=15;j++){
   const t=j/15
   const age=S(0,.35,t)
   const u=t*(12.2-1.9*p.waveSpace+.99*f)+phase
   const end=S(.5,.95,t),roll=S(.36,.71,t),tip=S(.84,1,t)
   const l=sin(t*PI)
   const wave=change*(sin(u)+.14*sin(2*u))
   const radius=(.5+3*surface)*l+wave+4.1*s+3*child-(22+11*rand)*end+9*p.tipTurn*tip+fly*(14+7*outward)*age+8*outward*roll
   const twist=(change+fly*9)*cos(u)+9*roll*(1.-1.7*f)+3*child+4*outward
   const around=off+ear*(1-S(0,.42,t))*.12-S(.82,1.54,off)*S(.0,.35,t)*S(.09,.59,exposure)*max(0,off-1.13-.078*s)
   const tx=H.cx+side*(sin(around)*(width+radius-4.6*ear)-cos(around)*twist+4*fly*end)
   let tz=-74-cos(around)*(depth+.74*radius)-sin(around)*twist+19*end+4*r-8*fly*age
   tz-=S(.72,1.52,off)*S(.0,.35,t)*S(.95,.72,t)*(22*exposure+11)
   const ty=mix(Y,hem,t)+roll*(4+5*fade+6*fly)*cos(u-.8)+2*r*t+tip*(5+4*fly)
   path.push([mix(X,tx,age),ty,mix(Z,tz,age)])
 }
 return airCurl(A,p,path,clamp(.04+.93*S(.27,.68,rand)+.07*fly))
}

// Temple curls are a small, independent group of thin guides. Keep the
// cheek visible behind them. The loop opens into a hook past the ear.
function tendril(A,p,bob){
 const {root,theta,rand,child,r,s}=A
 const side=theta<0?-1:1
 const X=a=>side*a*(p.head.rx/73)+p.head.cx
 const [x,y,z]=root
 const size=(bob?1.17+.4*r:.68)*p.curl
 const splay=2.5*s+1.64*child+5*r
 const lock=rand>.52?1:-1
 const l=p.frameLength*16+8*s+9*lock-(bob?5:0)
 const path=[root,[mix(x,X(43),.36),y+6,z+11],
  [X(49+3*r),55+18*rand,z+9],
  [X(55+2*s),37+5*lock,8+3*s],
  [X(66+splay),16+6*s,-7+3*r],
  [X(68+1.2*splay),-3,-21+4*s],
  [X(69+1.3*splay+4*lock),-21-.24*l,-30+6*r],
  [X(73+1.37*splay+3*lock),-43-.64*l,-29+7*r],
  [X(72+4*lock+splay),-55-l,-24+7*s+size*8],
  [X(66+4*lock+splay),-59-l+4*size,-21+6*r+19*size],
  [X(63+3*lock+splay),-64-l+26*size,-17+5*r+21*size]]
 return path
}

// Shallow locks below the raised fringe connect its root to the
// temporal hairline. A fan of meridians follows a single part. Blend
// directions on the support surface to cover the triangular gap without
// darkening skin or gluing the outer strands to the head.
function bridgeLock(A,p){
 const H=p.head,{theta,r,rand,s,child,id,root}=A
 const side=theta<0?-1:1
 const offset=p.part+3*p.partCurve
 const skirt=hash(id*3.2276+.61)
 const depth=hash(id*.611+.38)
 const w=depth+.15*child
 const [x,y,z]=root
 const arc=[root]
 for(let j=1;j<=11;j++){
   const t=j/11
   const turn=S(.02,1,t)
   const theta=(.16*side+.34*p.parting)*(1-turn)+side*(1.26+.22*skirt+.1*s)*turn
   const h=sin(t*PI)
   const phi=mix(.91+.17*rand,.19+.15*rand,t)+h*(.38*w+.13*r+.131*p.templeLift)
   const q=1.056+.034*child+.10*w+.021*r+.092*h+.03*p.rootAir
   const cs=cos(phi)*q
   const X=H.cx+H.rx*cs*sin(theta)
   const Y=12+H.ry*q*sin(phi)
   const Z=-74+(96+H.front)*cs*cos(theta)+h*(7-22*w+8*s+4*r)
   const w0=S(0,.37,t)
   arc.push([mix(x+.31*(offset-x),X,w0),mix(y+4,Y,w0),mix(z+3,Z,w0)])
 }
 const [u,v,f]=arc.at(-1)
 arc.push([side*(82+5*skirt+4*r),v-9,f-16],[side*(86+6*rand+4*s),v-22,-98+4*child],
  [side*(76+6*rand+3*s),v-42,-123+7*r],[side*(57+14*rand+4*s),v-68-13*r+9*s,-139+9*child])
 return arc
}

// The short ends are cut from the same low ponytail. Split them at
// the part and set a soft S along the cheek. Two banks travel behind the
// ear while a much thinner residual lock can hang over the jaw.
function parted(A,p){
 const {root,theta,rand,child,r,s,id}=A,H=p.head
 const side=theta<0?-1:1
 const part=p.part+7*p.partCurve
 const [x,y,z]=root
 const hi=S(-.05,.55,-side*p.parting)
 const main=hash(id*2.95+.64)
 const offset=main*5+3*s+2*child
 const X=q=>H.cx+side*(q*H.rx/73+offset)
 const loft=7+7*p.rootAir+8*p.templeLift+13*hi+3*s+3*child+5*r
 const depth=H.front+10*main+3*child+5*rand-3
 const L=19*p.frameLength+10*child+13*r
 const path=[root,[mix(x,part,.35)+side*4,y+7+loft*.22,z+7],
  [part+side*(6+6*rand),97+(H.ry-97)*.67+loft*.68,depth-16],
  [.76*part+X(15),85+.80*loft,depth+7+hi*5],
  [.36*part+X(33),66+.67*loft+6*s,depth+12-3*main+hi*7],
  [X(49-5*hi),52+7*s+9*main,depth+6+4*s+5*hi],
  [X(61+6*main-6*hi),35+7*s,-8+9*r+7*main+5*hi],
  [X(69+7*main-5*hi),19+6*s,-22+9*r+6*main+7*hi]]
 if(hash(7.56*id)<.71+.13*side*p.sideTuck-.075*p.faceVeil){
   path.push([X(73+8*rand),9+5*s,-45+4*child],
    [X(78+7*rand),8+5*r,-72+4*s],
    [X(76+6*rand),-10+7*s,-88-8*p.earReveal],
    [X(62+7*rand),-39-L*.77,-102-10*rand])
 }else{
   const hook=14*main+5*r+3*child-8*p.faceVeil
   const close=.74+.47*hash(6.43*id+2.49)
   path.push([X(72+3*r),7+5*s,-12+4*child],
     [X(61+hook),-7-.12*L,2+6*rand+5*s],
     [X(51+hook),-22-.27*L,6+8*rand+4*s],
     [X(63+hook),-38-.40*L,1+5*rand+4*s],
     [X(76+hook),-49*close-.63*L,-10+6*main+5*s],
     [X(68+hook),-66*close-.81*L,-21+6*s],
     [X(54+hook),-83*close-L,-9+10*main+3*child])
 }
 // Distance bound on the exposed bridge. Root and front tangent follow
 // the same moving head as the gathered layer.
 for(let j=1;j<=5;j++){
   const a=path[j]
   const rx=(a[0]-H.cx)/H.rx,ry=(a[1]-12)/H.ry,rz=(a[2]+74)/(91+H.front)
   const scale=min(1,(1.163+.023*s+.055*main+.079*hi+.046*p.rootAir)/hypot(rx,ry,rz))
   a[0]=H.cx+(a[0]-H.cx)*scale
   a[1]=12+(a[1]-12)*scale
   a[2]=-74+(a[2]+74)*scale
 }
 return path
}

// Above the ear the top bank is rolled away from the face. The arch
// is built in the scalp frame. Each lock keeps its own shoulder lane
// and wave phase all the way to the end, even when its length changes.
function waterfall(A,p,P,d,first){
 const {n,r,s,child,theta,rand,id,front}=A,H=p.head
 const side=theta<0?-1:1
 const arc=S(.65,1.62,abs(theta))
 const turn=clamp(.12+.88*p.earReveal+.37*side*p.sideTuck)
 const curve=S(.32,.85,p.curl)
 const long=curve*S(.0,.64,p.waveSpace)
 const flip=S(.24,.92,p.hemTurn)
 const family=hash(2.41*round(7*theta+.54*rand)+2.2*side)
 const phase=1.46*(family-.5)+.26*s+.165*child+.26*side+1.41*p.waveShift
 const layer=hash(7.31*id+.52)
 const across=clamp(.07+.82*S(1.71,2.31,abs(theta))+.11*r+.13*s)
 const lane=clamp(.50*across+.32*rand+.18*layer)
 const feather=hash(id*9.19+.91)
 const sway=8*r+5*child+7*s
 const loose=sin(2*theta)*5+4*p.templeFlow+3*p.frameAngle
 const bank=clamp(1.56*turn-.13+.32*long+.11*r)
 const amount=(1-flip)*(.28+.72*curve)
 for(let i=1;i<n;i++){
   const j=3*(first+i),t=i/(n-1)
   let x=side*(P[j]*.01+d[j]),y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const phase0=(48-y)*(.059-.017*long)+phase
   const h=S(.01,.29,t)
   if(front){
     // Turn back *above* the helix. The signed route changes only once.
     const lift=S(53,12,y)*S(-115,-35,y)*h
     const open=bank*(.67+.34*S(.11,.56,feather)+.18*long)
     const tuck=clamp(open*(1-.82*flip))*lift
     const route=-110-15*rand+6*s+7*r+4*child+18*S(-16,-79,y)
     z=mix(z,route,tuck)
     const w=H.rx+H.sx+9+29*layer+4*r+3*child+loose+13*curve*sin(phase0)
     x=mix(x,w,tuck*.8)
     const tip=S(.78,.99,t)
     const over=S(-61,-140,y)*S(.32,.63,t)
     const offset=(1-lane)*18-10*rand+5*child
     const a=-y-offset
     const step=S(97,203,a),roll=S(146,305,a)
     const omega=(a-159)*(.056-.011*long)+phase-1.4*p.waveShift
     const u=sin(omega),v=cos(omega)
     const reach=mix(113+16*long,49-6*long,across)+8*r+6*s+4*child
     const wave=curve*(16+9*long+5*layer)*(v+.19*sin(2*omega))
     const wend=reach+wave+(3+6*layer)*sin(u+phase)-tip*(13-8*long)+5*long
     const foundation=-97+109*step+37*roll-8*long
     const bend=foundation+18*(rand-.54)+sway+22*lane-15+(16+5*long)*curve*u+5*long*roll
     const fall=over*amount
     x=mix(x,wend,fall*(.51+.39*long))
     z=mix(z,bend,fall*(.55+.39*long))
     y+=tip*(8*child+8*s+12*layer-7)*amount
     y+=long*S(-175,-298,y)*(7+18*(1-across)+19*layer)
     const straight=S(.5,.22,p.curl)*(1-flip)
     const taper=straight*S(-164,-234,y)
     x+=taper*((1-lane)*-6+lane*11+4*family-3*tip+4*p.tipTurn)
     y+=taper*(16*across+3+9*r+6*child+13*tip)
     z+=taper*(-9+15*tip)
   }else if(arc>.1){
     const step=S(-51,-191,y)
     const u=(-y-129)*(.049-.009*long)+phase
     const size=H.rx+H.sx+12+38*rand+5*s+7*r+6*child+10*long
     x=mix(x,(size+curve*(17+5*long)*sin(u))*sin(min(abs(theta),1.57)),arc*step*amount*.69)
     const z0=-143-65*S(-55,-163,y)-20*S(-153,-226,y)+sway+16*curve*cos(u)
     z=mix(z,z0,step*amount*arc*.77)
     y+=long*S(-169,-302,y)*arc*(13+22*layer)
   }
   d[j]=x*side-P[j]*.01;d[j+1]=y-P[j+1]*.01;d[j+2]=z-P[j+2]*.01
 }
}

// The front row of a blowout follows the part, curls forward, then
// peels back above the ear. The last row feeds the existing long mantle.
function rolled(A,p,P,d,first,paint){
 const {root,id,n,theta,child,r,s,rand}=A
 const H=p.head,side=theta<0?-1:1
 const wave=S(.24,.8,p.curl)*S(.16,.68,p.templeLift)
 const gather=n===40
 if(gather&&(root[1]<83||abs(root[0])>36||hash(id*8.22+.3)>.17+.29*wave))return
 const flip=S(.15,.93,p.hemTurn)
 const width=H.rx/73
 const high=S(-.27,.57,-side*p.parting)
 const bank=hash(id*3.3+.151)
 const crest=p.part+3*p.partCurve
 const lift=4*r+3*s+2.8*child+9*rand
 const offset=H.front+3*child+5*r+21*bank-19
 const size=3*s+3*child+4*r
 const X=u=>H.cx+side*(u*width+size)
 const rise=high*(4+7*p.templeLift+3*rand)+H.sy+.72*(H.ry-97)
 const [x,y,z]=root
 const elev=lift*.55+rise
 const hook=.28+high*.72
 const a=[root,[mix(x,crest,.39),y+6,z+4],
   [crest+side*(2+6*rand),100+elev,offset-6+3*r],
   [crest*.94+X(9),93+elev+lift*.43,offset+20+7*hook],
   [crest*.72+X(23),81+elev*.9+lift*.24,offset+25+8*hook],
   [crest*.45+X(34+6*bank),59+elev*.78-13*p.fringeLen,offset+20+11*hook],
   [crest*.15+X(41+6*bank),35+lift*.68-10*p.fringeLen+5*s,offset+12+14*hook],
   [X(60+7*bank),16+lift*.78-7*p.fringeLen+6*s,offset+6+10*hook],
   [X(74+12*bank),9+lift+8*bank+4*s,offset-17],
   [X(85+12*bank),17+lift+3*r+5*p.earReveal,-52+13*s+9*bank],
   [X(90+9*rand),21+lift+5*s,-85+7*r+9*bank],
   [X(89+10*rand),9+lift,-107+8*child+5*r],
   [X(83+13*rand),-16+lift,-118+8*s]]
 if(gather){
   for(let k=17;k<n;k+=3){
     const j=(first+k)*3
     a.push([P[j]*.01+d[j],P[j+1]*.01+d[j+1],P[j+2]*.01+d[j+2]])
   }
 }else{
   a.push([X(78+6*rand),-43+lift,-123+11*s],
     [X(86+5*rand),-61+lift,-113+9*r],
     [X(97+6*rand),-74-17*p.frameLength+lift,-107+13*child])
 }
 const weight=(.55+.39*wave)*(.57+.37*bank)*(.67+.33*hook)*(1-.61*flip)
 paint(a,first,n,t=>gather?weight*(1-S(.32,.68,t)):weight)
}

export function salonGuides(data,skin,c,d,pins){
 const {head,points:P,style,zones,clusters,joins}=data
 const kind=head.kind
 if(kind<2)return
 const p=controls(skin,c),paint=brush(data,d)
 p.profile=envelope(kind,p)
 p.residual=envelope(kind,p,true)
 const point=i=>[.01*P[3*i]+d[3*i],.01*P[3*i+1]+d[3*i+1],.01*P[3*i+2]+d[3*i+2]]
 let next=head.cap
 for(let k=0;k<style.length;k+=7){
   const n=style[k],first=next,index=k/7;next+=n
   if(n<20)continue
   const id=clusters[index],j=3*(first+round(.39*n))
   const theta=atan2(P[j],-7400-P[j+2])
   const A={root:point(first),n,id,theta,front:zones[index]===1,r:noise(id*1.25),s:noise(2.37*id+9.8),
     child:noise(index*2.351),rand:hash(5.183*id+.091),fine:S(5,14,style[k+2])}
   if(zones[index]===3){
     const join=round(joins[index]*(n-1)/65535)
     const [a,b]=tied(A,p,kind===4,point(first+join))
     paint(a,first,join+1,t=>(kind===5?.43:.63)+.24*S(.19,.71,t)+.021*A.s)
     paint(b,first+join,n-join,t=>.90+.076*S(.1,.66,t)+.018*A.r)
     plume(data,d,p,A,first,join)
   }else if(n===27||n===23||n===21){
     const oldY=P[3*(first+n-1)+1]*.01+d[3*(first+n-1)+1]
     const draw=hash(id*3.851+1.78)
     const veil=n===27?(kind>=4?.1:.16):kind>=4?.25:.13
     A.fringe=p.curtain>.04&&draw<p.curtain*(veil+.24*A.fine)
     A.wisp=!A.fringe&&A.fine>.47&&hash(7.58*id)<(kind>=4?(kind===5?.23:.12):.078)
     A.parted=kind===5&&!A.fringe&&hash(id*8.31+.08)<.78
     if(A.parted){
       const sign=theta<0?-1:1
       const pos=p.part+sign*(1+16*hash(id+11.68))+1.2*A.child+1.3*A.r
       placeForelock(skin,pins,first,A.root,pos,11+5*A.s+9*hash(2*id)+7*(c.frontEdge||0))
       for(let m=0;m<3;m++)d[3*first+m]=A.root[m]-P[3*first+m]*.01
       A.wisp=true
     }else if(A.fringe&&kind>=4){
       const sign=theta<0?-1:1
       const aim=sign*(1+24*hash(id+11.68))+2*A.child+1.9*A.r
       placeForelock(skin,pins,first,A.root,aim,4+6*A.s+7*(c.frontEdge||0))
       for(let m=0;m<3;m++)d[3*first+m]=A.root[m]-P[3*first+m]*.01
     }
     const detail=kind===2?S(.46,.87,p.curl):kind===5?.61:kind===4?.27:0
     A.ring=detail>0&&!A.fringe&&!A.parted&&A.fine>.23&&hash(6.6*id)<(n===27?.115:.45)*detail
     if(A.ring)A.wisp=true
     const reset=A.fringe||A.wisp||(oldY>-14&&p.curtain>.16)
     A.bank=n===27&&!A.fringe&&!A.wisp
     A.bridge=kind<4&&!A.fringe&&!A.wisp&&n===27&&hash(id*7.713+.121)<.52
     if(A.bridge){
       paint(bridgeLock(A,p),first,n,()=>1)
       const shelf=hash(id*1.731+.34)
       paint(fringeBank(A,p,kind),first,n,t=>.14+.70*shelf*(1-S(.38,.76,t)))
     }
     else if(A.parted){
       const gap=hash(id*7.78+.44)
       paint(parted(A,p),first,n,()=>1)
       if(gap<.58)paint(bridgeLock(A,p),first,n,t=>(.84-gap*.72)*(1-S(.23,.74,t)))
     }
     else if(A.ring)paint(tendril(A,p,kind===2),first,n,()=>1)
     else if(A.bank){
       const w=hash(id*4.866+.218)
       // The original lock may be swept to the opposite side. Blending
       // through the mid-plane would put its tip inside the eye socket.
       const j=3*(first+n-1)
       const reset=theta*(P[j]*.01+d[j])<0||oldY>-4
       const weight=(.22+.43*w)+.17*S(.42,.81,p.curl)
       const original=fringeBank(A,p,kind)
       paint(original,first,n,t=>reset?1:clamp(weight+.20*S(.08,.39,t)))
     }
     else paint(frame(A,p,kind),first,n,A.fringe?()=>1:reset?t=>.83+.166*S(0,.42,t):t=>.014+.59*S(.22,.87,t))
   }else{
     paint(loose(A,p,kind),first,n,(t,j)=>{
       const at=P[j+1]*.01+d[j+1]
       const free=S(113,24,at)
       return clamp(.23+free*(.648+.041*A.s)+.084*S(0,.65,t),.1,.99)
     })
   }
   const join=zones[index]===3?round(joins[index]*(n-1)/65535):n
   const bob=kind===2?S(.32,.84,p.curl)*S(.13,-.36,p.hairLength):0
   combProfile(A,p,P,d,first,join,kind)
   if(zones[index]!==3){
     if(!A.fringe&&!A.wisp&&!A.bridge)earArc(A,p,P,d,first,kind)
     if(n===40||n===25||n===30){
       sectionLocks(A,p,P,d,first,kind)
       exterior(A,p,P,d,first,kind)
       if(n===40){perimeter(A,p,P,d,first);waterfall(A,p,P,d,first)}
       if(bob>0)paint(frenchBob(A,p),first,n,t=>bob*(.47+.51*S(.08,.5,t)))
     }
   }
   if(kind<4&&A.front&&(n===30||n===40)){
     // Some front locks leave the part directly for the temple. Their
     // tips still belong to the same cut as the rest of the broad side.
     const fade=hash(id*8.45+.62)
   if(fade<.29&&A.root[1]>75){
       const old=Array.from({length:n},(_,k)=>point(first+k))
       const arc=bridgeLock(A,p)
       const hook=n===30?19:22
       const target=arc.slice(0,10)
       for(let k=hook;k<n;k+=3)target.push(old[k])
       target.push(old.at(-1))
       paint(target,first,n,t=>.86*(1-S(.35,.8,t)))
     }
   }
   if(kind===2&&n===30){
     const level=hash(id*3.34)
     for(let i=14;i<n;i++){
       const j=(first+i)*3
       const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
       const tip=S(-55,-97,y)*S(.57,.98,i/(n-1))
       const side=S(40,75,abs(x))*tip
       // Undercut at the ear and roll towards the neck. Stagger the
       // sides with the nape so the profile does not end in two points.
       if(bob>0){
         // Turn the short curl down the helix and back towards the
         // nape. A few fine locks run in front of the ear instead.
         const region=S(38,73,abs(x))*S(-157,-89,z)*S(59,6,y)
         const exposure=clamp(.54*p.earReveal+.23+.36*Math.sign(x)*p.sideTuck)
         const tuck=S(-.1,.12,exposure-hash(id*3.17+.97))
         const along=(i-14)/(n-15)
         const curl=along*7.5+level*3.6+1.4*A.s+.23*A.child
         const w=bob*region*S(0,.51,along)
         const returned=S(.59,1,along)
         const wish=-108+9*A.r+5*A.child+12*sin(curl)+returned*(6+8*A.rand)
         d[j+2]+=w*(tuck*min(0,wish-z)+5*sin(curl+.5))
         d[j]+=Math.sign(x)*w*(9*cos(curl)+8*returned+4*A.child+3*A.r)
         d[j+1]+=w*(8*tuck-6*returned+4*sin(curl))
       }
       const inward=(.53+.47*level)*(1-.55*bob)
       d[j]-=Math.sign(x)*14*side*inward
       d[j+1]+=8.5*side*inward-3.6*tip*S(-79,-151,z)
       d[j+2]-=S(-155,-89,z)*side*9*inward
       if(A.front&&bob<1){
         const roll=S(-43,-104,y)*(1-bob)*S(-151,-66,z)
         const behind=clamp(.48+.82*p.sideTuck*Math.sign(x)+.47*level)
         d[j+1]+=roll*(7+10*behind+4*A.child)
         d[j+2]-=roll*(15+34*behind+5*A.s)
         d[j]-=roll*Math.sign(x)*(6+11*behind)
       }
     }
   }
   if(kind===3&&A.front&&!A.fringe&&!A.wisp&&(n===27||n===40||n===23)){
     if(!A.bridge||A.rand>.5)rolled(A,p,P,d,first,paint)
   }
   // Feather the part with a few shorter hairs close to the actual
   // skin. They fan from the hairline into the raised bank, leaving a
   // soft transition even when the larger locks lift off the forehead.
   if(kind<4&&n===23&&!A.fringe&&!A.wisp&&hash(2.08*id)<.56){
     const u=theta<0?-1:1
     const w=hash(id+91.3),e=A.child*3+2*A.r
     const pos=p.part*.94+u*(2+8*w)+e
     const root=A.root
     placeForelock(skin,pins,first,root,pos,3+12*w+7*(c.frontEdge||0))
     for(let m=0;m<3;m++)d[3*first+m]=root[m]-P[3*first+m]*.01
     const [x,y,z]=root
     const h=p.head.front+5*A.s+3*A.r+8*w
     const left=S(-.1,.75,-u*p.parting)
     const roll=p.templeLift*6+8*left
     const path=[root,[x+u*(2+3*w),y+1+3*w,z+4+3*w],
       [x+u*(7+6*w),72+10*w+5*A.child+roll,h+6],
       [.73*x+u*(24+6*w),64+6*A.r+10*w+roll,h+9+e],
       [.47*x+u*(38+7*w),50+13*w+5*A.r,h+6+e],
       [u*(52+7*w),29+6*A.r+10*w,h-1+5*A.s],
       [u*(65+7*w),14+6*A.r+10*w,h-13+5*A.s],
       [u*(74+8*w),6+9*A.r+10*w,h-33+7*A.s],
       [u*(80+7*w),7+7*A.r+10*w,h-61],
       [u*(79+6*w),-5+8*A.r,h-86],
       [u*(75+3*w),-25+8*A.r,h-103]]
     paint(path,first,n,()=>1)
   }
   if(kind===2||kind===3)silk(A,p,P,d,first,kind,paint,skin,pins,c.frontEdge||0)
   if(kind===3){
     innerPart(A,p,P,d,first,paint,skin,pins,c.frontEdge||0)
     mantle(A,p,P,d,first,paint)
     openTemple(A,p,P,d,first)
   }
   // Keep the raised roots below the local canopy. Inward falloff
   // avoids building a sharp ledge at the crown parting.
   if(n===27||n===23||n===21)for(let m=1;m<n*.48;m++){
      const j=(first+m)*3
      const h=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
      const ceiling=12+p.head.ry+p.head.sy+6+4*p.rootAir-.002*(z+61)**2+(kind===3?14*S(.34,.83,p.curl):0)
      const gap=h-ceiling
      if(gap>-4)d[j+1]-=.44*(gap+sqrt(gap*gap+4))*S(0,3,m)
   }
   if(kind===2&&!A.wisp&&!A.fringe){
     // A temple panel can either wind behind the ear or stay at the
     // cheek. Select once per cluster, to avoid splitting the tips.
     const expose=clamp(.72*p.earReveal+.40*p.sideTuck*Math.sign(theta))
     const route=S(.02,.38,expose-hash(id*3.987+.95)*.65)
     const h=hash(7.116*id+.117)
     const curl=A.s*.66+.22*A.child+h*3.42
     for(let i=1;i<n;i++){
       const j=3*(first+i),t=i/(n-1)
       const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
       const free=S(.11,.47,t)*S(54,78,abs(x))*S(-161,-84,z)*S(4,-36,z)
       const region=S(50,-9,y)*S(-127,-89,y)*free
       const arc=route*region
       const radius=(6+8*h)*bob
       const twist=8.67*t+curl
       const aim=-122+9*A.r+6*A.child+7*A.s
       const lift=S(.57,.95,t)
       d[j]+=Math.sign(x)*arc*(radius*cos(twist)+3*h-6*lift)
       d[j+1]+=arc*(7+5*lift+radius*sin(twist-.8))
       d[j+2]+=arc*(min(0,aim-z)+radius*1.3*sin(twist))
     }
   }
   refineShell(A,p,P,d,first,join,kind)
   if(kind===3){
     partReturn(A,p,P,d,first,paint,skin,pins,c.frontEdge||0)
     finishLoose(A,p,P,d,first,paint,skin,pins,c.frontEdge||0)
   }
   if(bob>.001)finishBob(A,p,P,d,first,bob,paint)
   if(kind===4)gatherCrown(A,p,P,d,first,join)
   if(kind>=4&&A.wisp&&!A.parted)loosenTemple(A,p,P,d,first)
   brushBrow(A,p,P,d,first,kind)
   if(kind===3){
     roundedCurtain(A,p,P,d,first,paint,skin,pins,c.frontEdge||0)
     partRoll(A,p,P,d,first,paint,skin,pins,c.frontEdge||0)
     shoulderTurn(A,p,P,d,first)
   }
   if(kind<4){
     coverLobe(A,p,P,d,first)
     tuckLobe(A,p,P,d,first)
     if(kind===3){
       relaxPart(A,p,P,d,first)
       crownSweep(A,p,P,d,first,paint,skin,pins,c.frontEdge||0)
     }
     if(!A.fringe&&p.curtain<=.55)fallAtPart(A,p,P,d,first,c.cornerEdge||0,c.frontEdge||0)
   }
   fair(P,d,first,n,join)
 }
}

// A curled lock can lift off the lobe even when the roots are combed
// forward. Take part of the lining across the ear as a continuous arc.
// Keep the free end and the original parting. Contact runs afterwards.
function coverLobe(A,p,P,d,first){
 const {n,theta,r,s,id,child}=A
 if(A.fringe||A.wisp)return
 const side=theta<0?-1:1
 const close=S(.43,.025,p.earReveal+.6*side*p.sideTuck)
 const wind=S(.31,.82,p.curl)*S(.47,-.1,p.waveSpace)*S(.61,.08,p.hemTurn)
 if(wind*close<.001)return
 const layer=hash(2.139*id+.19)
 const stream=S(.96,.39,hash(5.97*id+.78))
 if(stream===0)return
 const H=p.head
 for(let k=1;k<n;k++){
   const j=3*(first+k)
   const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const u=side*(x-H.cx)
   const a=S(49,3,y)*S(-102,-48,y)*S(46,76,u)*S(-119,-72,z)*S(.01,.22,k/(n-1))
   if(a<=0)continue
   const f=wind*close*stream*a
   const bend=-y*.062+1.4*r+1.25*s
   const tx=H.rx+1+14*layer+5*r+4*child+6*sin(bend)+.22*H.sx
   const tz=-40+11*layer+4*s+6*r+4*child+9*cos(bend)
   d[j]+=side*f*(tx-u)*.88
   d[j+2]+=f*(tz-z)*.84
   d[j+1]-=f*(5+4*cos(bend+.6))
 }
}

// Route a lock over the helix before it can fall back to the shoulder.
// At high exposure even the loose underlayer has to clear the ear.
// This is the final directional constraint before skin and cloth contact.
function tuckLobe(A,p,P,d,first){
 const {n,theta,r,s,id,child}=A
 const loose=S(.68,.3,p.curl)*S(.75,.12,p.hemTurn)
 if(A.fringe||(A.wisp&&!loose))return
 const side=theta<0?-1:1
 const lift=S(.57,.99,p.earReveal+.64*side*p.sideTuck)
 if(!lift)return
 const H=p.head
 const layer=hash(7.375*id+.12)
 const pos=-97+5*s+3*child-15*layer+4*r
 // Select a path for the whole lock. Per-point switching pulled the
 // middle of a short sideburn around the ear and left its end in front.
 const last=3*(first+n-1)+2
 const route=A.wisp?S(-46,-62,P[last]*.01+d[last])*loose:1
 if(route<.001)return
 for(let k=1;k<n;k++){
   const j=3*(first+k)
   const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const u=side*(x-H.cx)
   const rim=S(77,7,y)*S(-110,-38,y)*S(.01,.21,k/(n-1))
   const comb=S(.07,.48,lift)*S(53,25,y)*S(-92,-43,y)*loose
   const a=mix(lift,.988,comb)*rim*S(34,59,u)*S(4,-23,z)*route
   if(a<.001)continue
   const bend=sin(y*.055+theta*2.7+1.7*r)
   const target=pos+5*bend+16*S(-30,-88,y)+7*S(20,70,y)
   const gap=z-target
   const stride=.49*a*(gap+sqrt(gap*gap+16))
   const radius=H.rx+4+14*layer+5*r+3*child+4*bend
   d[j+2]-=stride
   d[j]+=side*a*S(-136,-69,z)*.52*(radius-u)
   d[j+1]+=a*(2+6*layer+2*r)
 }
}

// Take the ear route before solving contact. A lock runs behind or in
// front of the helix as a whole, never partly through its centre.
function earArc(A,p,P,d,first,kind){
 const {theta,n,r,s,child,fine,id}=A
 const side=theta<0?-1:1,tied=kind>=4
 const exposed=clamp(.26+.88*p.earReveal+.81*side*p.sideTuck)
 const front=n===27||n===21||n===23
 const hook=hash(id*6.23+.8)
 const tuck=front?S(.32,.82,exposed-.12*hook):S(.13,.79,exposed+.13*r)
 const under=!front||hook>.18+fine*.23
 const pick=under?1:0
 for(let i=1;i<n;i++){
   const j=(first+i)*3
   const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const t=i/(n-1)
   const strength=S(72,3,y)*S(-138,-43,y)*S(45,67,abs(x))*S(-148,-70,z)*S(.055,.36,t)
   if(!strength)continue
   const smooth=clamp(tuck*pick)
   const depth=-101+12*s+8*child+4*p.templeFlow+8*r+3.6*sin(theta*13+.05*y)
   const tx=side*(p.head.rx+3+(14+7*p.blowout)*A.rand+5*s+3*child)
   d[j+2]+=strength*smooth*min(0,depth-z)
   if(!under&&front)d[j+2]+=strength*(12+9*s-6*child)
   d[j]+=strength*smooth*(tx-x)*.81
 }
}

function plume(data,d,p,A,first,join){
 const {r,s,rand,theta}=A,P=data.points
 for(let i=1;i<join;i++){
    const j=(first+i)*3,t=i/join,fall=sin(t*PI)**1.6
    const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
    const crest=(1+3*rand+2.7*s+2.3*r+2.2*p.rootAir)*fall
    d[j]+=x/69*crest
    d[j+1]+=(y-12)/95*crest+2.1*fall*sin(theta*3)+p.templeLift*fall*4.2
    d[j+2]+=(z+74)/100*crest+2.5*fall*cos(theta*5)
 }
}

// Projected hair volume is controlled at three heights. The nape layer
// travels down to the cloth between the two longer shoulder routes.
// Grouped, staggered curls continue through the bevel at the free ends.
function sectionLocks(A,p,P,d,first,kind){
 const {r,s,n,id,front,child,theta,rand,fine}=A
 const H=p.head,side=theta<0?-1:1,bob=kind===2
 const a=abs(theta),flip=S(.21,.96,p.hemTurn)
 const curl=S(.26,.93,p.curl),short=bob?S(.02,-.39,p.hairLength):0
 const large=curl*S(-.05,.57,p.waveSpace)
 const family=Math.round((a+.028*s)*5)
 const fringe=a>1.42
 const f=.53*noise(family*2.11+side)+.47*noise(1.63*family-.37*side)
 const phase=.24*side+2.1*f+1.8*p.waveShift+.36*child+.48*r
 const landing=hash(5*id+7.76)
 const length=hash(3.24*id+1.456)
 const loose=clamp(p.lockSpread*.59+.25+.33*p.disorder)
 const bank=clamp((a-1.66)/.67)
 const xlane=(front?mix(111+20*large,41-14*large,bank):sin(min(a,1.57))*(103+9*large))
 const zone=S(.86,.02,abs(a-1.6))
 const lining=n===25
 const share=lining?1:zone*(.23+.71*landing)
 for(let i=1;i<n;i++){
    const j=3*(first+i),t=i/(n-1)
    let x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
    const fall=S(42,-36,y)*S(.02,.4,t),tip=S(.76,1,t)
    const u=phase+(16-y)*(bob?.086:.054)*(1.-.27*p.waveSpace)
    const wind=sin(u)+.21*sin(2*u+.84)
    const roll=cos(u)+.19*cos(2*u)
    const air=loose*(.46+.54*rand)
    const decor=.47+.53*rand
    const size=(bob?15:20)*curl*decor
    let w=fall*(air*(1.38*child+3.3*r)+.63*size*wind)
    let v=fall*(air*(1.35*child+2.6*s)+.62*size*roll)
    if(bob){
       const end=S(-18,-96,y)
       // Draw a soft C / J bevel just before the perimeter.
       const lock=fringe?1:.31
       const bell=sin(PI*end)
       w+=lock*((3+6*short)*bell-(11-7*short)*end
          +short*tip*(17*sin(2*phase)+7*child+4.3*s))
       v+=lock*(-3*bell+11*end)+tip*(6*r+9*short*cos(2*phase))
       x+=side*min(1,a)*w
       z-=cos(theta)*v
       y+=tip*(3*s+3*child+short*(7*roll+9*wind+6*r+7))
    }else{
       const depth=S(-38,-114,y),shoulder=S(-104,-172,y)
       const curve=phase+(17-y)*(.055-.013*p.waveSpace)
       const lap=S(-91,-197,y)
       let lockX=xlane+6*s+8*r+5*child+size*1.21*sin(curve)+4*large
       let lockZ=(front?-105:-127)+10*s+14*r+6*child+size*cos(curve)
       if(front)lockZ+=105*S(-104,-235,y)+24*large
       else lockZ-=100*S(-98,-196,y)
       x+=side*(w+tip*child*4)
       z+=(front?1:-1)*v
       if(front){
         const l=.79*lap*(.24+.76*curl)
         x=mix(x,side*max(22,lockX),l)
         z=mix(z,lockZ,l*.77)
       }
       // Pack a short lining over each shoulder. The existing cloth
       // collision volume will project this layer onto the collar slope.
       const mid=share*depth*(1-S(-124,-175,y))
       const seam=-114+12*r+14*child+8*s+(front?16:-18)*shoulder
       z=mix(z,seam,mid)
       x=mix(x,side*(H.rx+12+14*rand+3*r+2*s+H.sx),mid*(.85-.34*curl))
       // Outward bend starts late. End direction, start of the curl and
       // curl radius are separate to avoid a straight diagonal cut.
       const kick=flip*S(.83,.99,t)
       x+=side*kick*(12+9*r+6*child)*S(.42,1.5,a)
       y+=kick**1.5*(8+3*s)+tip*(4*child+8*(length-.5))
       z+=kick*(front?7:-5)
    }
    d[j]=x-P[j]*.01;d[j+1]=y-P[j+1]*.01;d[j+2]=z-P[j+2]*.01
 }
}

// The outer locks expose the cut. Their arcs wind independently of the
// denser lining so that a wave has more than a uniform sinusoidal edge.
function exterior(A,p,P,d,first,kind){
 const {n,theta,r,s,child,rand,fine,front,id}=A
 const bob=kind===2,side=theta<0?-1:1,a=abs(theta)
 const intensity=S(.22,.88,p.curl),short=bob?S(.1,-.38,p.hairLength):0
 const flip=S(.18,.91,p.hemTurn)
 const flank=S(.54,1.37,a)
 const waveScale=S(-.24,.72,p.waveSpace)
 const cluster=Math.floor(a*(bob?6.4:4.3)+.47*rand)
 const group=hash(cluster+side*729.1)
 const coat=S(.2,.86,rand+.32*fine)
 const out=(.25+.75*coat)*flank
 const p0=group*6.28+.5*side+1.82*p.waveShift
 const window=hash(84.63*id)
 for(let i=1;i<n;i++){
   const j=3*(first+i),t=i/(n-1)
   let x=(P[j]*.01+d[j])*side,y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const free=S(.05,.37,t)
   const fall=free*S(55,-18,y)
   const roll=fall*S(-124,-27,y)
   const tip=S(.72,1,t)
   const flutter=3*child+3*r+4*s
   if(bob){
     const turn=p0+(.066-.017*p.waveSpace)*(22-y)+.39*r+.17*child
     const loose=short*intensity
     const c=sin(turn),g=cos(turn)
     const w=out*roll
     x+=w*(10*loose+flutter+17*loose*c)
     z+=w*(15*loose*g+3.3*s+3.2*child)
     const b=S(-13,-60,y)*flank
     if(b){
       // Between ear and nape the wave turns out first. Its ends cross
       // back in the direction of the jaw rather than dropping vertically.
       const under=S(.49,.91,a)
       const u=.19+11.6*(t-.51)+p0
       const radius=17+9*window+3*child
       const toward=side*p.sideTuck
       const lane=clamp(.5*(a-.61))
       const length=60+9*r+6*child+10*group+15*p.graduation*lane+31*(p.hairLength+.31)
       const lower=S(.59,.99,t)
       const tx=(70+27*lane+6*group)*under+radius*sin(u)+9*s
       const tz=-142+88*lane+radius*cos(u)+7*s-14*toward
       const ty=-length+9*cos(u-1.8)+7*r
       const shape=b*loose*(.47+.51*coat)*.81
       x=mix(x,tx,shape)
       z=mix(z,tz,shape*.83)
       y=mix(y,ty,shape*lower*.9)+loose*tip*(6*g+3*s)
     }
     x-=short*S(.77,1,t)*22*flank
     z+=tip*(5*flank+10*short*flank-3*short)
     if(short<.1){
       y+=tip*(3*s+3*child+4*group)
     }
   }else{
     const gleam=waveScale*intensity
     const u=(6-y)*(.067-.015*waveScale)+p0+.37*r+.23*child
     const wave=sin(u),turn=cos(u)
     const bend=(.12+.88*intensity)
     const long=free*S(32,-160,y)
     const lift=fall*S(-176,-24,y)
     x+=lift*flank*(7*intensity+1.52*s+3*r)
     z+=lift*flank*(7*turn*bend+3.5*child)
     x+=out*long*(6.1*wave+3*s+5*child)*bend
     if(front){
       // Keep a continuous veil above the temple. A few longer strands
       // cross in front of the ear, others return just above its root.
       const pane=flank*fall*(1-S(-65,-143,y))
       const behind=clamp(.28+.85*p.earReveal+.72*side*p.sideTuck)
       const open=S(.18,.91,behind)
       const visible=S(.39,.92,window)*(.38+.61*(1-open))*(1-.31*flip)
       const w=pane*visible
       const lobe=68+18*group+8*r+4*child+9*intensity*wave
       x=mix(x,lobe,w)
       z=mix(z,-39+22*group+13*turn*bend+4*child,w)
       if(gleam>0){
         // Shorter waterfall layers stop on different sides of a bend.
         const drop=S(-111,-261,y)
         x=mix(x,x*.84+11+4*wave+.34*flutter,drop*gleam)
         y+=tip*gleam*(18*s+22*(.4-window))
       }
     }
     if(flip>0){
       const early=S(.74,.91,t)
       const bevel=S(.91,1,t)
       // The last 16% turns outward and up; shoulder contact is resolved
       // separately on the exact triangles during motion.
       y+=flip*flank*(14*bevel-6*early+6*child*tip)
       x+=flip*flank*(8*bevel-6*early)
     }
   }
   d[j]=x*side-P[j]*.01
   d[j+1]=y-P[j+1]*.01
   d[j+2]=z-P[j+2]*.01
 }
}
// Drape an uninterrupted hair section to the shoulder. In the clavicle
// region individual groups split to the front or rear of the garment.
function perimeter(A,p,P,d,first){
 const {n,r,s,child,rand,id,front,theta}=A
 const H=p.head,side=theta<0?-1:1,a=abs(theta)
 const sideLock=S(.55,1.48,a),back=S(1.35,.04,a)
 const flip=S(.21,.96,p.hemTurn)
 const curl=S(.30,.84,p.curl)
 const long=curl*S(.02,.62,p.waveSpace)
 const family=.8*noise(4.1*Math.round(6*a)+side)+.2*noise(6*id)
 const mode=family*1.19+.62*r+.2*child+1.8*p.waveShift+side*.45
 const angle=clamp((a-1.69)/.64)
 const fraction=hash(51.712*id)
 const lane=clamp(angle+.13*s+.08*child)
 const swing=2.8*family+3*r+3*s
 const section=clamp(.45*rand+.23*fraction+.32*lane)
 const carry=1-S(.14,.64,lane)
 for(let i=1;i<n;i++){
   const j=3*(first+i),t=i/(n-1)
   let x=(P[j]*.01+d[j])*side,y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   const free=S(.36,.61,t)
   const tip=S(.81,1,t)
   const across=S(-38,-140,y)*free
   const drape=S(-123,-207,y)
   const high=S(51,-6,y)*S(-139,-79,y)
   const roll=(19-y)*(.055-.017*long)+mode
   const twist=sin(roll)*curl
   const flow=cos(roll)*curl
   if(front){
     const reveal=clamp(.12+.48*p.earReveal+.31*side*p.sideTuck+.16*carry)
     const veil=(.44+.36*reveal)*high
     const depth=-85+31*lane+11*s+7*child-5*carry+12*flow
     z=mix(z,depth,veil)
     const wrap=clamp(.72+.18*s+ .21*family)
     const goal=-99+38*lane+10*family+10*s+9*child+24*flow+11*long
     const low=-29+28*lane+23*section+9*r+6*child+24*flow+20*long
     z=mix(z,mix(goal,low,drape),wrap*across)
     const width=mix(108+9*long,46-3*long,lane)
     const rim=width+7*r+4*child+6*s+13*twist+7*curl+2*swing
     x=mix(x,rim,(.53+.23*long)*across)
     x+=drape*(15*long*twist-9*tip*(1-curl))
     x+=long*S(-65,-123,y)*(1-S(-168,-229,y))*11
   }else{
     // An unbroken stepped U in back. Keep the middle connected even
     // in the largest wave, where two inward banks may part.
     const fall=S(-54,-170,y)
     z+=fall*(drape*(7+7*curl)-long*8+10*flow)
     const hang=S(-78,-194,y)*sideLock
     const envelope=-171-42*S(-120,-232,y)-(11+9*curl+13*long+7*rand)
     z=mix(z,envelope+17*flow+2*child+6*r+5*s,hang*.89)
     x*=1-.07*back*fall
     x=mix(x,sin(min(a,1.57))*(97+9*rand+25*long+16*twist+4*r+4*s+3*child),fall*back*.57)
     x+=tip*sideLock*(4-8*curl)
   }
   // On the two long curtains some ends turn inward before others.
   // A short wavelength on a single cross section would kink all tips.
   const hem=S(.66,.98,t)
   const skirt=(1-flip)*S(-87,-185,y)
   if(skirt){
     const bank=round(.32+5*a+.5*rand)
     const family=.4*hash(bank+42*side)+.53*rand+.07*fraction
     const u=(-y-72)*(.056-.013*long)+2.7*family+side*.49+.43*child+.47*r+p.waveShift
     const minor=sin(u)*curl,depthRoll=cos(u)*curl
     if(front){
       const w=skirt*(.39+.45*long)
       const off=mix(114+13*long,49-10*long,lane)+3*family+6*s+4*child
       const lateral=off+(12+12*long)*minor+5*family
       x=mix(x,lateral,w)
       x+=skirt*(7*(1-hem)-(17-17*long)*hem-13*hem*(1-curl)*lane)
       z+=skirt*((12+6*long)*depthRoll+6*long+11*hem-8*s)
       z=mix(z,29+5*family+9*lane+21*depthRoll+14*hem,skirt*long*.55)
       y+=skirt*hem*(11*carry-9*lane+5*s+9*long*minor)
     }else{
       const r=sin(min(a,1.57))
       x+=skirt*r*(14*minor-16*hem*(1-curl)-12*hem*long)
       z+=skirt*depthRoll*(10+6*long)
       y+=skirt*hem*(23*r*(1-curl)+23*long*r*r+6*minor)
     }
   }
   const varied=rand*10+5*s+6*child
   const trim=tip*((1-long)*(22*curl+11)+long*(-3+5*family))
   y+=trim
   if(flip>.0){
     // Rotate the last fifth around a horizontal axis, as with a brush.
     // Force the tip tangent out and slightly upward on each shoulder.
     const start=S(.53,.79,t)
     const pivot=.70+.088*fraction+.047*s+.038*r
     const p1=S(pivot-.17,pivot+.11,t),p2=S(pivot,pivot+.22,t)
     const reach=sideLock*(.46+.43*section+.18*r)
     const X=sin(min(a,1.57))*(H.rx+3+H.sx*.75)+9*r+4*child+5*s
     const Y=-174+varied-28*(p.hairLength+.14)+10*reach+9*family
     const rad=(37+11*p.tipTurn+14*rand+5*child+8*s)*reach
     x=mix(x,X+rad*p2+(8+6*s)*sin(p2*PI-.84),flip*start)
     y=mix(y,mix(Y+46,Y,p1)+p2*p2*(6+21*reach),flip*start)
     z+=flip*start*(front?-24+27*p2:18-30*p2)
   }
   d[j]=x*side-P[j]*.01;d[j+1]=y-P[j+1]*.01;d[j+2]=z-P[j+2]*.01
 }
}

// The layer over the ear is applied after the styling passes. Otherwise
// the part and fringe can silently close the opening the user just made.
function openTemple(A,p,P,d,first){
 const {n,id,rand,child,r,s,theta}=A
 if(A.wisp||A.fringe)return
 const sign=theta<0?-1:1
 const curl=S(.29,.80,p.curl)
 const long=curl*S(.15,.64,p.waveSpace)
 const flip=S(.26,.79,p.hemTurn)
 const on=S(.19,1.05,p.earReveal+.56*p.sideTuck*sign-.54*flip)
 const lane=hash(2.781*id+.62)
 const toward=n===40||n===25||lane>.036
 const amount=on*(toward?.94:.70)
 const phase=1.32*lane+.25*s+1.92*p.waveShift+sign*.4
 const stem=S(.01,.85,p.templeLift)
 for(let k=1;k<n;k++){
   const j=3*(first+k)
   const x=.01*P[j]+d[j],y=.01*P[j+1]+d[j+1],z=.01*P[j+2]+d[j+2]
   const arc=S(.055,.37,k/(n-1))
   const w=arc*S(41,73,abs(x))*S(-148,-76,z)*S(37,-19,z)*S(68,12,y)*S(-100,-33,y)
   const along=amount*w
   if(along>.001){
     const goal=toward?-112-8*rand+7*r+5*s+3*child:-19+3*child+8*s
     const roll=sin((-y+7)*.053+phase)
     const target=goal+curl*roll*(9+5*long)
     const travel=toward?min(0,target-z):max(0,target-z)
     d[j+2]+=travel*along
     d[j+1]+=along*(toward?10+8*stem:3)*S(-84,8,y)
     d[j]+=along*sign*(4+8*s+5*child+curl*8*cos((-y+7)*.053+phase))
   }
   // Broad waves turn above the brow and roll toward the ear.
   const lifted=arc*S(96,53,y)*S(23,46,y)*S(-78,12,z)*S(19,68,abs(x))
   d[j+1]+=lifted*stem*(3+10*curl)
   d[j+2]-=lifted*(3+11*curl)
   const crest=S(11,55,y)*S(102,67,y)*S(-17,19,z)*arc
   d[j+2]-=crest*(4+14*long+3*curl)
   d[j+1]+=crest*long*4
   if(y< -38&&z> -137){
      const volume=arc*S(-34,-77,y)*S(-151,-86,y)*S(48,85,abs(x))
      d[j+2]+=volume*(9+8*curl)*S(-138,-82,z)
      d[j]+=sign*volume*(1+3*long)
   }
 }
}

// Sweep the short temple pieces away from a high ponytail. Leave the
// follicle and elastic fixed. The tail widens after it clears the band.
function gatherCrown(A,p,P,d,first,join){
 const {n,id,s,r,rand,child,theta}=A
 const clear=S(.68,.07,p.curtain)
 if(!clear)return
 const band=join<n
 const side=A.root[0]<0?-1:1
 const phase=2*PI*hash(id*1.23+.72)+.21*s+.13*child
 const group=round(5*phase/PI)*PI/5
 const cross=round(7*theta)+p.waveShift
 for(let i=1;i<n;i++){
   const j=3*(first+i)
   const x=P[j]*.01+d[j],y=P[j+1]*.01+d[j+1],z=P[j+2]*.01+d[j+2]
   if(i>join){
      const t=(i-join)/(n-1-join)
      const open=clear*S(.13,.39,t)
      const wave=sin(12*t+2*p.waveShift+.78*cos(group)+.24*r+.13*child)
      const free=S(14,-74,y)*S(-209,-162,y)
      const breadth=free*open*(.65+.35*p.tailBloom)
      d[j]+=breadth*(x*.16+5*sin(group)+4*r+4*cos(9*t+group))+open*(3.5*cos(8*t+group)-12*p.tailSwing)
      const tip=S(.73,.97,t)
      d[j+2]+=open*(18+6*wave-9*cos(9*t+group)+6*s-tip*(8+13*rand+12*wave+9*cos(group)))
      d[j]+=open*tip*(7*wave+4*child+3*s)
      d[j+1]-=open*(10+5*s+4*wave+tip*(8*rand-4+5*child))
      continue
   }
   if(i===join)continue
   const t=i/join
   const w=clear*S(.04,.45,t)*(band?S(.97,.64,t):1)
   if(!w)continue
   const flank=S(75,33,y)*S(-83,-23,y)*S(30,64,abs(x))*S(-132,-59,z)
   const above=S(4,45,y)*S(124,64,y)
   if(band){
      const arch=above*S(-119,-48,z)*S(18,52,abs(x))
      const loft=w*arch*(1.4+3*rand+1.7*r+1.6*child)
      d[j]+=Math.sign(x)*loft
      d[j+1]+=loft*.64
      d[j+2]+=loft*.39
      const crown=w*S(56,108,y)*S(75,47,abs(x))
      d[j+1]+=crown*(3.3*sin(1.7+abs(x)*.057)+1.4*sin(1.63*cross)+1.5*r+1.5*child)
      d[j]+=crown*x*.038
      d[j+2]-=w*flank*(7+5*s)
   }else if(!A.wisp&&!A.fringe){
      const fold=w*flank
      d[j+2]-=fold*(28+16*rand+6*r)
      d[j+1]+=fold*(29+12*rand+7*s)
      d[j]+=side*fold*(1+3*child)
   }
 }
}

// Long wisps at the temple run in front of the ear and open
// towards the jaw. Isolate a few clusters instead of thinning all of them.
function loosenTemple(A,p,P,d,first){
 const {id,r,s,n,child,theta}=A
 if(hash(8.13*id+4.7)>.28+.48*p.curtain)return
 const side=theta<0?-1:1
 for(let h=1;h<n;h++){
   const j=(first+h)*3,t=h/(n-1),a=S(.31,.97,t)
   const x=abs(P[j]*.01+d[j])
   const arc=t*(12.2+1.2*s)+.74*side+.48*r
   d[j]+=a*side*(73+11*cos(arc)+6*s+2*child+.4*p.head.sx-x)
   d[j+1]-=a*(36+9*s+24*p.curtain+12*r)
   d[j+2]+=a*(-16+20*sin(arc)+4*r+5*s)
 }
}

// The first layer of the part comes forward before it splits. Its low
// undercurl covers the transition from the scalp to the raised fans.
function partReturn(A,p,P,d,first,paint,skin,pins,edge){
 const {n,id,root,r,s,child,theta}=A
 if(n!==27&&n!==23||A.wisp||A.fringe||hash(id*3.661+.3)>.23)return
 const side=theta<0?-1:1,H=p.head
 const offset=.84*p.part+2.7*p.partCurve
 const row=hash(id*2.91+.56),layer=hash(id*8.735+.341)
 const broad=S(.0,.71,-side*p.parting)
 const origin=offset+side*(3*layer-3.7+child)+.94*s
 placeForelock(skin,pins,first,root,origin,-12+7*row+2.8*s+2*child+9*edge)
 for(let m=0;m<3;m++)d[3*first+m]=root[m]-P[3*first+m]*.01
 const Hx=(a,q=1)=>a*side*H.rx/73+offset*q+1.1*r+.93*child
 const shelf=H.front+17+3*r+2*child+5*layer
 const softness=S(.36,.82,p.curl)*S(.53,.04,p.waveSpace)*(1-S(.24,.81,p.hemTurn))
 const low=66+10*row+5*r+3.6*child+H.sy+8*edge-(14-14*row)*softness
 const face=6*p.templeLift+3*s+3*child+2.7*p.frameAngle+3*p.earReveal-7*softness
 const [x,y,z]=root
 const arc=2.7*broad*p.templeLift
 const path=[root,[x+side*.2,y+1+3*row,z+8],
   [Hx(-1.4+layer-5*softness),low+6+arc+10*softness*row,shelf],
   [Hx(5+3*layer),low+4+arc+9*softness*row,shelf+6],
   [Hx(16+4*layer,.91),low+.28*face,shelf+9],
   [Hx(29+3*s,.79),low-10+.42*face,shelf+8+3*layer],
   [Hx(45+3*r,.56),low-24+face,shelf+4],
   [Hx(62+2*r,.24),low-34+face,shelf-10+4*s],
   [Hx(73+4*s,0),26+face,shelf-30+7*s],
   [Hx(78+5*s,0),17+face,-48+6*layer],
   [Hx(79+6*s,0),5+face,-79+6*r],
   [Hx(78+5*r,0),-7+face,-103+10*layer],
   [Hx(74+8*r,0),-30+face,-118+12*layer],
   [Hx(66+6*r,0),-55+face,-123+8*layer]]
 paint(path,first,n,()=>1)
}
