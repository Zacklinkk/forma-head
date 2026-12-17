import {cartilage}from './pinna-relief.js'
// Changes confined to the auricle and its transition into the temporal
// skin. Scalar fields are defined in the welded rest mesh. An offset used
// by the photo fit is the very same offset as the corresponding slider.
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const bell=t=>Math.exp(-.5*t*t)
const cache=new WeakMap()
export function pinna(R,data){
 const existing=cache.get(data)
 if(existing){R.set(existing);return}
 const channels={earRoot:[],helixTurn:[],earJoin:[],earFold:[],earTragus:[],earCrease:[]}
 const ids=[]
 for(let i=0;i<R.length;i+=3){
   const x=R[i],y=R[i+1],z=R[i+2],s=Math.sign(x),a=Math.abs(x)
   if(a<54||z> -42||z< -117||y< -67||y>31)continue
   const region=smooth(54,72,a)*smooth(-42,-66,z)*smooth(-117,-92,z)*smooth(-67,-49,y)*smooth(31,16,y)
   const upper=region*bell((y-6)/11.5)
   const notch=upper*bell((a-75.2)/1.61)
   const rim=upper*smooth(75.1,80.6,a)
   const back=region*smooth(-68,-87,z)*smooth(77,86,a)
   const lower=region*smooth(-28,-44,y)
   const lobe=lower*bell((a-77.5)/4.1)
   const join=lower*bell((a-69.6)/3.18)
   const upperArch=bell((z+77)/9.)
   const helix=region*smooth(75,85,a)*smooth(-31,4,y)
   const pull=.85*bell((y+1.3)/14)*region
   const crown=region*bell((a-79.75)/2.73)*bell((y-7)/6.7)
   const roll=region*smooth(81,88,a)*bell((y-6)/6.5)
   const rimLower=region*smooth(79,87,a)*bell((y+17)/8.4)
   const bowl=region*bell((y+13)/7.1)*bell((z+69)/4.6)*smooth(72,83,a)
   const anti=region*bell((y+4)/5.6)*bell((z+73)/3.9)*smooth(73,82,a)
   // Preserve the broad, rounded inferior edge. A point pull on the
   // earlobe leaves a V at both the free edge and its attachment.
   const soft=smooth(-53,-66,z)*smooth(-97,-81,z)*region
   const freeLobe=soft*smooth(-25,-41,y)*smooth(75.4,81.2,a)
   const apex=soft*bell((a-76.9)/2.83)*smooth(-35,-46,y)
   R[i]+=s*(-.23*notch-.39*join-.11*lobe+1.12*freeLobe+.18*helix+.18*back+.2*crown+.51*roll-.75*rimLower-.94*bowl+1.15*anti)
   R[i+1]+=-2.19*notch+rim*(.15+.47*upperArch)+1.69*join-.93*lobe+1.24*apex-1.49*freeLobe+2.04*crown-1.24*roll
   R[i+2]+= -1.84*rim-2.05*back+.84*pull-1.45*notch+.73*bowl-.86*anti
   const volume=soft*bell((a-75.61)/4.06)*smooth(-32,-45,y)
   R[i]+=s*(.43*volume-.32*freeLobe);R[i+1]+=-1.41*volume+.41*freeLobe
   R[i+2]+=volume*.97
   const m=cartilage(s*R[i],R[i+1],R[i+2])
   R[i]+=s*m.dx;R[i+1]+=m.dy;R[i+2]+=m.dz
   ids.push(i/3)
   channels.earFold.push(s*.78*m.fold,0,.41*m.fold)
   channels.earTragus.push(s*.65*m.tragus,0,.32*m.tragus)
   channels.earCrease.push(-s*(1.4*m.crease+1.1*m.back),0,-.5*m.crease+.85*m.back)
   channels.earRoot.push(s*-.36*notch,-2.16*notch+.66*rim,.56*notch)
   channels.helixTurn.push(s*2.9*helix,.74*rim,-2.55*helix)
   channels.earJoin.push(s*.64*join,-3.36*join+.84*lobe,.8*join)
 }
 for(const [k,buffer]of Object.entries(channels)){
   data.head.morphs[k]=1
   data[k+'I']=Uint32Array.from(ids)
   data[k+'D']=Float32Array.from(buffer)
 }
 cache.set(data,R.slice())
}
