// All signs are expressed in the same material frame as broad(). Each
// transverse edit affects many rings, not an independent patch of skin.
export const turnKeys=['browTurn','malarTurn','cheekTurn','jawTurn']
export const sideKeys=[...turnKeys,'templeSpan','earHollow','ramusWidth','ramusDepth','jawTaper','jawSlope','malarSweep','orbitTurn']
const S=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const bell=x=>Math.exp(-.5*x*x)
export function sideAmounts(c,side){
 return Float32Array.from(sideKeys,k=>(c[k]||0)+side*(c[k+'Bias']||0))
}
export function planes(c,x,y,z,P,i=0){
 const a=Math.abs(x),s=Math.sign(x)
 if(a<10||a>103||y< -136||y>111||z>45||z< -148)return
 const q=s<0?c.leftPlane:c.rightPlane
 if(!q)return
 let dx=0,dz=0,dy=0
 // Lift the vault above the ear without rotating the pinna out from the
 // cranium. The anterior taper preserves the lateral orbital rim.
 if(y> -38&&z<12){
   const w=S(-38,21,y)*S(111,63,y)*S(12,-42,z)*S(-148,-95,z)
   dx+=q[4]*w*S(27,68,a)*6.85
 }
 if(y<23&&y>-92){
   const f=S(43,72,a)*S(-104,-66,z)*S(-12,-41,z)
   const t=bell((z+48)/14)*bell((y+22)/23)*S(22,0,y)*S(-92,-52,y)
   dx-=3.92*q[5]*t*f
   dz-=.82*q[5]*t*f
 }
 if(y<85&&z>-80){
   // Overlapping bands move the front/side transition posteriorly and
   // redistribute lateral thickness with a smooth return towards the ear.
   const b=bell((y-24)/20),m=bell((y+22)/16.1),l=bell((y+49)/17),j=bell((y+79)/16.8)
   const amount=(q[0]*b+q[1]*m+q[2]*l+q[3]*j)/Math.max(1,b+m+l+j)
   const lower=S(-44,-102,y)
   const orbit=1-.79*bell(y/9.2)*S(55,38,a)
   const lips=1-.94*bell((y+72)/14)*S(35,19,a)
   const active=amount*orbit*lips*S(85,52,y)*S(-129,-94,y)*S(-71,-29,z)
   const r=a+14.6*lower
   const medial=S(20,51,r)*S(10,21,a)
   dx-=2.38*active*medial*S(74,50,r)*S(-39,1,z)
   dz-=5.45*active*medial*S(86,58,r)
   // Keep the return into the posterior mandible independent of the
   // apparent width of the chin viewed from straight ahead.
 }
 if(y<-15&&z<10&&a>17){
   const w=S(17,51,a)*S(-15,-51,y)*S(-128,-89,y)*S(10,-26,z)*S(-101,-54,z)
   const g=w*bell((y+71)/19.2)*bell((z+41)/23.)
   dx+=q[6]*5.6*g
   dz+=(q[7]*6.7-.65*q[6])*g
   dy+=q[7]*1.39*g
 }
 // Continuously follow the mandibular body from the mental tubercle
 // to the gonial angle. Width and the rising inferior border are separate
 // axes. Spare the central chin and the labial commissure.
 if(y< -45&&z> -82){
   const band=S(-44,-90,y)*S(-136,-107,y)*S(10,28,a)*S(71,48,a)*S(-75,-23,z)
   const jaw=band*q[8]*bell((a-36.)/25.)
   dx-=jaw*6.78
   dy+=jaw*1.43
   dz-=jaw*.81
   const body=S(10,24,a)*S(77,55,a)*S(-81,-38,z)*S(23,1,z)
   const g=bell((y+111-.42*(a-21))/14.4)*body*S(-47,-83,y)*S(-136,-112,y)
   dy+=6.35*g*q[9]
   dx-=1.46*g*q[9]
   dz+=1.53*g*q[9]
 }
 if(y>-97&&y<65&&z> -86){
   const start=S(10,34,a),flank=S(92,62,a)
   const front=S(-83,-28,z)*S(27,3,z)
   // Broad curvature of the anterior zygomatic body vs. posterior arch.
   // Moving the highlight should preserve the outer temporal width.
   const sweep=q[10]*start*flank*front*bell((y+29)/22.)*S(38,8,y)*S(-97,-63,y)
   const inner=S(67,33,a)
   dz+=sweep*(7.8*inner-3.5)
   dx+=sweep*(2.5-3.*inner)*S(73,55,a)
   dy+=.68*sweep*inner
   const orbit=S(31,56,a)*flank*S(-56,-9,z)*S(25,11,z)*bell((y-3)/17.5)*S(65,30,y)*S(-55,-25,y)*q[11]
   dx-=orbit*1.2
   dz-=orbit*4.72
 }
 P[i]+=s*dx;P[i+1]+=dy;P[i+2]+=dz
}
