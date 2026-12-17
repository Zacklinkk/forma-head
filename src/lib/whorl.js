import {smooth}from '../rig.js'
export const whorlKeys=['whorlX','whorlZ','whorlTwist','topCrop']
// Transport a short shaft by rotating it about the local scalp normal.
// The helix changes the tangential direction only. The root, elevation and
// existing bends survive. Long parted styles have a separate comb.
export function whorl(data,c,d){
 if(data.head.kind!==1||!whorlKeys.some(k=>c[k]))return
 const sx=(c.whorlX||0)*33,sz=(c.whorlZ||0)*28,w=c.whorlTwist||0
 const twist=.696+w*(w<0?1.62:.74),length=c.topCrop||0
 const P=data.points
 let start=data.head.cap
 for(let j=0;j<data.style.length;j+=7){
   const n=data.style[j],base=start*3
   start+=n
   const x=P[base]*.01,y=P[base+1]*.01,z=P[base+2]*.01
   const vertex=smooth(40.,96.,y)
   if(!vertex)continue
   const a=x-8,b=z+109,r=Math.hypot(a,b),s=Math.hypot(a-sx,b-sz)
   const weight=vertex*(1-smooth(23,76,Math.min(r,s)))
   if(weight<.001&&!length)continue
   const ax=x/(73*73),ay=(y-12)/(97*97),az=(z+74)/(102*102)
   const inv=1/Math.hypot(ax,ay,az),X=ax*inv,Y=ay*inv,Z=az*inv
   const angle=Math.atan2(b,a)-Math.atan2(b-sz,a-sx)+twist-.696
   const cs=1-weight+weight*Math.cos(angle),sn=weight*Math.sin(angle)
   const h=1/Math.max(.12,Math.hypot(cs,sn)),co=cs*h,si=sn*h
   const factor=1+length*vertex*(length<0?.52:.79)
   for(let i=base+3;i<base+n*3;i+=3){
    const A=(P[i]-P[base])*.01+d[i]-d[base]
    const B=(P[i+1]-P[base+1])*.01+d[i+1]-d[base+1]
    const C=(P[i+2]-P[base+2])*.01+d[i+2]-d[base+2]
    const k=(1-co)*(A*X+B*Y+C*Z)
    d[i]+=factor*(A*co+si*(Y*C-Z*B)+X*k)-A
    d[i+1]+=factor*(B*co+si*(Z*A-X*C)+Y*k)-B
    d[i+2]+=factor*(C*co+si*(X*B-Y*A)+Z*k)-C
   }
 }
}
