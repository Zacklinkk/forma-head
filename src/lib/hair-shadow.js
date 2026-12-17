import * as T from 'three'
import {onShoulder}from './drape.js'

// A compact optical density grid in shoulder space. Fill it with the same
// posed spring segments used to bend the hair. It includes the occlusion
// above the cloth as well as the strands parting in front of the cheeks.
const X=47,Y=52,Z=43,XY=X*Y
const pitch=10
export function hairDensity(){
 const density=new Float32Array(XY*Z)
 const bytes=new Uint8Array(XY*Z),q=new T.Vector3()
 const texture=new T.Data3DTexture(bytes,X,Y,Z)
 texture.format=T.RedFormat;texture.unpackAlignment=1
 texture.magFilter=texture.minFilter=T.LinearFilter
 texture.needsUpdate=true
 function sample(x,y,z,w){
   const a=x/pitch+23,b=y/pitch+35,c=z/pitch+32
   const i=a|0,j=b|0,k=c|0
   if(a<0||b<0||c<0||i>=X-1||j>=Y-1||k>=Z-1)return
   let p=i+X*j+XY*k
   const u=a-i,v=b-j,t=c-k
   const l=(1-u)*w,r=u*w
   const n=(1-v)*(1-t),s=v*(1-t),b0=(1-v)*t,b1=v*t
   density[p]+=l*n;density[p+1]+=r*n
   density[p+X]+=l*s;density[p+X+1]+=r*s
   p+=XY
   density[p]+=l*b0;density[p+1]+=r*b0
   density[p+X]+=l*b1;density[p+X+1]+=r*b1
 }
 function update(kind,physics,spring,world,cloth){
   const {pos,pixels,zone,groupN}=physics
   density.fill(0)
   for(let g=0;g<groupN;g+=2){
     const region=zone[g]
     if(!region)continue
     let a=0,b=0,c=0
     for(let j=0,k=g*6;j<6;j++,k++){
       const x=pos[3*k]+spring*pixels[4*k], y=pos[3*k+1]+spring*pixels[4*k+1], z=pos[3*k+2]+spring*pixels[4*k+2]
       q.set(x,y,z).applyMatrix4(world)
       if(kind>2&&region<4&&q.y< -68)onShoulder(q,x,y,z,pos[3*k+1],region,cloth)
       if(j&&Math.min(b,q.y)<80){
         const dx=q.x-a,dy=q.y-b,dz=q.z-c
         const len=Math.sqrt(dx*dx+dy*dy+dz*dz)
         const n=Math.min(16,Math.ceil(len/9))
         const tau=(region===3?.38:1.)*(j===5?.29:1.)*len/(10*n+.001)
         for(let t=0;t<n;t++){
           const f=(t+.5)/n
           sample(a+dx*f,b+dy*f,c+dz*f,tau*(j!==5?1:(1.-f*f)**2))
         }
       }
       a=q.x;b=q.y;c=q.z
     }
   }
   for(let i=0;i<bytes.length;i++){
     const d=.295*density[i]+.1175*((density[i-1]||0)+(density[i+1]||0)
       +(density[i+X]||0)+(density[i-X]||0)+(density[i+XY]||0)+(density[i-XY]||0))
     bytes[i]=(255*d/(d+3.1))|0
   }
   texture.needsUpdate=true
 }
 return {texture,update}
}

export const shadowShader=`
 uniform highp sampler3D hairCloud;
 uniform mat4 headPose;
 float fibreVolume(vec3 p){
   vec3 uv=(p+vec3(235.,355.,325.))/vec3(470.,520.,430.);
   return texture(hairCloud,uv).r;
 }
 float hairContact(vec3 pos,vec3 normal){
   // Soft sky lighting, with a shorter path along the surface normal.
   vec3 outward=transpose(mat3(viewMatrix))*normal;
   vec3 key=transpose(mat3(viewMatrix))*normalize(lightDir);
   vec3 x=pos+outward*6.;
   float a=.23*fibreVolume(x)+.21*fibreVolume(x+outward*11.);
   a+=.17*fibreVolume(x+vec3(0.,14.,0.))+.11*fibreVolume(x+vec3(0.,28.,0.));
   a+=.18*fibreVolume(x+key*17.)+.10*fibreVolume(x+key*35.);
   return smoothstep(.006,.86,a);
 }
`
