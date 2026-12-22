// Per-guide rest shapes. Each control changes the curve in the local scalp
// frame. The GPU then simulates the motion of this new set of guide shapes.
import {clamp,smooth}from '../rig.js'
import {bodyKeys}from './blowout.js'
import {fallKeys}from './temple-locks.js'
import {whorlKeys}from './whorl.js'
import {crownKeys}from './crown-comb.js'
import {edgeKeys}from './hairline.js'
export const flowKeys=['earReveal','templeLift','tailArc','tailSwing','sideTuck','partCurve','waveShift','graduation','pomade','grooves',...bodyKeys,...crownKeys,...fallKeys,...edgeKeys,...whorlKeys,'taperHeight','frameLength','frameAngle','separation','layers','rootAir','lockSpread','waveSpace','tipTurn','topFlow','templeFlow','napeFlow','taper','fringeDrop']
const {abs,cos,sin,sqrt}=Math
export function styleFlow(data,c,d){
 const rule=k=>c[k]||0
 const kind=data.head.kind||0
 const top=rule('topFlow'),side=rule('templeFlow'),back=rule('napeFlow'),tip=rule('tipTurn')
 const air=rule('rootAir'),spread=rule('lockSpread'),pitch=rule('waveSpace'),taper=rule('taper')
 const bang=rule('fringeDrop'),P=data.points,curly=rule('wave')
 const short=kind===1,cut=kind===0,loose=kind>1
 if(!flowKeys.some(k=>c[k])&&!curly&&kind===0)return
 let a=data.head.cap
 for(let ix=0;ix<data.style.length;ix+=7){
  const n=data.style[ix],start=a*3,last=start+(n-1)*3
  const tint=data.style[ix+6],freedom=data.style[ix+3],zone=data.zones?.[ix/7]||0
  const x0=P[start]*.01,y0=P[start+1]*.01,z0=P[start+2]*.01
  const e=P[last]*.01,l=P[last+1]*.01,h=P[last+2]*.01
  const join=(data.joins?.[ix/7]||0)/65535
  const knot=zone===3
  const phase=sin(x0*.127+z0*.039)*1.8+cos(y0*.163-z0*.03)*.79+tint*1.64
  const family=.79*sin(e*.061+phase*.23)+.45*cos(h*.046-y0*.061)+.21*(tint-.5)
  const random=sin(ix*1.74547)*.71+cos(ix*.3756)*.51
  const freq=(short?.20:cut?.109:.044)*(1.-.51*pitch)*(1.+.125*family)
  let length=0
  for(let i=0;i<n;i++,a++){
   let j=a*3
   if(i===0)continue
   let x=P[j]*.01,y=P[j+1]*.01,z=P[j+2]*.01,dx=P[j]-P[j-3],dy=P[j+1]-P[j-2],dz=P[j+2]-P[j-1]
   length+=.01*sqrt(dx*dx+dy*dy+dz*dz)
   const t=i/(n-1),bias=clamp(length/(short?7:cut?29:55)),mid=smooth(0,.51,t)
   const attach=knot?smooth(join-.112,join,t)*smooth(join+.135,join,t):0
   const u=knot?clamp((t-join)/(1.-join)):t
   const tail=zone>0?smooth(join+.01,1.,t):0
   const shape=(1.-attach)*bias
   let root=shape*(short?1.:.37+.63*sin(2.67*t))*(1.-tail)
   const temple=smooth(37,76,abs(x))*smooth(101,42,y)*smooth(-113,-6,y)
   const nape=smooth(-104,-163,z)*smooth(84,-33,y)
   const forehead=smooth(-41,17,z)*smooth(20,70,y)
   const vertex=smooth(38,99,y)
   const sideSign=Math.sign(x)
   let X=0,Y=0,Z=0
   // Lift the advancing side of a lock, never its material root or tie.
   const plume=air*root*(short?2.65:cut?7.2:10.25)*(.76+.22*family+.11*random)
   const px=x*.0137,py=(y-12)*.01031,pz=(z+74)*.0098
   const inv=1/Math.max(.75,sqrt(px*px+py*py+pz*pz))
   X+=plume*px*inv;Y+=plume*py*inv;Z+=plume*pz*inv
   let sweep=shape*mid*(1.-tail)*(.74+.19*freedom+.23*family)
   // Tangential flow around the temples, divergence along the part, and
   // independent direction and length at the occipital hairline.
   let pivot=sweep*top*vertex*(short?6.5:20.)*(.55+.45*forehead)
   X+=pivot;Y-=pivot*px*.49;Z-=pivot*px*.32
   const turn=sweep*temple*side*(short?5.23:cut?18.32:24.1)
   X+=turn*pz*sideSign*.76;Z-=turn*abs(px);Y+=turn*.28
   const napeMove=shape*nape*(1.-.78*tail)
   X+=napeMove*back*(short?3.9:14.24)*(.87+.13*random)
   Y+=napeMove*(taper*(short?2.3:cut?12.8:6.)+back*family*2.)
   Z+=napeMove*back*px*(-11.7)
   const under=shape*temple*taper
   X-=under*sideSign*(short?1.2:cut?8.11:4.1)
   Y+=under*(short?1.12:cut?8.:4.66)
   if(cut&&z>-46&&y>12){
    const extent=smooth(-27.,15.,z)*smooth(19,57,y)*smooth(70,39,abs(x))
    const drop=bang*extent*sweep*t*(26.+4.3*family)
    Y-=drop
    X+=(bang*2.51*random-.21*(x-6)*Math.max(0,bang))*extent*t*t
    Z+=Math.abs(drop)*.41
    Y=Math.max(Y,Math.min(0.,23.-y))
   }
   if(short){
    const gradient=rule('taperHeight')*smooth(28.,64.,abs(x0)+smooth(-118.,-160.,z0)*60.)*smooth(67.,-9.,y0)
    X-=.41*gradient*(x-x0);Y-=.41*gradient*(y-y0);Z-=.41*gradient*(z-z0)
    const cropped=rule('hairLength')
    const spike=smooth(51.,109.,y)*cropped
    const clump=sin(x0*.166+.061*z0)+.46*cos(z0*.209-.13*x0)+.31*random
    const loose=Math.max(0,spike)*t*t
    X+=spike*(x-x0)*.33+loose*(2.1*clump+.67*family)
    Y+=spike*(y-y0)*.67+loose*(2.66*clump+1.8*family)
    Z+=spike*(z-z0)*.73+loose*(1.36*family+.57*clump)
    // Front hair leans over the forehead. A gradual transition at the
    // ridge avoids a visible change of height at the top of a fade.
    Y-=loose*forehead*(3.11+.42*random)
    Z+=loose*forehead*3.46
   }
   // Wavelength is measured down a strand. Adjacent bundles share a broad
   // bend while subgroups have their own phase and finer bend.
   const spreadWeight=(short?.69:cut?2.94:5.25)*spread
   let main=length*freq+phase*.63+family*.82
   const active=shape*(.26+.74*smooth(.1,.91,t))
   let ripple=(curly*(short?1.:cut?3.1:zone===3?8.5:kind===2?6.9:7.2)+spreadWeight*.69)*active
   X+=ripple*(.84*sin(main)+.29*cos(1.81*main+random))
   Y+=ripple*.29*cos(main+1.2*random)*(1.-tail)
   Z+=ripple*(.67*cos(main*.83+phase)+.32*sin(main*1.57))
   const space=spreadWeight*shape
   X+=space*(.75*sin(phase+random*1.4+7.3*t)+t*t*random)
   Y+=space*(.75*cos(phase+6.1*t)+t*t*family*1.41)
   Z+=space*.86*sin(11.4*t+random*2.6)
   if(knot){
     // Isolated waves downstream of the band, never fan the roots away
     // from the elastic, including when the length slider is adjusted.
     X+=tail*spread*(x-18)*.33;Z+=tail*spread*(z+224)*.22
   }
   const curl=tip*shape*smooth(.62,.97,u)*(short?1.56:cut?6.9:18.5)*(.78+.36*family)
   X+=curl*(knot?1.:sideSign*.86);Z+=curl*(knot?-.71:.44);Y+=.25*Math.abs(curl)
   // Do not let bundles bury themselves behind the cheek or pass through
   // the ear when an artist changes the direction of the whole groom.
   if(loose&&zone===1&&n<28&&n!==25){
    // Graduated front sections above the temples can slide back behind
    // the ear or curve toward the cheek without moving the part.
    const f=smooth(.06,.83,t)
    const release=smooth(.31,.97,t)
    const size=(n===27?.79:1.)
    const drop=rule('frameLength')*(n===27?31.:38.)
    const swing=rule('frameAngle')*(.79+.32*tint)
    X+=swing*sideSign*(12.*f+9.*Math.sin(Math.PI*t))
    Y-=f*drop*size+release*2.5*family
    Z-=swing*(11.*f+24.*release)
   }
   if(loose&&zone>0&&!knot&&y<55&&y>-119&&z>-117){
    const guard=smooth(-110,-28,y)*smooth(56,17,y)*smooth(-119,-63,z)
    const outer=sideSign*(x+X+d[j])
    X+=guard*Math.max(0.,(64.-.003*y*y)-outer)*sideSign
   }
   d[j]+=X;d[j+1]+=Y;d[j+2]+=Z
  }
 }
}
