// A smooth angular velocity field: rigid head above the jaw, rigid
// shoulders below the collar, and a continuously advected neck between.
// Integrate only the scalar fraction travelled on the rotation orbit.
const S=(a,b,x)=>{
  const t=(x-a)/(b-a)
  return t<=0?0:t>=1?1:t*t*(3-2*t)
}
// The front of a crew neck lies lower than its back. Mark the boundary
// at the upper trapezius and the clavicles in the thoracic frame.
function collarHeight(x,z){
 const side=S(44,105,Math.abs(x))
 const sternum=-196+24*side
 const shoulder=-151+12*side+15*S(-109,-161,z)
 return sternum+(shoulder-sternum)*S(-68,-125,z)
}
export function neckWeight(x,y,z){
 const u=Math.abs(x)
 const front=S(-72,-4,z)*S(89,41,u)
 return S(-53-64*front,collarHeight(x,z),y)
}
export function advectNeck(P,R,neck,m,C){
 const W=.5*Math.sqrt(Math.max(.01,1+m[0]+m[5]+m[10])),e=.25/W
 const X=e*(m[6]-m[9]),Y=e*(m[8]-m[2]),Z=e*(m[1]-m[4])
 const rr=X*X+Y*Y+Z*Z
 const tx=-49*m[4]-78*m[8]+m[12]
 const ty=-49*(m[5]-1)-78*m[9]+m[13]
 const tz=-49*m[6]-78*(m[10]-1)+m[14]
 if(rr<1e-13&&tx*tx+ty*ty+tz*tz<1e-12)return
 // The local angular velocity uses the posed surface, including swallow
 // and any change in soft tissue thickness. The vertical scale follows
 // the same neck-length support as the shirt and the respiratory tract.
 const steps=rr>.12?7:rr>.018?4:rr>.00098?2:0
 const length=21.1*(C.neckLength||0)
 for(let i=0,j=0;i<P.length;i+=3,j++){
   let a=neck[j]
   if(steps&&R[i+1]<-27&&R[i+1]>-211){
    const x=P[i],y=P[i+1],z=P[i+2]
    const y0=y+length*S(-69,-189-length,y)*(.29+.71*S(18,-48,z))
    const start=neckWeight(x,y0,z)
    const k=S(.00098,.018,rr)
    if(start>0&&start<1){
      const dy=y+49,dz=z+78
      const vx=Y*dz-Z*dy,vy=Z*x-X*dz,vz=X*dy-Y*x
      const ux=Y*vz-Z*vy,uy=Z*vx-X*vz,uz=X*vy-Y*vx
      let u=0,speed=start
      // A small partial rotation can be integrated without trigonometry.
      for(let k=0;k<steps;k++){
        const t=u+.5/steps*speed,w=1-t+t*W,c=2*t/(w*w+t*t*rr)
        // Measure the clearance to the jaw in the cranial frame and
        // the distance to the collar in the thoracic frame. Both boundaries
        // then remain attached even when the supporting volumes rotate.
        const hx=x+c*(w*vx+t*ux),hy=y0+c*(w*vy+t*uy),hz=z+c*(w*vz+t*uz)
        const b=t-(k+.5)/steps,f=1.-Math.abs(b)*(1.-W),g=2*b/(f*f+b*b*rr)
        const bx=x+g*(f*vx+b*ux),by=y0+g*(f*vy+b*uy)
        const above=Math.max(0.,-53.-64.*S(-72,-4,hz)*S(89,41,Math.abs(hx))-hy)
        const bz=z+g*(f*vz+b*uz)
        const below=Math.max(0.,by-collarHeight(bx,bz))
        speed=S(0,Math.max(.004,above+below),above)
        u+=speed/steps
      }
      a+=(u-a)*k
    }else a+=(start-a)*k
   }
   if(a<=0)continue
   if(a>=.999999){
    const x=P[i],y=P[i+1],z=P[i+2]
    P[i]=m[0]*x+m[4]*y+m[8]*z+m[12]
    P[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
    P[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
    continue
   }
   const x=P[i],y=P[i+1]+49,z=P[i+2]+78
   const u=1-a+a*W,c=2*a/(u*u+a*a*rr)
   const vx=Y*z-Z*y,vy=Z*x-X*z,vz=X*y-Y*x
   P[i]+=c*(u*vx+a*(Y*vz-Z*vy))+a*tx
   P[i+1]+=c*(u*vy+a*(Z*vx-X*vz))+a*ty
   P[i+2]+=c*(u*vz+a*(X*vy-Y*vx))+a*tz
 }
}
