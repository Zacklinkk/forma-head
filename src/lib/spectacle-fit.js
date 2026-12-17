import {smooth,clamp}from '../rig.js'
const {max,abs,sin,cos,sqrt}=Math
// Projection onto the deformed skin. Use the fixed reference chart only to
// preselect neighbourhoods. There is no camera, portrait ID, or view angle.
export function frameContact(){
 let nose,ear
 function prepare(r){
   nose=[[],[]];ear=[[],[]]
   for(let j=0;j<r.length;j+=3){
     const a=abs(r[j]),side=r[j]>0?1:0,y=r[j+1],z=r[j+2]
     if(a<24&&z>1&&y<22&&y> -45)nose[side].push(j)
     if(a>49&&z<2&&z> -123&&y<38&&y> -44)ear[side].push(j)
   }
 }
 function bridge(skin,frame,amount){
   if(!ear)prepare(skin.rest)
   const P=skin.shape,anchor=frame.position
   const {x:sx,y:sy}=frame.scale
   const shifts=nose.map((keys,i)=>{
     const side=i?1:-1
     const c=cos(.29),s=sin(.29)
     let depth=-6.
     // Contact of the pad ellipsoid with the nasal wall.
     for(const j of keys){
        const x=side*P[j]/sx-8.56
        const y=(P[j+1]-anchor.y)/sy+8.7
        const a=(c*x+s*y)/1.64,b=(c*y-s*x)/4.39
        const r=1.-a*a-b*b
        if(r>0)depth=max(depth,P[j+2]-anchor.z-20.4+1.5*sqrt(r))
     }
     return clamp(depth,-4.6,5.2)
   })
   // The frame shares a bridge, but the two pads bend independently.
   const center=clamp(.5*(shifts[0]+shifts[1]),-3.6,4.3)
   const a=clamp(1.-abs(amount)*.44)
   anchor.z+=center*a
   return shifts.map(x=>clamp((x-center)*a,-1.85,1.85))
 }
 // A tube has ten vertices per ring with a repeated closing sample. Sample
 // rings once instead of pushing individual vertices through the helix.
 function fit(skin,frame,flex,shift){
   const P=skin.shape,R=skin.rest
   const {x:sx,y:sy}=frame.scale,{y:ty,z:tz}=frame.position
   for(const [attr,rest,name] of flex){
     const q=attr.array
     if(name==='Bridge pads'||name==='Hinge'){
       for(let j=0;j<q.length;j+=3){
         const dist=smooth(29,20,rest[j+2])
         if(abs(rest[j])<16)q[j+2]+=shift[rest[j]>0?1:0]*dist
       }
     }
     if(name==='Bridge pads')continue
     const main=name==='Temple'
     const count=main?32:51,step=main?32*30:q.length/2
     const D=new Float32Array(3*count)
     for(let side=0;side<2;side++){
       let s=side?1:-1
       const o=side*step,A=ear[side]
       for(let i=0;i<count;i++){
         const b=o+i*30
         let x=0,y=0,z=0
         for(let k=b;k<b+27;k+=3){x+=q[k];y+=q[k+1];z+=q[k+2]}
         x=x*sx*s/9;y=y*sy/9+ty;z=z/9+tz
         if(!main&&z>6)continue
         const u=main?i/31:0
         const tip=main?smooth(.612,1.,u):0
         const hook=main?smooth(.24,.53,u)*smooth(.92,.69,u):smooth(-56,-77,z)
         const nominal=main?1.48:.86
         const r=nominal*max(1.,.61+.39*sx)+.23*hook+.27*(1.-smooth(-53,-69,z))
         // Roll over the superior attachment. Past the fold, use the
         // cranial surface behind the helix to shape the final inward bend.
         let vx=1.-.78*hook,vy=hook,vz=-.43*hook*smooth(.49,.84,u)
         const scale=1./sqrt(vx*vx+vy*vy+vz*vz)
         vx*=scale;vy*=scale;vz*=scale
         let gap=-5.1
         const reach=r*r+.28
         for(const j of A){
            const c=P[j+2]-z
            if(abs(c)>5.5)continue
            const b=P[j+1]-y
            if(abs(b)>6.)continue
            const a=P[j]*s-x
            if(abs(a)>7.8)continue
            const t=a*vx+b*vy+c*vz
            if(t< -6.7||t>3.1)continue
            const w=reach-(a*a+b*b+c*c-t*t)
            if(w<=0||tip>.61&&abs(R[j])>75.5&&t>0)continue
            gap=max(gap,t+sqrt(w))
         }
         let drop=clamp(gap,-.16*hook,3.6)
         if(main&&u<.27)drop+=.43*smooth(-1.1,.03,gap)*(1.-smooth(.14,.27,u))
         if(main&&u>.7)drop=drop*(1.-tip)+tip*clamp(gap+.22,-4.1,2.4)
         D[i*3]=drop*vx*s/sx
         D[i*3+1]=drop*vy/sy
         D[i*3+2]=drop*vz
       }
       // Carry the contact through the sleeve, maintaining the radius and
       // rounded cap. Silhouette changes must stay smooth near the hinge.
       const T=D.slice()
       for(let iter=0;iter<4;iter++){
         for(let i=1;i<count-1;i++){
           for(let k=i*3;k<i*3+3;k++)T[k]=.265*(D[k-3]+D[k+3])+.47*D[k]
         }
         D.set(T)
       }
       for(let i=0;i<count;i++){
         const b=o+i*30
         // Close the last ring to a rounded tip. Its centreline still
         // follows the same skin support as the neighbouring sections.
         if(main&&i===count-1){
           for(let m=0;m<3;m++){
              let c=0
              for(let k=b+m;k<b+27;k+=3)c+=q[k]/9
              for(let k=b+m;k<b+30;k+=3)q[k]=c+.021*(q[k]-c)
           }
         }
         for(let k=b;k<b+30;k+=3){
           q[k]+=D[i*3];q[k+1]+=D[i*3+1];q[k+2]+=D[i*3+2]
         }
       }
     }
   }
 }
 return {bridge,fit}
}
