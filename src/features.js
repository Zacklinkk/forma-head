import * as T from 'three'
import {frameContact}from './lib/spectacle-fit.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {common,custom} from './shaders.js'
import {sideValue} from './cranial.js'
import {seeded,clamp,rad,smooth} from './rig.js'
export const v3=(...x)=>new T.Vector3(...x)
export const simpleVertex=`
 varying vec3 V,N,R,local;
 varying vec2 tc;
 void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*p; V=-p.xyz; N=normalMatrix*normal;
 R=position;local=position;tc=uv;
 }`
const eyesFS=common+`
uniform vec2 gaze;
uniform float dilation;
uniform float eyeSign;
uniform float eyeAperture,irisScale;
void main(){
 if(mode==2||(mode==3 && sx()>cut+span))discard;
 vec3 n=normalize(N);vec3 p=normalize(R);
 vec3 view=normalize(V);
 // Iris and pupil are recessed. Rotate the optical axis inside a fixed scleral envelope.
 vec3 opt=normalize(vec3(gaze.x-.015*eyeSign,gaze.y,1.));
 vec3 r=normalize(cross(vec3(0.,1.,0.),opt));
 vec2 iris=vec2(dot(p,r)*1.036,dot(p,cross(opt,r)))*2.134/irisScale;
 iris+=.051*vec2(dot(view,n)-1.,-n.y);
 float d=length(iris),a=atan(iris.y,iris.x);
 float u=dot(p,opt);
 float fibers=.57*noise(vec2(a*35.,d*3.1))+.43*noise(vec2(a*72.,d*7.));
 vec3 ii=mix(vec3(.135,.086,.064),vec3(.303,.211,.132),fibers);
 ii*=.97+.136*sin(131.*a-5.*d)+.075*sin(188.*a+8.*d);
 ii*=1.-.4*smoothstep(.76,.97,d);
 ii=mix(vec3(.057,.037,.031),ii,smoothstep(dilation-.02,dilation+.036,d));
 float limb=smoothstep(.83,.94,d)*fall(.94,1.02,d);
 ii=mix(ii,vec3(.082,.066,.065),limb*.52);
 vec3 sclera=mix(vec3(.81,.765,.732),vec3(.687,.38,.36),smoothstep(.48,.93,abs(p.x)));
 float lines=.024*noise(vec2((p.x+p.y*.23)*14.,p.y*57.));
 sclera-=lines*vec3(.39,1.,1.);
 vec3 c=mix(ii,sclera,smoothstep(.987,1.072,d));
 float z=R.z;
 if(u<0.)c=sclera;
 float underLid=smoothstep(-.19,.27+eyeAperture*.1,R.y+.14*blink);
 float edge=pow(1.-sat(dot(n,view)),2.);
 c*=1.-.40*underLid-.108*abs(R.x)-.18*edge;
 if(mode!=1&&!(mode==3&&sx()>cut)) c*=.95-.15*smoothstep(.58,.92,abs(R.x));
 vec3 col=shade(c,n,.93,.036,.09,.11);
 // Two studio softboxes on the convex cornea, plus the moist lower limbus.
 vec3 refl=reflect(-view,n);
 float g0=length((refl.xy-vec2(-.25,.226))*vec2(1.,1.27));
 float g1=length((refl.xy-vec2(.37,.086))*vec2(1.3,1.));
 float g2=length((refl.xy-vec2(-.16,.199))*vec2(1.,1.05));
 float shine=(fall(.047,.126,g0)*.82+fall(.012,.051,g1)*.45+fall(.007,.031,g2)*.33)*smoothstep(.12,.51,refl.z);
 col+=vec3(.99,.99,1.)*shine+vec3(.035,.059,.081)*bell(refl.y-.38,.2)*smoothstep(.0,.6,refl.z);
 col+=.14*bell(R.y+.23,.027)*bell(R.x,.49);
 gl_FragColor=vec4(display(col),1.);
}`
export function makeEyes(group,u) {
 const eyes=[]
 for(let sign of [-1,1]){
  let uni={...u,eyeSign:{value:sign},dilation:{value:.446},eyeAperture:{value:0},irisScale:{value:1},gaze:{value:new T.Vector2()}}
  let geo=new T.SphereGeometry(1,72,52)
  let eye=new T.Mesh(geo,custom(uni,simpleVertex,eyesFS))
  eye.name=sign>0?'Eye.L':'Eye.R';group.add(eye)
  eye.scale.set(12.46,12.02,12.27)
  eye.position.set(sign*31.62,-.11,3.43)
  eyes.push(eye)
 }
 return {
  eyes,
  bind(field,C){
   for(let eye of eyes){
     let s=eye.material.uniforms.eyeSign.value
     let [x,y,z]=field.point(s*31.62,-.04,15.70)
     eye.position.set(x,y-.07,z-12.27+2.77*sideValue(C,'eyeDepth',s))
     eye.material.uniforms.irisScale.value=1+.16*sideValue(C,'irisSize',s)
     eye.scale.x=12.46
     eye.material.uniforms.eyeAperture.value=sideValue(C,'eyeSize',s)
   }
  },
  animate(A,pupil=0){
   for(let eye of eyes){
    let U=eye.material.uniforms
    U.gaze.value.set(A.gazeX||0,A.gazeY||0)
    U.dilation.value=.447+pupil*.131
   }
  }
 }
}
export const metalFS=common+`
uniform vec3 tint;
uniform float polished;
void main(){
 if(covered())discard;
 vec3 n=normalize(N),v=normalize(V);
 vec3 refl=reflect(-v,n);
 float stripe=.96*bell(refl.y-.45,.16)+.56*bell(refl.y+.61,.25)+.5*bell(refl.x-.7,.18);
 float f=pow(1.-max(0.,dot(n,v)),2.);
 vec3 col=shade(tint,n,.8,.092,.08,.0)+vec3(.875,.914,1.)*(.43*stripe+.11*f)*polished;
 gl_FragColor=vec4(display(col),1.);
}`
function wire(coords,r=.43,closed=false,n=50){
 const curve=new T.CatmullRomCurve3(coords.map(a=>v3(...a)),closed,'centripetal')
 return new T.TubeGeometry(curve,n,r,9,closed)
}
function bead(x,y,z,a,b,c,angle=0){
 const g=new T.SphereGeometry(1,19,14)
 return g.scale(a,b,c).rotateZ(angle).translate(x,y,z)
}
function rim(s,t){
 const a=Math.cos(t),b=Math.sin(t),ax=35.7+25.38*Math.sign(a)*Math.pow(Math.abs(a),.914)+1.33*b
 const y=-5.+23.22*Math.sign(b)*Math.pow(Math.abs(b),.921)+.48*a
 return [s*ax,y,35.4-ax*.076-.0013*ax*ax+.09*y]
}
function lenses(s){
 const pos=[],uv=[],idx=[]
 for(let k=0;k<=12;k++){
  for(let i=0;i<80;i++){
   let t=i/80*Math.PI*2,[x,y,z]=rim(s,t),a=k/12
   pos.push((1-a)*s*35.7+a*x,(1-a)*-5+a*y,(1-a)*30.7+a*z+.96*(1-a*a))
   uv.push(a,k/12)
   if(k){let j=(k-1)*80+i,h=(k-1)*80+(i+1)%80;idx.push(j,j+80,h,h,j+80,h+80)}
  }
 }
 if(s<0)idx.reverse()
 let g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
}
export function makeGlasses(group,u){
 const frame=new T.Group();group.add(frame);frame.name='Wireframe'
 let rims=[],parts=[],boot=[],pads=[]
 for(let s of [-1,1]){
   const path=[]
   for(let j=0;j<76;j++)path.push(rim(s,j/76*2*Math.PI))
   rims.push(wire(path,.412,true,126))
   let hinge=rim(s,.45),z=hinge[2],y=hinge[1]
   const side=[hinge,[63*s,y+.05,z-.2],[68*s,y-.29,z-1],[71.5*s,y-.85,z-3],[73*s,4.57,11],[75.1*s,4.8,-26],[76.35*s,4.96,-49],[76.66*s,5.36,-63],[76.36*s,5.45,-69]]
   parts.push(wire(side,.799),wire(side.slice(0,4),1.02,false,18))
   parts.push(bead(63.5*s,y-.26,z-.4,2.46,1.31,.91))
   parts.push(wire([rim(s,3.07),[11*s,-4,31.6],[10.6*s,-4.5,27],[9*s,-6,22],[8.5*s,-9.1,20.8]],.44,false,23))
   parts.push(bead(s*8.9,-8.2,21.6,.85,.95,.9))
   pads.push(bead(8.56*s,-8.7,20.4,1.6,4.33,1.45,.29*s))
   boot.push(wire([[s*76.13,4.92,-43],[s*76.53,5.12,-56],[s*76.58,5.45,-66],[s*76.24,5.47,-71],[s*75.96,5.08,-77.6],[s*75.73,3.41,-83.1],[s*75.25,-1.74,-87.05],[s*74.85,-10.5,-92.42]],1.44,false,31))
   parts.push(bead(67.9*s,y-.2,z-.2,.48,.48,.48))
   const lens=new T.Mesh(lenses(s),custom(u,simpleVertex,common+`
    void main(){ if(covered())discard;
     vec3 n=normalize(N),v=normalize(V);
     vec3 a=reflect(-v,n);
     float rim=pow(sat(tc.x),17.);
     float g=.12*bell(a.y-.37,.21)*bell(a.x+.29,.41)+.06*bell(a.y+.61,.12)+.044*rim;
     gl_FragColor=vec4(vec3(.71,.848,.995),.018+g);
    }`,{transparent:true,depthWrite:false}))
   lens.name='Lens';lens.renderOrder=6;frame.add(lens)
 }
 rims.push(wire([rim(-1,2.665),[-10.9,6.68,35.5],[-4.6,8.24,35.95],[0,8.53,36.2],[4.6,8.24,35.95],[10.9,6.68,35.5],rim(1,2.665)],.77,false,28))
 function metallic(arr,c,k,name,mat={}){
  let m=custom({...u,polished:{value:k},tint:{value:v3(...c)}},simpleVertex,metalFS,mat)
  let obj=new T.Mesh(mergeGeometries(arr),m);obj.name=name;frame.add(obj)
 }
 metallic([rims.pop()],[.34,.33,.31],.97,'Bridge')
 metallic(rims,[.13,.099,.084],.88,'Titanium rim')
 const metal=frame.children.at(-1)
 metal.material.uniforms.rimAlpha={value:1}
 metal.material.fragmentShader='uniform float rimAlpha;\n'+metal.material.fragmentShader.replace('gl_FragColor=vec4(display(col),1.);','gl_FragColor=vec4(display(col),rimAlpha);')
 metallic(parts,[.31,.302,.299],1.1,'Hinge')
 metallic(boot,[.123,.09,.07],.38,'Temple')
 metallic(pads,[.67,.54,.46],.74,'Bridge pads')
 // Each temple flexes independently around the hinge, reaching over the ear.
 const contact=frameContact()
 const flex=frame.children.filter(o=>['Hinge','Temple','Bridge pads'].includes(o.name)).map(o=>[o.geometry.attributes.position,o.geometry.attributes.position.array.slice(),o.name])
 let pins=null
 return {frame,bind(field,C,skin){
   let a=field.point(0,-8,20),b=field.point(61,4,-24)
   const rise=C.frameRise||0,amount=C.frameDepth||0,size=C.frameSize||0,bare=C.noRim||0
   const factor=1+.15*size
   frame.position.set(0,a[1]+8+rise*8.3,(a[2]-20)*.64+amount*7.1)
   frame.scale.x=(1+(b[0]-61)/87)*factor
   frame.scale.y=1+.24*size
   u.frameShift.value.set(frame.scale.x,frame.position.y,frame.scale.y,bare)
   metal.material.uniforms.rimAlpha.value=1.-.956*bare
   if(metal.material.transparent!==(bare>.005)){
     metal.material.transparent=bare>.005;metal.material.depthWrite=bare<=.005;metal.material.needsUpdate=true
   }
   if(!skin)return
   const padShift=contact.bridge(skin,frame,amount)
   if(!pins){
    pins=[-1,1].map(s=>{
     const r=skin.rest,list=[]
     for(let j=0;j<r.length;j+=3){
      const d=(r[j]-s*74.2)**2+(r[j+1]-1.7)**2+(r[j+2]+77.3)**2
      if(d<150)list.push([j,d])
     }
     return list.sort((a,b)=>a[1]-b[1]).slice(0,16)
    })
   }
   const delta=pins.map((list,i)=>{
    let u=v3()
    for(let [j]of list)for(let k=0;k<3;k++)u.setComponent(k,u.getComponent(k)+skin.shape[j+k]/list.length)
    u.sub(v3((i?1:-1)*74.2,2.64,-77.45))
    u.sub(frame.position);u.x-=(i?1:-1)*76*(frame.scale.x-1);u.x/=frame.scale.x;u.y=(u.y+5*(1-frame.scale.y))/frame.scale.y
    return u
   })
   for(let [attr,rest]of flex){
    let p=attr.array
    for(let j=0;j<p.length;j+=3){
     let x=rest[j],z=rest[j+2],w=smooth(15.,-71.,z),d=delta[x>0?1:0]
     p[j]=x+d.x*w;p[j+1]=rest[j+1]+d.y*w;p[j+2]=z+d.z*w
    }
    attr.needsUpdate=true
   }
   contact.fit(skin,frame,flex,padShift)
 }}
}

