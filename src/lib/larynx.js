// Registered thyroid cartilage, laryngeal block, infrahyoid muscles and
// overlying soft tissue. Lengths are scene units. This is an artistic envelope.
const e=t=>Math.exp(-.5*t*t)
const ramp=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
export const throatKeys=['throatHeight','throatWidth','throatSoft']
export function neckRig(r){
 if(r.kind==='oral')return null
 const R=r.rest,id=r.data.ID
 const vertices=[]
 const deep=r.kind==='atlas'
 for(let j=0;j<R.length;j+=3){
  const pid=id?.[j/3],x=R[j],y=R[j+1],z=R[j+2]
  // Align the anterior ridge, sit the cricoid behind it, and carry the
  // muscular insertions. Rotation weights are computed from this rest pose.
  const cage=deep&&pid>=231&&pid<=249
  const extrinsic=deep&&pid>=181&&pid<=194
  const interior=deep&&!extrinsic&&!cage
  if(interior&&pid!==195&&pid!==196)continue
  if(y> -85||y< -224||z> -12||z< -103||Math.abs(x)>42)continue
  if(cage||extrinsic){
    const fit=cage?ramp(-223,-155,y):ramp(-196,-142,y)*ramp(-97,-128,y)*ramp(34,16,Math.abs(x))*.85
    R[j+1]-=14.85*fit
    R[j+2]+=fit*(6.43+1.06*ramp(-74,-53,z))
  }
  if(R[j+1]>-87||R[j+1]<-206)continue
  const v=R[j+1]+140.9,u=R[j+2]
  const base=ramp(-87,-141,R[j+1])*ramp(-206,-153,R[j+1])*ramp(41,15,Math.abs(x))
  const neck=base*ramp(-17,-36,u)*ramp(-101,-67,u)
  if(neck<.00001)continue
  const surface=!deep||interior
  vertices.push([j,x,v,neck,ramp(-76,-50,u),surface?1:0])
 }
 if(!vertices.length)return null
 const data=Float32Array.from(vertices.flat())
 const skin=r.kind==='skin'
 return {
  bind(c,S){
   const fat=c.throatSoft||0,level=c.throatHeight||0,width=c.throatWidth||0
   const target=(5.55-3.81*(c.feminine||0))
   const amount=Math.max(0,target+(c.throat||0)*((c.throat||0)<0?target:4.38))
   const gain=amount*(1.-.27*fat)
   const span=8.1+width*2.4+1.76*fat
   for(let a=0;a<data.length;a+=6){
    const j=data[a],x=data[a+1],v=data[a+2],w=data[a+3],near=data[a+4],surface=data[a+5]
    // The shield has two oblique laminae and a slight midline notch above
    // the prominence. Skin spreads across this crest, most strongly when soft.
    const spread=surface?span:Math.max(5.4,span-.74)
    const side=(Math.sqrt(x*x+6.25)-2.5)/spread
    const ridge=Math.exp(-.74*side*side-.29*side)
    const y=v-1.52*side
    const vertical=e(y/(y>0?5.82+1.67*fat:8.12+1.27*fat))
    const notch=e(x/3.53)*e((v-7.54)/2.8)
    const hollow=e((v+13.6)/4.15)*e(x/10.44)
    let tilt=vertical*ridge-.164*notch-.155*hollow
    const elevation=level*8.3*w
    S[j]+=x*(.15*width*e(v/15.)*w*near)
    S[j+1]+=elevation
    S[j+2]+=near*(.285*elevation+w*gain*tilt)
    if(skin)S[j+2]+=w*(.79*e((v+17.7)/4.2)*e(x/9.8)-.46*e((v-10.)/5.31)*e(x/8.8))*(1.-.43*fat)
   }
  },
  animate(P,A,c){
   if(!A.larynx&&!A.swallow)return
   // Leave less cranial travel under a very short neck with an
   // already elevated larynx. Lower the excursion, not the user's starting pose.
   const reserve=1.-.43*ramp(.28,.96,c.throatHeight||0)*ramp(-.16,-.85,c.neckLength||0)
   const dy=(1.48*(A.larynx||0)+6.3*(A.swallow||0))*reserve
   const dz=(.53*(A.larynx||0)+2.12*(A.swallow||0))*reserve
   for(let a=0;a<data.length;a+=6){
    const j=data[a],w=data[a+3]
    P[j+1]+=dy*w
    P[j+2]+=dz*w*data[a+4]
   }
  }
 }
}
