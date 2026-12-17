// In the neck frame, integrate rotational acceleration, centrifugal acceleration
// and the change of gravity. Each guide family has a different stiffness, mass,
// damping and anchor. A 5-link chain transmits the movement from root to tip.
import * as T from 'three'
import {follicles}from './follicles.js'
import {clamp,smooth,rad}from '../rig.js'
const STEPS=5,columns=6
export function hairDynamics(data,objects,guides){
 const kind=data.head.kind||0,primary=data.head.clusters||192
 // The portion up to a hair tie follows both attachments. It needs its
 // own two-ended chain in addition to the freely swinging ponytail.
 const entries=new Map()
 let extra=0
 for(let g=0;g<guides.length;g++)if(data.zones?.[g]===3){
   const id=data.clusters[g]
   if(!entries.has(id))entries.set(id,primary+entries.size)
   extra++
 }
 const groupN=primary+entries.size
 const cnt=groupN*columns
 const pos=new Float32Array(3*cnt),w=new Float32Array(groupN)
 const cflex=new Float32Array(groupN),classID=new Uint8Array(groupN)
 const zoneIndex=new Float32Array(data.points.length/3)
 const packed=new Float32Array(data.points.length/3*2)
 const count=(guides.length+extra)*columns,a0=new Uint32Array(count),dest=new Uint32Array(count),fract=new Float32Array(count)
 let ptr=0
 for(let g=0;g<guides.length;g++){
  const guide=guides[g],{pts,free}=guide,mid=pts[pts.length>>1]
  const sector=Math.floor((Math.atan2(mid.x,mid.z+74)+Math.PI)*23.998/(Math.PI*2))
  const height=Math.floor(clamp((mid.y+59)/26,0,7.992))
  const id=data.clusters?data.clusters[g]:sector+24*height
  const zone=data.zones?.[g]||0
  const first=zone===3?Math.round(data.joins[g]*(pts.length-1)/65535)/(pts.length-1):zone>0?.66*data.joins[g]/65535:0
  for(let part=0;part<(zone===3?2:1);part++){
   const group=part?entries.get(id):id
   w[group]+=1;classID[group]=part?4:zone;cflex[group]+=free
   for(let j=0;j<=STEPS;j++){
    const t=(part?first*j/STEPS:first+(1-first)*j/STEPS)*(pts.length-1)
    const a=Math.min(Math.floor(t),pts.length-2),u=t-a
    const o=3*(group*columns+j)
    a0[ptr]=3*(guide.base+a);dest[ptr]=o;fract[ptr++]=u
    pos[o]+=pts[a].x*(1-u)+pts[a+1].x*u
    pos[o+1]+=pts[a].y*(1-u)+pts[a+1].y*u
    pos[o+2]+=pts[a].z*(1-u)+pts[a+1].z*u
   }
  }
  for(let j=0;j<pts.length;j++){
   const k=2*(guide.base+j)
   zoneIndex[guide.base+j]=zone
   const t=j/(pts.length-1),inlet=zone===3&&t<first
   packed[k]=inlet?entries.get(id):id
   packed[k+1]=(inlet?t/first:clamp((t-first)/(1-first)))*STEPS
  }
 }
 const rest=new Float32Array(cnt),stiff=new Float32Array(groupN),damp=new Float32Array(groupN),limit=new Float32Array(groupN)
 const rows=[]
 for(let id=0;id<groupN;id++){
  if(!w[id])continue
  const first=columns*id,zone=classID[id]
  const flex=cflex[id]/w[id]
  rows.push(id)
  for(let j=0;j<columns;j++){
   const o=3*(first+j)
   pos[o]/=w[id];pos[o+1]/=w[id];pos[o+2]/=w[id]
   if(j)rest[first+j]=Math.hypot(pos[o]-pos[o-3],pos[o+1]-pos[o-2],pos[o+2]-pos[o-1])
  }
  const variance=1+.13*Math.sin(id*14.3)
  stiff[id]=variance*(zone===4?605:zone===3?65:zone>0?(kind===2?154:81):kind===1?872:605-286*flex)
  damp[id]=(zone===4?32:zone===3?9:zone?12:kind===1?34:24)*variance
  limit[id]=zone===4?4.8:zone===3?74:zone?kind===2?18:53:kind===1?3.5:6.7+3.5*flex
 }
 // Horizontal tiling keeps both dimensions within WebGL2's minimum 2048.
 const cols=Math.ceil(groupN/2048),height=Math.ceil(groupN/cols)
 const pixels=new Float32Array(height*cols*columns*4),offset=new Float32Array(3*cnt),v=new Float32Array(3*cnt)
 const texture=new T.DataTexture(pixels,columns*cols,height,T.RGBAFormat,T.FloatType)
 texture.needsUpdate=true
 for(let g of objects){
  const pins=g.userData.pin,attr=new Float32Array(pins.length*2),zones=new Float32Array(pins.length)
  for(let j=0;j<pins.length;j++){
   zones[j]=zoneIndex[pins[j]];let k=2*pins[j];attr[2*j]=packed[k];attr[2*j+1]=packed[k+1]
  }
  g.setAttribute('zone',new T.BufferAttribute(zones,1))
  g.setAttribute('dynamics',new T.BufferAttribute(attr,2))
  g.userData.flex=pixels;g.userData.kind=kind
 }
 const roots=follicles(data,objects,guides)
 if(roots)objects[0].userData.rootBinding=roots
 const omega=new T.Vector3(),prev=new T.Vector3()
 const accel=new T.Vector3(),euler=new T.Vector3(),gravity=new T.Vector3(),speed=new T.Vector3()
 let started=false,running=false
 function reset(){
  v.fill(0);offset.fill(0);pixels.fill(0);texture.needsUpdate=true
  started=false;running=false;omega.setScalar(0)
 }
 // Rebuild the dynamical rest lengths from the styled, fitted scalp.
 // Keep existing rest stiffness, independently for each cluster.
 function refit(delta){
   if(!delta)return
   const P=data.points
   pos.fill(0)
   for(let i=0;i<count;i++){
     const a=a0[i],o=dest[i],v=fract[i]
     for(let j=0;j<3;j++){
       const z=a+j
       pos[o+j]+=(P[z]*.01+delta[z])*(1-v)+(P[z+3]*.01+delta[z+3])*v
     }
   }
   for(const id of rows)for(let j=0;j<columns;j++){
     const k=columns*id+j,o=3*k
     pos[o]/=w[id];pos[o+1]/=w[id];pos[o+2]/=w[id]
     if(j)rest[k]=Math.hypot(pos[o]-pos[o-3],pos[o+1]-pos[o-2],pos[o+2]-pos[o-1])
   }
   reset()
 }
 function solve(A,dt){
  euler.set(A.nod||0,A.yaw||0,A.roll||0).multiplyScalar(rad)
  const h=clamp(dt||.016,.004,.083333)
  if(dt<=0)reset()
  if(!started){started=true;prev.copy(euler)}
  speed.copy(euler).sub(prev).multiplyScalar(1/h).clampLength(0,4.65)
  accel.copy(speed).sub(omega).multiplyScalar(1/h).clampLength(0,39.)
  prev.copy(euler);omega.copy(speed)
  if(!running&&accel.lengthSq()<.00001&&omega.lengthSq()<.0000001)return false
  gravity.set(0,-1,0).applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(euler.x,euler.y,euler.z,'YXZ')).invert()).y+=1
  const {x:ax,y:ay,z:az}=accel,{x:wx,y:wy,z:wz}=omega
  let max=0,sub=Math.ceil(h*105),step=h/sub
  const mag=omega.lengthSq()
  for(const id of rows){
    const begin=columns*id,zone=classID[id],K=stiff[id],decay=Math.exp(-damp[id]*step)
    const grav=zone===4?240:zone===3?1580:zone?1040:418
    for(let l=0;l<sub;l++)for(let j=1;j<=STEPS;j++){
      let k=begin+j,i=3*k,f=j/STEPS
      if(zone===4&&j===STEPS)continue
      const arc=zone===4?4*f*(1-f):0
      const relax=limit[id]*(zone===4?arc:.1*f+.90*f*f)
      const x=pos[i],y=pos[i+1]+49,z=pos[i+2]+78
      let dot=wx*x+wy*y+wz*z
      // Local forces are proportional to freedom along the shaft.
      const f0=zone===4?1.38*arc:(.47*f+.53*f*f)*(zone===3?1.08:zone?1.03:2.18)
      const X=f0*(az*y-ay*z+mag*x-wx*dot+grav*gravity.x)
      const Y=f0*(ax*z-az*x+mag*y-wy*dot+grav*gravity.y)
      const Z=f0*(ay*x-ax*y+mag*z-wz*dot+grav*gravity.z)
      const a=offset[i],b=offset[i+1],c=offset[i+2]
      const tension=K*(1.02+.63*(1-f))
      let dx=a+step*decay*(v[i]+step*(X-tension*a+.41*K*(offset[i-3]-a)))
      let dy=b+step*decay*(v[i+1]+step*(Y-tension*b+.41*K*(offset[i-2]-b)))
      let dz=c+step*decay*(v[i+2]+step*(Z-tension*c+.41*K*(offset[i-1]-c)))
      if(zone===4){
        // Pull from the neighbouring link on the tie side as well.
        const l=.53*K*decay*step*step
        dx+=l*(offset[i+3]-a);dy+=l*(offset[i+4]-b);dz+=l*(offset[i+5]-c)
      }
      const sx=x+dx-pos[i-3]-offset[i-3],sy=y-49+dy-pos[i-2]-offset[i-2],sz=z-78+dz-pos[i-1]-offset[i-1]
      const stretch=1-rest[k]/Math.sqrt(.00001+sx*sx+sy*sy+sz*sz)
      const d=clamp(stretch,-.37,.41)*(zone?.72:.37)
      dx-=sx*d;dy-=sy*d;dz-=sz*d
      const shrink=Math.min(1,relax/Math.sqrt(dx*dx+dy*dy+dz*dz+.00001))
      dx*=shrink;dy*=shrink;dz*=shrink
      // Keep short fibres on the exterior. Longer locks slide tangentially.
      if(!zone||zone===4){
        const rx=x/73,ry=(y-61)/105,rz=(z-4)/113
        const h0=rx*dx+ry*dy+rz*dz
        if(h0<-.86){const d=(h0+.86)/(rx*rx+ry*ry+rz*rz+.1);dx-=rx*d;dy-=ry*d;dz-=rz*d}
      }
      if(zone===3&&y<80){
        // The contact boundary cannot be inside the undisturbed shaft.
        dz=Math.min(dz,Math.max(.0,-109.-z))
      }
      let va=(dx-a)/step,vb=(dy-b)/step,vc=(dz-c)/step
      v[i]=va;v[i+1]=vb;v[i+2]=vc
      offset[i]=dx;offset[i+1]=dy;offset[i+2]=dz
      if(l===sub-1){
        pixels[4*k]=dx;pixels[4*k+1]=dy;pixels[4*k+2]=dz
        max=Math.max(max,va*va+vb*vb+vc*vc)
      }
    }
  }
  texture.needsUpdate=true
  running=max>.013
  return running
 }
 return {texture,roots,solve,reset,refit,zone:classID,limit,rest,pos,pixels,groupN}
}
export function liveOffset(g,j,k,spring=1,skin=true){
 const P=g.userData.flex,v=g.attributes.dynamics?.array
 if(!P||!v)return 0
 let i=2*j,t=v[i+1],p=Math.min(4,Math.floor(t)),f=t-p,n=4*(6*v[i]+p)+k
 const anchor=g.attributes.follicle?.array
 const root=skin&&anchor?.[i]?g.userData.follicles[4*anchor[i]+k]*anchor[i+1]/65535:0
 return (P[n]*(1-f)+P[n+4]*f)*spring+root
}

