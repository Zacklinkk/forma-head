// A final contact can reverse two otherwise smooth edges. Work in *both*
// spaces: a tip that looks smooth before drape can fold when projected
// onto the collar. Only optimize sharp turns and their immediate neighbours.
// Never move either material pin or bake a second copy of the cloth offset.
import {shirtGeometry}from '../wardrobe.js'
import {onShoulder}from './drape.js'
import {clothVolume}from './cloth-volume.js'
import {smooth}from '../rig.js'
const {min,max,abs,sqrt}=Math
const dotLimit=-.145
function turn(P,j,test){
 const a=P[j]-P[j-3],b=P[j+1]-P[j-2],c=P[j+2]-P[j-1]
 const u=P[j+3]-P[j],v=P[j+4]-P[j+1],w=P[j+5]-P[j+2]
 const d=a*u+b*v+c*w
 if(test&&d>=0)return 1
 const A=a*a+b*b+c*c,B=u*u+v*v+w*w
 if(test&&(A<=.134||B<=.134))return 1
 return d/sqrt(max(1e-12,A*B))
}
function distance(P,i,j){
 const a=P[j]-P[i],b=P[j+1]-P[i+1],c=P[j+2]-P[i+2]
 return sqrt(a*a+b*b+c*c)
}
function score(P,j){
 const c=max(0,.18-turn(P,j,false))
 return c*c
}
function relax(p,r,h,last,tie,project,front){
 const x=p[h],y=p[h+1],z=p[h+2]
 // A fringe can alternate between the front and side branches of the
 // contact field. Rebuild the transition over a short span, staying on
 // the visible side of the cheek and keeping the original vertical fall.
 if(y> -60&&y<26&&z> -41&&abs(x)>48&&abs(p[h]-p[h-3])>16&&h>=12){
   const l=max(0,h-12,tie<h?tie:0),b=min(last,h+9,tie>h?tie:last)
   if(p[l+1]>p[b+1]+7){
     for(let j=l+3;j<b;j+=3){
       const t=(j-l)/(b-l)
       for(let a of [0,2])p[j+a]=.1*p[j+a]+.9*((1.-t)*p[l+a]+t*p[b+a])
       p[j+2]+=max(0,front(p[j],p[j+1],p[j+2])+1.92)
       project(j)
     }
   }
 }
 // At an ear, slide on the outside. Over a shoulder the projected tangent
 // can rotate in the opposite direction to the unprojected one. Search the
 // local three-point neighbourhood for a change that improves both.
 const first=max(3,h-3),end=min(last-3,h+3)
 const lo=first-3,hi=end+3
 const target=p.slice(lo,hi+3)
 const energy=()=>{
   let v=0
   for(let i=first;i<=end;i+=3)v+=score(p,i)+score(r,i)
   for(let i=lo;i<hi;i+=3){
     const length=distance(target,i-lo,i+3-lo)
     const size=distance(p,i,i+3)/(length+.0001)
     const fall=distance(r,i,i+3)
     v+=.046*(size-1)**2+3*max(0,.6-size)**2+2*max(0,min(.46,length*.43)-fall)**2
   }
   return v
 }
 const unit=min(distance(p,h-3,h),distance(p,h,h+3))
 let best=energy()
 const kind=y< -83?0:z< -120?1:abs(x)>58&&z< -33?2:3
 const axes=kind===2?[0,1,2]:[1,2,0]
 for(const m of [.33,.67,1.,.5,.25]){
   if(best<.004)break
   let chosen=-1,amount=0
   for(let j of [h,h+3,h-3]){
     if(j<=0||j===tie||j>last)continue
     let step=min(4.2,max(.32,unit*m))
     for(const a of axes){
       const value=p[j+a]
       for(let sign=-1;sign<=1;sign+=2){
         if(kind===2&&a===0&&value*sign<0)continue
         if(kind===1&&a===2&&sign>0)continue
         if(kind===3&&a===2&&sign<0)continue
         p[j+a]=value+sign*step
         project(j)
         const e=energy()+.0001*step*step
         if(e<best){best=e;chosen=j+a;amount=sign*step}
       }
       p[j+a]=value;project(j)
     }
   }
   if(chosen>=0){p[chosen]+=amount;project(chosen-chosen%3)}
 }
}
// The cloth projection can amplify a tiny change in y. Keep the correction
// close in *both* spaces instead of accepting the largest angular gain.
// No root or tie is free here, and shortening a segment below the reliable
// tangent length is not a way out of the penalty.
function settleTip(p,r,h,last,project){
 const a=max(3,h-3),b=min(last,h+3)
 const first=max(3,a-3),end=min(last-3,b+3)
 const P=p.slice(a,b+3),R=r.slice(a,b+3)
 const energy=()=>{
    let e=0
    for(let k=first;k<=end;k+=3){
      const w=max(0,-.08-turn(r,k,false)),z=max(0,-.08-turn(p,k,false))
      e+=w*w+z*z
    }
    for(let k=a;k<=b;k+=3){
      for(let u=k;u<k+3;u++){
         e+=.026*(p[u]-P[u-a])**2+.053*(r[u]-R[u-a])**2
      }
    }
    for(let k=a;k<=min(last,b+3);k+=3){
       e+=2*max(0,.46-distance(p,k-3,k))**2+2*max(0,.46-distance(r,k-3,k))**2
    }
    return e
 }
 let best=energy()
 for(const step of [.64,.32,.16,.08,.04,.02,.01,.005]){
   for(let pass=0;pass<4;pass++){
     let chosen=-1,move=0
     for(let k=a;k<=b;k+=3){
       for(let u=k;u<k+3;u++){
         const q=p[u]
         for(let t=-1;t<=1;t+=2){
           p[u]=q+t*step;project(k)
           const e=energy()
           if(e<best){best=e;chosen=u;move=t*step}
         }
         p[u]=q;project(k)
       }
     }
     if(chosen<0)break
     p[chosen]+=move;project(chosen-chosen%3)
   }
 }
}
// Parameterize the styled locks in their own rest frame. The source
// cards have a fixed number of stations. Consecutive knots can bunch up
// in a bend or span the whole ear after a large style change. Reuse those
// stations at near-uniform arc length, preserving the material pins.
export function curveSpacing(head,style,joins,zones,P,d){
 if(head.kind<2)return
 let N=0
 for(let i=0;i<style.length;i+=7)N=max(N,style[i])
 const c=new Float32Array(N*3),length=new Float32Array(N)
 const a=new Float32Array(N*3)
 function space(first,n,zone,arch=false){
   if(n<6)return
   const last=(n-1)*3
   for(let i=0;i<3*n;i++){
     const j=first+i
     c[i]=.01*P[j]+d[j]
   }
   // A clamped, chordal fairing pass limits local bending without
   // moving a tip or either side of the elastic.
   const passes=zone===3?3:2
   for(let b=0;b<passes;b++){
     for(let j=3;j<last;j+=3){
       const L=distance(c,j-3,j),R=distance(c,j,j+3)
       const t=L/(L+R+1.e-6)
       const w=.29+.43*max(0,1-turn(c,j,false))
       for(let k=j;k<j+3;k++)a[k]=c[k]+min(.88,w)*((1-t)*c[k-3]+t*c[k+3]-c[k])
     }
     for(let j=3;j<last;j++)c[j]=a[j]
   }
   // Keep the same memory layout as the baked atlas. Reserve more
   // samples for a tight curl than a straight section of equal length.
   const curve=head.kind===2||head.kind===3
   let prev=0
   for(let j=1;j<n;j++){
     const bend=curve&&j<n-1?sqrt(max(0,2-2*turn(c,j*3,false))):0
     length[j]=length[j-1]+max(.015,distance(c,j*3,j*3-3))*(1+min(.64,.52*(prev+bend)))
     prev=bend
   }
   const step=length[n-1]/(n-1)
   for(let j=1,b=1;j<n-1;j++){
     const t0=j/(n-1)
     const h=j*step*(arch?.49+.51*t0:1)
     while(b<n-1&&h>length[b])b++
     const t=(h-length[b-1])/(length[b]-length[b-1])
     for(let k=0;k<3;k++){
       const i=first+3*j+k,m=3*b+k
       let value=(1-t)*c[m-3]+t*c[m]
       if(curve&&b>1&&b<n-1){
         const step=length[b]-length[b-1]
         const l=step/(length[b]-length[b-2])*(c[m]-c[m-6])
         const r=step/(length[b+1]-length[b-1])*(c[m+3]-c[m-3])
         const u=c[m]-c[m-3]
         value+=.86*t*(1-t)*((1-t)*(l-u)-t*(r-u))
       }
       d[i]=value-P[i]*.01
     }
   }
 }
 let offset=head.cap*3
 for(let i=0;i<style.length;i+=7){
   const n=style[i],zone=zones[i/7]
   if(zone===3){
     const pin=Math.round(joins[i/7]*(n-1)/65535)
     space(offset,pin+1,zone)
     space(offset+3*pin,n-pin,zone,head.kind===4)
   }else if(n>=20)space(offset,n,zone)
   offset+=n*3
 }
}

