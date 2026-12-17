import {smooth,clamp} from '../rig.js'
const {sqrt,max,abs,sin,cos,atan2}=Math
export const crownKeys=['combAcross','combBack','combRise']

// A rotation of a complete guide in an ellipsoid chart. The axis passes
// through the material root, so the centre of the part can be recombed
// without sliding the follicle, or pulling the end straight through the head.
export function crownComb(data,c,d,rotations){
 rotations.fill(0)
 const across=c.combAcross||0,back=c.combBack||0,rise=c.combRise||0
 if(data.head.kind||(!across&&!back&&!rise))return
 const force=clamp(sqrt(across*across+back*back)),forward=max(0,-back)
 const p=data.points,s=data.style,A=75,B=97,C=98
 let base=3*data.head.cap
 for(let g=0;g<s.length;g+=7){
  const size=s[g],start=base,last=start+3*(size-1)
  base=last+3
  const xr=p[start]*.01,yr=p[start+1]*.01,zr=p[start+2]*.01
  const xt=p[last]*.01,yt=p[last+1]*.01,zt=p[last+2]*.01
  const crown=smooth(41,85,yr)*smooth(-128,-66,zr)*smooth(70,29,abs(xr))
  const fringe=smooth(-66,6,zr)*smooth(47,83,yr)*smooth(66,29,abs(xr))
  const top=max(crown,fringe)
  if(top<.001)continue
  const family=sin(.125*zr+.094*xr)+.41*cos(.12*xt-.032*zr)
  const seed=sin(g*.758)*.59+cos(g*.335)*.41
  const dx=p[start]*.01+d[start],dy=p[start+1]*.01+d[start+1],dz=p[start+2]*.01+d[start+2]
  const a=dx/A,b=(dy-10)/B,e=(dz+70)/C
  const inverse=1/sqrt(a*a+b*b+e*e)
  const x=a*inverse,y=b*inverse,z=e*inverse
  // Use the chord of the shaft inside its local tangent plane. The
  // neighbouring sub-locks share a direction but keep their own turns.
  const tx=(xt-xr)/A,ty=(yt-yr)/B,tz=(zt-zr)/C
  const rr=x*tx+y*ty+z*tz
  const px=tx-x*rr,py=ty-y*rr,pz=tz-z*rr
  const region=top*smooth(.003,.038,px*px+py*py+pz*pz)
  const farSide=smooth(-14,52,-Math.sign(across)*xt)*smooth(.14,.75,abs(across))
  const cover=region*(1-.88*farSide)
  const front=smooth(-66,0,zr)
  const vx=across*1.23+(.0094+.005*forward)*xt+.21*family+.084*seed
  const vy=back*.45*front-.12*forward
  const vz=-back-.19*abs(across)+.166*cos(xt*.109+zr*.071)+.108*seed
  const ux=py*vz-pz*vy,uy=pz*vx-px*vz,uz=px*vy-py*vx
  const turn=atan2(x*ux+y*uy+z*uz,px*vx+py*vy+pz*vz)
  const guard=size<=14&&zr>-24&&yr<86
  const angle=clamp(turn,-2.17,2.17)*force*cover*(guard?.11:.94)
  const bend=cos(angle),roll=sin(angle)
  const lift=rise*top*(guard?.46:1.)*(.43+.57*front)*(14.3+family*2.1+seed*2.9)

  // Match the strip and child fibres to the new guide frame. Store
  // the spin quaternion once per lock rather than once per vertex.
  const st=sin(.5*angle),g0=g/7*4
  rotations[g0]=x*st;rotations[g0+1]=y*st;rotations[g0+2]=z*st;rotations[g0+3]=cos(.5*angle)
  for(let j=start+3;j<=last;j+=3){
   const t=(j-start)/(last-start)
   const X=(p[j]*.01+d[j])/A,Y=(p[j+1]*.01+d[j+1]-10)/B,Z=(p[j+2]*.01+d[j+2]+70)/C
   const q=(X*x+Y*y+Z*z)*(1-bend)
   let u=X*bend+q*x+roll*(y*Z-z*Y)
   let v=Y*bend+q*y+roll*(z*X-x*Z)
   let w=Z*bend+q*z+roll*(x*Y-y*X)
   const m=smooth(0,.39,t)
   const h=lift*m*(1-.68*smooth(.44,1,t))
   // Roll the tips out at the eyebrow, retaining different lengths
   // across the fringe. Never move the material root.
   const floor=(25.2+3.7*family+2.4*seed)/B
   const limit=smooth(0,.71,w)*smooth(1.,.44,abs(u))*force*m*top
   const clipped=max(0,floor-v)
   if(clipped&&limit){
    const R=v*v+w*w
    v+=clipped*limit
    w=sqrt(max(.00001,R-v*v))
   }
   // The last third is free. Spread cut ends on the forehead even
   // when originally separate locks now point toward the same spot.
   const ends=force*top*smooth(.47,.99,t)*smooth(.58,.92,w)*smooth(.97,.51,v)
   const split=seed*.69+.31*sin(g*.391+.7*zr)
   u+=ends*(.064*split+.017*family)
   v+=ends*(.057*seed+.021*family)
   w-=ends*max(0.,w-.904)*.23
   d[j]+=A*(u-X)+h*u*.48
   d[j+1]+=B*(v-Y)+h
   d[j+2]+=C*(w-Z)+h*w*.46
  }
 }
}
