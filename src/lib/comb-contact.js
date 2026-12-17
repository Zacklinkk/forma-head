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
 return (d,skin,sig,front,shoulder=false)=>{
   if(head.kind>2&&(!cloth||key!==sig)){
     if(!shirt){
       shirt=shirtGeometry()
       cloth=clothVolume(shirt.index.array)
     }
     const vol=skin.volume,C=shirt.attributes.position.array.slice()
     if(vol?.posterior||vol?.body)for(let j=0;j<C.length;j+=3)vol.add(C[j],C[j+1],C[j+2],C,j)
     cloth.refit(C);key=sig
   }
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