export function contactBends(data){
 const {style,head,points,zones,joins}=data
 if(head.kind<2||!zones)return
 const q={x:0,y:0,z:0}
 let w=0
 for(let k=0;k<style.length;k+=7)w=max(w,style[k])
 const p=new Float64Array(w*3),r=new Float64Array(w*3)
 let shirt,cloth,key,zone
 function project(j){
   const x=p[j],y=p[j+1],z=p[j+2]
   r[j]=x;r[j+1]=y
   if(!zone||y>=-85){r[j+2]=z;return}
   q.x=x;q.y=y;q.z=z
   r[j+2]=onShoulder(q,x,y,z,y,zone,cloth).z
 }
 // Set the approach to the shoulder before the dynamic contact solve.
 // Spread a large normal correction along the incoming strand. The live
 // shader and the GLB exporter still evaluate their own exact cloth map.
 const rest=new Float64Array(w)
 // At the nape the closest contact can switch from the side of the
 // neck to its back. Similarly, points approaching a low tie can spread
 // apart around the occiput. Redistribute just these long spans *after*
 // contact in arc-length space. Interpolating radius, rather than the
 // Cartesian chord alone, keeps the new samples on the outside.
 const knots=rest.slice(),temp=rest.slice()
 function redistribute(last,tied){
   const end=last/3
   if(end<4)return false
   let peak=0
   rest[0]=0
   for(let h=1;h<=end;h++){
     const len=distance(p,3*h-3,3*h)
     peak=max(peak,len)
     rest[h]=rest[h-1]+max(.01,len)
   }
   if(peak<=19)return false
   const alpha=smooth(19,28,peak)
   for(let i=0;i<=end;i++)knots[i]=rest[i]
   for(let j=0;j<10;j++){
     for(let i=1;i<end;i++)temp[i]=knots[i]+.39*(knots[i-1]+knots[i+1]-2*knots[i])
     for(let i=1;i<end;i++)knots[i]=temp[i]
   }
   const cz=tied?74:86,sy=tied?.78:0,sz=tied?.73:1
   const radius=i=>sqrt(p[i]**2+((p[i+1]-12)*sy)**2+((p[i+2]+cz)*sz)**2)
   for(let i=1,h=1;i<end;i++){
     const u=rest[i]+alpha*(knots[i]-rest[i])
     while(h<end&&u>rest[h])h++
     const t=(u-rest[h-1])/(rest[h]-rest[h-1])
     const j=3*i,v=3*h
     let x=p[v-3]*(1-t)+p[v]*t,y=p[v-2]*(1-t)+p[v+1]*t,z=p[v-1]*(1-t)+p[v+2]*t
     const goal=radius(v-3)*(1-t)+radius(v)*t
     const dist=sqrt(x*x+((y-12)*sy)**2+((z+cz)*sz)**2)
     const arc=tied?1:smooth(-42,-68,y)*smooth(-73,-97,z)
     const f=min(.42,max(0,goal/max(dist,1)-1))*arc
     r[j]=x*(1+f);r[j+1]=tied?y+(y-12)*f:y;r[j+2]=z+(z+cz)*f
   }
   for(let j=3;j<last;j++)p[j]=r[j]
   return true
 }
 // Pulling a fringe down can put its two neighbouring samples on the
 // front and side branches of the collision field. Spread the missing
 // arc around the temple. Preserve the boundary points and any tie.
 function bridge(j,last,pin,front){
   const length=distance(p,j-3,j)
   if(length<=23)return false
   const f=max(pin>=0&&pin<j?pin:0,j-12),e=min(pin>=j?pin:last,j+9)
   if(e-f<9)return false
   // Above the temple the support changes from a horizontal section to
   // the curved vault. Lift y as well as z to follow that section.
   const top=smooth(29,63,.5*(p[j+1]+p[j-2])),sy=.78*top
   const weight=smooth(23+6*top,34+3*top,length)*smooth(12,18,abs(p[j]-p[j-3]))
      *smooth(-53,-38,p[j+1])*smooth(133,111,p[j+1])*smooth(-51,-26,min(p[j+2],p[j-1]))
      *smooth(0,500,p[j]*p[j-3])
   if(weight<=0)return false
   let total=0
   rest[f/3]=0
   for(let i=f+3;i<=e;i+=3){
     total+=max(.01,distance(p,i-3,i))
     rest[i/3]=total
   }
   const radius=i=>sqrt(p[i]*p[i]+((p[i+1]-14)*sy)**2+(p[i+2]+58)**2)
   for(let i=f+3,v=f+3;i<e;i+=3){
     // An even arc parameter also smooths the transition into the two
     // intact sections. Use the larger of the interpolated radius and
     // the front surface at the updated sample.
     const u=rest[i/3]+weight*(total*(i-f)/(e-f)-rest[i/3])
     while(v<e&&u>rest[v/3])v+=3
     const t=(u-rest[v/3-1])/(rest[v/3]-rest[v/3-1])
     const x=(1-t)*p[v-3]+t*p[v],y=(1-t)*p[v-2]+t*p[v+1],z=(1-t)*p[v-1]+t*p[v+2]
     const goal=radius(v-3)*(1-t)+radius(v)*t
     const m=goal/max(1,sqrt(x*x+((y-14)*sy)**2+(z+58)**2))
     r[i]=m*x
     r[i+1]=y+top*(y-14)*(m-1)
     r[i+2]=m*(z+58)-58
     const contact=smooth(-34,-21,z)*smooth(71,62,abs(x))
     if(contact>0)r[i+2]+=contact*weight*min(7,max(0,front(r[i],r[i+1],r[i+2])+1.55))
   }
   for(let i=f+3;i<e;i++)p[i]=r[i]
   return true
 }
 // Pressing each crossing fibre onto the same depth turns a ponytail
 // into a flat strip. Measure the free bundle before contact. In each
 // horizontal slice keep the order of layers, with enough compression
 // for a few inner strands to settle on the actual shirt.
 const sliceCount=68
 const count=new Float64Array(sliceCount*2),depth=count.slice(),square=count.slice()
 const lining=count.slice(),thickness=count.slice()
 function crossSections(d,rolls){
   count.fill(0);depth.fill(0);square.fill(0)
   let pos=3*head.cap
   for(let k=0;k<style.length;k+=7){
     const n=style[k],stop=pos+3*n
     const lane=zones[k/7]
     if(lane){
       const shift=lane===1?sliceCount:0
       const ring=lane===3?Math.round((n-1)*joins[k/7]/65535):0
       for(let j=pos+3*(ring+1);j<stop;j+=3){
         const down=-points[j+1]*.01-d[j+1]
         if(down<42)continue
         const u=min(sliceCount-1,down/8)
         const z=(lane===1?1:-1)*(points[j+2]*.01+d[j+2]+94)
         for(let b=max(0,Math.ceil(u-2.6));b<sliceCount&&b<=u+2.6;b++){
           const q=1-((u-b)/2.6)**2,f=q*q
           count[b+shift]+=f;depth[b+shift]+=f*z;square[b+shift]+=f*z*z
         }
       }
     }
     pos=stop
   }
   for(let b=0;b<count.length;b++){
     const m=max(count[b],.01),mean=depth[b]/m
     const sigma=sqrt(max(0,square[b]/m-mean*mean))
     lining[b]=mean
     thickness[b]=min(23+9*rolls,sigma)*smooth(2,60,count[b])
   }
 }
 function cushion(down,z,rolls){
   const u=max(0,min(sliceCount-1,down/8)),k=min(sliceCount-2,Math.floor(u)),f=u-k
   const a=k+(zone===1?sliceCount:0)
   const mid=lining[a]+f*(lining[a+1]-lining[a])
   const sd=thickness[a]+f*(thickness[a+1]-thickness[a])
   // Broad curls can spread beyond the compressed far side of the
   // envelope. Keep the liner close to the shirt and let high-ranked
   // outer pieces leave the shoulder. Never inflate a sparse last tip.
   const elastic=(zone===3?.77:zone===2?.46:.30)*max(0,min(3.62*sd,z-mid+1.81*sd))
   if(zone===3||sd<.01)return elastic
   const room=smooth(137,222,down)*smooth(1,7,sd)
   const layer=smooth(-1.45,1.52,(z-mid)/sd)
   const span=min(sd*5.6,(zone===2?16:15)+rolls*(zone===2?24:21))
   return elastic+room*(span*layer-elastic)
 }
 function approach(last,stop,rolls){
   const side=zone<1.5?1:-1,first=max(stop+3,3)
   for(let j=first;j<=last;j+=3){
     const down=-p[j+1],z=side*(p[j+2]+94.)
     const t=smooth(93.,135.,down)
     const layer=t>0&&(zone===3||head.kind===3)?cushion(down,z,rolls):0
     rest[j/3]=z+t*max(0,cloth.depth(p[j],down,zone>=1.5)+5.35+layer-z)
   }
   for(let k=0;k<4;k++){
     for(let m=first;m<last;m+=3){
       const j=k%2?last-m+first:m
       if(j<=first||j>=last||p[j+1]>-67)continue
       const i=j/3,h=rest[i],mean=.5*(rest[i-1]+rest[i+1])
       const f=mean>h?.64:.10
       rest[i]=h+f*(mean-h)
     }
   }
   for(let j=first;j<=last;j+=3){
     const down=-p[j+1]
     if(down>67){
       const f=smooth(67,111,down)
       p[j+2]+=f*(side*rest[j/3]-94-p[j+2])
     }
   }
   // Resample only the free, draped segment. A single fold left by a
   // short hooked tip must not pull back through the shirt.
   let start=first
   while(start<last-9&&p[start+1]>-53)start+=3
   if(start>=last-9)return
   const l=start/3,b=last/3
   rest[l]=0
   for(let u=l+1;u<=b;u++)rest[u]=rest[u-1]+max(.02,distance(p,u*3-3,u*3))
   const step=rest[b]/(b-l)
   for(let u=l+1,m=l+1;u<b;u++){
     const h=(u-l)*step
     while(m<b&&rest[m]<h)m++
     const t=(h-rest[m-1])/(rest[m]-rest[m-1])
     for(let i=0;i<3;i++)r[3*u+i]=(1-t)*p[3*m-3+i]+t*p[3*m+i]
   }
   for(let j=start+3;j<last;j++)p[j]=r[j]
   for(let k=0;k<3;k++){
     for(let j=start+3;j<last;j+=3){
       const t=turn(p,j,false)
       const f=.22+.64*min(1,max(0,.96-t))
       for(let i=j;i<j+3;i++)p[i]+=f*(.5*(p[i-3]+p[i+3])-p[i])
     }
   }
 }
 return (d,skin,sig,front,shoulder=false,rolls=0)=>{
   if(head.kind>2&&(!cloth||key!==sig)){
     if(!shirt){
       shirt=shirtGeometry()
       cloth=clothVolume(shirt.index.array)
     }
     const vol=skin.volume,C=shirt.attributes.position.array.slice()
     if(vol?.posterior||vol?.body)for(let j=0;j<C.length;j+=3)vol.add(C[j],C[j+1],C[j+2],C,j)
     cloth.refit(C);key=sig
   }
   if(!shoulder&&head.kind>=3)crossSections(d,rolls)
   let offset=3*head.cap
   for(let k=0;k<style.length;k+=7){
     const n=style[k],last=3*(n-1)
     zone=head.kind>2?(zones[k/7]||0):0
     if(shoulder&&(!zone||zone===3)){offset+=3*n;continue}
     const pin=zone===3?3*Math.round((n-1)*joins[k/7]/65535):-1
     let low=false
     for(let j=0;j<=last;j+=3){
       const u=offset+j
       p[j]=points[u]*.01+d[u];p[j+1]=points[u+1]*.01+d[u+1];p[j+2]=points[u+2]*.01+d[u+2]
       if(p[j+1]<-85)low=true
     }
     let corrected=false
     if(low&&zone&&!shoulder&&n>=25){
       approach(last,pin,rolls)
       corrected=true
     }
     if(!shoulder&&(pin>0||head.kind===2&&zones[k/7]===2)){
       if(redistribute(pin>0?pin:last,pin>0))corrected=true
     }
     if(!shoulder&&zones[k/7]===1&&n>=18)for(let j=3;j<=last;j+=3){
       if(p[j+1]<-53||p[j+1]>133||p[j+2]<-51||p[j-1]<-51)continue
       if(abs(p[j]-p[j-3])>12&&p[j]*p[j-3]>0&&bridge(j,last,pin,front))corrected=true
     }
     if(low&&zone)for(let j=0;j<=last;j+=3)project(j)
     for(let j=3;j<last;j+=3){
       if(j===pin)continue
       if(shoulder){
         if(!low||p[j+1]>-76||turn(r,j,true)>-.175)continue
       }else if(turn(p,j,true)>dotLimit&&(!(low&&zone)||turn(r,j,true)>dotLimit))continue
       if(!low||!zone)r.set(p)
       if(shoulder)settleTip(p,r,j,last,project)
       else relax(p,r,j,last,pin,project,front)
       corrected=true
     }
     // The correction on the next segment can sometimes bend a short
     // return back under the ear again. Sweep once in reverse. Accept
     // only outward moves improving the worst of the adjacent tangents.
     if(!shoulder&&head.kind===2&&zones[k/7]===1){
       for(let j=last-3;j>0;j-=3){
         const x=p[j],y=p[j+1],z=p[j+2]
         if(abs(x)<55||y>15||y< -64||z> -32||z< -117)continue
         const depth=(p[j-3]+p[j+3])*.5-x
         if(x*depth<=0||abs(depth)<1.4)continue
         const angle=turn(p,j,true)
         if(angle>=-.14)continue
         const weight=smooth(-.14,-.42,angle)*smooth(1.4,4,abs(depth))
         let best=x,score=angle
         for(let t=1;t<=4;t++){
           p[j]=x+weight*.25*t*max(-12,min(12,depth))
           const q=min(turn(p,j,true),j>3?turn(p,j-3,true):1,j+3<last?turn(p,j+3,true):1)
           if(q>score){score=q;best=p[j]}
         }
         p[j]=best
         if(x!==best)corrected=true
       }
     }
     if(corrected)for(let j=3;j<=last;j+=3){
       if(j===pin)continue
       for(let t=j;t<j+3;t++){
         const a=offset+t
         if(p[t]!==points[a]*.01+d[a])d[a]=p[t]-points[a]*.01
       }
     }
     offset+=3*n
   }
 }
}
