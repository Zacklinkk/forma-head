import {clamp,smooth as S}from '../rig.js'
const {abs,cos,sin,max,min,asin,atan2,sqrt,PI}=Math

// A swept part and a comb-back share a continuous chart over the parietal
// arc. u runs across the head and v from the nape to the forehead. The two
// sides of the part have distinct tangents and never swap material roots.
export function pomade(data,c,d){
 const force=c.pomade||0
 if(!force||data.head.kind)return
 const {points:P,style,head,lift}=data
 const across=c.combAcross||0,rise=c.combRise||0,back=c.combBack||0
 const mix=S(.04,.89,abs(across)),turn=across>0?1:-1
 const part=(c.parting||0)*.37-.083*turn
 const comb=c.grooves||0,change=c.disorder||0
 const A=73,B=97,C=100
 let last=head.cap
 for(let b=0;b<style.length;b+=7){
   const n=style[b],base=last*3
   last+=n
   const x=P[base]*.01+d[base],y=P[base+1]*.01+d[base+1],z=P[base+2]*.01+d[base+2]
   const s=P[base]<0?-1:1
   const seed=style[b+6],fine=S(5,15,style[b+2])
   const crest=n===23||n===27||n===18||n===20
   const side=n===13||n===14
   const a=x/A,e=(y-12)/B,f=(z+74)/C
   const len=sqrt(a*a+e*e+f*f)
   const u=asin(clamp(a/len,-.9999,.9999)),v=atan2(f,e)
   const family=sin(v*22.6+u*3.4+.6*cos(8.4*v))
   const scatter=cos(2.73*b+.23)*.63+sin(b*3.29+.53)*.37
   const spread=(.31+.37*change+.14*fine)*scatter
   const groove=(.24+.81*comb)*family
   const arc=crest?1:side?S(37,56,.01*P[base+1])*S(-141,-118,.01*P[base+2]):0
   if(arc<1){
    // The back and sides stay combed close, with a graduated taper.
    const taper=(.31+.27*(c.taper||0))*force*(1-arc)
    for(let m=1;m<n;m++){
     const j=base+m*3,t=m/(n-1)
     const R=P[j]*.01+d[j],Y=P[j+1]*.01+d[j+1],Z=P[j+2]*.01+d[j+2]
     const yy=(Y-12)/B,zz=(Z+74)/C
     const space=lift[j/3-head.cap]*.01*taper*S(0,.31,t)
     const rear=S(-79,-162,Z)
     const pull=(1-arc)*S(18,70,abs(R))*S(9,45,y)*S(-154,-87,Z)
     d[j]-=space*R/A
     d[j+1]+=-space*yy+force*pull*t*4.1
     d[j+2]+=-space*zz-force*pull*t*(8.9-3.*rear)
    }
    if(!arc)continue
   }
   const roll=S(-1.14,-.41,v),front=S(-.62,.91,v)
   const long=crest&&n!==20
   const strength=force*arc*(crest?1:S(41.,74.,y))
   const R=clamp(1.+.32*(c.crownVolume||0)-.29*(c.hairFit||0)+.21*(c.bulk||0),.55,1.46)
   const hairline=S(-14.,3.,z)*S(99.,74.,y)
   const length=(long?1.:crest?.72:.46)*(.92+.13*seed+.14*scatter)
   // Assign the two sides in the material chart. A fitted temple can
   // move under the same part without throwing a guide to the other side.
   // Preserve a narrow, continuous transition for deliberate part edits.
   const x0=P[base]*.01/A,y0=(P[base+1]*.01-12)/B,z0=(P[base+2]*.01+74)/C
   const lane=atan2(x0,sqrt(y0*y0+z0*z0))
   const onPart=lane+(.012+.02*scatter)*sin(3*atan2(z0,y0))-part
   const sweep=S(-.046,.046,onPart*turn)
   // Long guides in the donor cut originate in two lanes beside the part.
   // Comb those lanes across the width of the crest in a back-swept cut.
   const rake=sin(.34*P[base+2]+.13*P[base]+.071*b)*.41+sin(.049*P[base]+.092*P[base+2]+.58*b)*.59
   const band=clamp(u*.95+1.18*rake,-1.08,1.08)
   const frontWind=clamp(.53+.49*rake+.43*scatter+.22*(seed-.5))
   const carry=clamp(.13+.83*frontWind)
   const heavy=.825+.35*(sweep-.5)*S(.0,.2,mix)
   
   const wing=turn*(2*sweep-1)
   const lean=(.72+.28*sweep)*mix
   const channel=S(.015,.17,abs(onPart))
   const seam=1.-.26*mix*(1-channel)
   const glide=(crest?1.-.29*front:1.)
   const combLength=clamp(.96+.25*back+.12*change,.59,1.32)
   const pitch=rise*front
   const travel=length*combLength*(crest?.95+.29*roll:.94)
   const bias=clamp(.6+seed*.43+.19*fine+.07*scatter,.41,1.25)
   const ridge=(crest?(13.9+6.9*roll+4.3*(c.rootAir||0)+4.6*front):8.7)*R
   const peak=(crest?12.8*pitch+1.83*groove+2.16*spread:1.22*family)
   const h=max(2.3,ridge*seam*bias+peak)
   for(let m=1;m<n;m++){
     const j=base+3*m,t=m/(n-1)
     const step=t*(1.11-.11*t)
     const run=travel*step
     const liftIn=S(.0,crest?.38:.24,t)
     const loop=sin(t*PI)
     const flick=(.02*spread+.008*groove)*loop
     const slide=1.-.33*lean*(.43+.53*carry)
     const toSide=(wing*.76*lean*roll*carry+sin(u*1.17)*(.44-.24*lean))
     let X=u+run*toSide+(crest?.099*wing*lean:0)*loop+flick
     let Z=v-run*slide*glide+.072*loop*front*roll*(1+rise)+flick
     if(crest){
       Z-=step*t*(.19+.23*back)
       X+=roll*(.053*spread+.082*(c.sweep||0))*step
       X+=wing*mix*liftIn*(1-channel)*.076
       X+=(1.-.87*mix)*S(0,.38,t)*(band-u)*(.84+.16*loop)
       X+=mix*(wing*.106+.109*scatter)*S(.0,.29,t)*roll*carry
       // Roll the temple ends inward, leaving room for the short return.
       const end=1.-.46*S(.41,1,t)
       X=1.29*Math.tanh(X*(.93+.14*end))
       Z-=roll*loop*(.09*lean+.031*(1.-mix))
       Z+=liftIn*front*(.034*groove+.052*scatter*(.69+.2*change))
     }else{
       // A shorter return along the temporal ridge protects the ear.
       const mid=S(.45,1.25,abs(u))
       Z=v-run*(.92-.29*mid)
       X=u+step*s*mid*(.14-.056*back)+flick
     }
     X=clamp(X,-1.47,1.47)
     const crestShape=crest?(1.-.58*S(.46,1.04,abs(X)))*(1.-.25*mix*(1.-heavy)*2.85):1.
     const nap=crest?S(.0,.305+.133*carry,t)*(.97+.19*front):liftIn
     const cap=nap*h*crestShape*(1.-.78*S(.37,.99,t))*(.46+.54*roll)*(.82+.18*front)
     const fall=1.2*loop*sin(8*t+2*family+2.1*seed)
     const H=cap+fall*.83
     const rr=len+(1-len)*S(0,.65,t)
     const rollIn=cos(X)
     let U=sin(X)*(A*rr+.86*H)
     let Y=12+rollIn*cos(Z)*(B*rr+H)
     let W=-74+rollIn*sin(Z)*(C*rr+.86*H)
     if(crest){
       const combWave=front*loop*roll*(.43+.57*crestShape)*heavy
       Y+=combWave*(2.6+3.5*rise+.52*groove)
       W+=combWave*(6.6+8.4*rise+2*spread)
       U+=combWave*turn*lean*5.7
       if(mix>0){
        // A shallow groove runs from the front-of-head part to the crown.
        const grooveU=part+.035*sin(Z*1.69+.22)
        const du=X-grooveU
        const g=S(.192,.016,abs(du))*S(-.53,.3,Z)*liftIn*mix*roll
        U+=g*wing*5.2;Y-=g*5.1;W-=g*4.9
       }
       Y+=S(.4,1,t)*hairline*(3.8-3.*back)
     }
     d[j]+=strength*(U-P[j]*.01-d[j])
     d[j+1]+=strength*(Y-P[j+1]*.01-d[j+1])
     d[j+2]+=strength*(W-P[j+2]*.01-d[j+2])
   }
 }
}
