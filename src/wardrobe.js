import * as T from 'three'
import {shadowShader}from './lib/hair-shadow.js'
import {common,custom} from './shaders.js'
import {simpleVertex,v3} from './features.js'
import {mix,clamp,smooth} from './rig.js'
// Closed knit yoke with a rolled, ribbed crewneck and shoulder folds.
export function shirtGeometry(){
 const rings=[
 // Width, anterior reach, posterior reach, shoulder height, scoop, rear, fabric
 [45,38,44,-155,42,-8,0],[63,49,56,-137,49,-10,.08],
 [72,62,64,-130,54,-12,.12],[75,65,67,-130,54,-13,.15],
 [77,66,69,-131,55,-14,.19],[78,68,70,-133,56,-15,.24],
 [80,71,72,-136,57,-15,.28],[81,74,73,-139,58,-15,.32],
 [82,76,74,-140,59,-15,.34],[83,77,74,-142,59,-15,.36],
 [85,77.4,75,-142.4,60,-16,.38],[86,78,76,-142.8,60,-16,.4],
 [90,81,78,-144,61,-17,.44],[99,85,82,-147,62,-18,.50],
 [116,90,87,-153,64,-19,.56],[139,97,95,-160,67,-19,.62],
 [167,104,100,-168,71,-16,.68],[190,109,104,-177,74,-13,.74],
 [208,113,106,-185,77,-8,.78],[224,117,108,-196,81,-4,.81],
 [238,122,110,-211,76,0,.84],[246,126,112,-239,63,0,.9],
 [251,131,115,-282,39,0,.96],[251,132,116,-314,17,0,.98],[250,132,116,-336,0,0,1.],
 [236,125,112,-337,0,0,1.],[0,0,0,-337,0,0,1.]
 ]
 let p=[],idx=[],uv=[],n=164
 for(let j=0;j<rings.length;j++){
  let [rx,rf,rb,y0,scoop,back,t]=rings[j]
  for(let i=0;i<n;i++){
   let a=i/n*2*Math.PI,s=Math.sin(a),c=Math.cos(a),z=-94+c*(c>0?rf:rb)
   let f=Math.max(c,0),fold=smooth(.31,.77,t)
   let freq=a+.22*t+.061*Math.sin(6*a+t)
   let k=1.3*Math.sin(freq*15)+1.42*Math.sin(freq*8.+2.3)+.4*Math.cos(41*freq)
   let B=c>0?Math.pow(f,1.29)*scoop:Math.pow(-c,2)*back
   let yy=y0-B-11*(1.-Math.pow(f,3.0))*(1.-fold)+fold*k+.45*Math.sin(a*5.15+1.)+.35*Math.cos(a*2.-.2)
   let x=s*rx
   // Ease over the scapulae and thoracic spine. The neckline stays on its
   // original ribbed pattern, while the back panel clears the torso boundary.
   const ease=smooth(10,20,j)*smooth(-.10,-.77,c)
   z-=ease*(6.3+4.7*Math.exp(-.5*((Math.abs(x)-99.)/47.)**2))
   z+=fold*k*.85+1.13*Math.sin(a*3+Math.PI*t)
   p.push(x,yy,z);uv.push(i/n,t)
   if(j){
    let h=(j-1)*n+i,l=(j-1)*n+(i+1)%n
    idx.push(h,h+n,l,h+n,l+n,l)
   }
  }
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
}
export function makeShirt(scene,u){
 const cloth=common+shadowShader+`
 uniform vec3 shirtColor;
 void main(){
  if(covered())discard;
  float rib=fall(.35,.38,tc.y);
  float seam=bell(tc.y-.365,.005)+bell(tc.y-.396,.0028)+bell(tc.y-.206,.0035)*.37;
  float knit=.5+.5*sin(tc.x*3170.);
  float grain=H(floor(R.xy*4.+R.z*.72));
  vec3 c=shirtColor*(.986-rib*.025-seam*.113+.025*grain+.045*rib*(knit-.5));
  float ao=.38+.61*smoothstep(.045,.19,tc.y);
  ao*=1.-.18*bell(R.x,82.)*smoothstep(-144.,-34.,R.z);
  vec3 n=perturb(normalize(N),grain*.027+rib*knit*.044);
  if(hairShade>.5&&styleType>1.5&&sx()<=hairBoundary){
    ao*=1.-.51*hairContact(R,n);
  }
  vec3 col=shade(c,n,ao,.026,.86,.1);
  gl_FragColor=vec4(display(col),1.);
 }`
 let mat=custom({...u,shirtColor:{value:v3(.956,.958,.965)}},simpleVertex,cloth,{side:T.DoubleSide})
 let shirt=new T.Mesh(shirtGeometry(),mat);shirt.name='Soft cotton';scene.add(shirt)
 return shirt
}

