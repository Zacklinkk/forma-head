import * as T from 'three'
import {shadowShader}from './lib/hair-shadow.js'
import {common,custom} from './shaders.js'
import {simpleVertex,v3} from './features.js'
import {mix,clamp,smooth} from './rig.js'
// Closed knit yoke with a fine bound crewneck and shoulder folds.
export function shirtGeometry(){
 const rings=[
 // Width, anterior reach, posterior reach, shoulder height, scoop, rear, fabric
 [46,43,48,-165,39,-8,0],[62,57,58,-152,42,-11,.032],
 [68,64,62,-145,46,-12,.050],[71,67,64,-142,47,-12.2,.068],
 [73,68.7,65,-141,48,-12.4,.075],[74.4,69.3,66,-140.5,48.4,-12.6,.10],
 [75.6,70.1,67,-140.5,49,-12.8,.126],[77,71,68,-140.7,49.5,-13,.182],
 [78.6,72.3,69,-141.2,50,-13.2,.224],[80.4,73.8,70,-141.9,50.7,-13.5,.27],
 [81.7,75,71.3,-142.6,51.3,-13.8,.30],[83,76,72.5,-142.9,51.8,-14,.345],
 [88,79,76,-144.2,54,-15,.414],[99,85,82,-147,59,-17,.50],
 [116,90,87,-153,64,-19,.56],[139,97,95,-160,67,-19,.62],
 [167,104,100,-168,71,-16,.68],[190,109,104,-177,74,-13,.74],
 [208,113,106,-185,77,-8,.78],[224,117,108,-196,81,-4,.81],
 [238,122,110,-211,76,0,.84],[246,126,112,-239,63,0,.9],
 [251,131,115,-282,39,0,.96],[251,132,116,-314,17,0,.98],[250,132,116,-336,0,0,1.],
 // Keep a closed supporting panel behind the longest front and back
 // locks. Continue the existing tangent, then taper below the chest.
 [249,132.4,116,-358,0,0,1.025],[248,133,115.6,-380,0,0,1.049],
 [246,133.4,115.1,-405,0,0,1.076],[244,133.6,114.6,-431,0,0,1.10],
 [242,134.2,114,-460,0,0,1.127],[239,134.6,113.2,-490,0,0,1.16],
 // A full-length comparison includes the free tips below the chest.
 [236,134.7,112,-517,0,0,1.19],[233,134.6,111,-544,0,0,1.22],
 [230,134,110,-571,0,0,1.25],[213,124,102,-572,0,0,1.25],
 [0,0,0,-572,0,0,1.25]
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
  float rib=fall(.213,.227,tc.y);
  float seam=bell(tc.y-.223,.006)+.38*bell(tc.y-.251,.0033);
  float knit=.5+.5*sin(tc.x*3170.);
  float grain=H(floor(R.xy*4.+R.z*.72));
  vec3 c=shirtColor*(.986-rib*.013-seam*.074+.025*grain+.021*rib*(knit-.5));
  float ao=.955+.045*smoothstep(.045,.115,tc.y);
  ao*=1.-.06*bell(R.x,82.)*smoothstep(-144.,-34.,R.z);
  vec3 n=perturb(normalize(N),grain*.027+rib*knit*.023);
  if(hairShade>.5&&styleType>1.5&&sx()<=hairBoundary){
    ao*=1.-.51*hairContact(R,n);
  }
  vec3 col=shade(c,n,ao,.026,.86,.1);
  // The folded-in underside receives diffuse bounce from the chest.
  col=mix(col,max(col,shirtColor*.84),.79*fall(.083,.266,tc.y));
  gl_FragColor=vec4(display(col),1.);
 }`
 let mat=custom({...u,shirtColor:{value:v3(.956,.958,.965)}},simpleVertex,cloth,{side:T.DoubleSide})
 let shirt=new T.Mesh(shirtGeometry(),mat);shirt.name='Soft cotton';scene.add(shirt)
 return shirt
}
