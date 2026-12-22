// Two-pass premultiplied-canvas treatment and strand shading adapted from
// Sander Mørch-Jensen's threejs-hair-shader, MIT, see hair-pass.js.
import * as T from 'three'
import {shoulderVS}from './cloth-volume.js'
import {custom,common} from '../shaders.js'
import {keepCanvasOpaque,keepCanvasOpaqueStraight} from './hair-pass.js'
import {strandTexture} from './strand-atlas.js'
export const fiberVS=`
 ${shoulderVS}
 attribute vec2 follicle;uniform sampler2D follicleTex;
 attribute vec2 dynamics;attribute float zone;uniform sampler2D motionTex;uniform float cutKind;
 attribute vec4 strand;uniform float aspectPX;
 #ifdef GUIDE
 uniform float pathRadius;
 #endif
 attribute vec3 direction;attribute float canopy;varying float reachSky;
 uniform vec3 sway;uniform float spring,bulk,parting,fringeLen,disorder,sweep;
 varying vec2 tc;varying vec3 V,N,R,local;
 varying vec4 info; varying vec2 F;
 varying vec3 tangent;
 void main(){
   float tip=uv.y;
   #ifdef FILAMENT
   vec3 normal=normalize((position+vec3(0.,-12.,74.))/vec3(68.,101.,112.));
   #endif
   int slot=int(dynamics.x+.5),low=int(min(4.,floor(dynamics.y)));
   float amount=dynamics.y-float(low);
   int lineWidth=textureSize(motionTex,0).x;
   int base=slot*6;ivec2 texel=ivec2(base%lineWidth+low,base/lineWidth);
   vec3 offset=mix(texelFetch(motionTex,texel,0).xyz,texelFetch(motionTex,texel+ivec2(1,0),0).xyz,amount)*spring;
   int pin=int(follicle.x+.5);
   if(pin>0)offset+=texelFetch(follicleTex,ivec2(pin%256,pin/256),0).xyz*(follicle.y/65535.);
   vec3 p0=position+offset;
   vec3 axis=direction;
   if(zone>.5&&cutKind>2.5){
    // Free ends carry the head transform progressively less near the garment.
    vec3 world=(modelMatrix*vec4(p0,1.)).xyz;
    // Transport the local tangent through the same contact map as the
    // strand. On the shoulder the gradient can turn by a quarter turn.
    vec3 baseAxis=mat3(modelMatrix)*direction;
    vec3 diff=world+baseAxis*2.25;
    drape(diff,p0+2.25*direction,position.y+2.25*direction.y,zone);
    drape(world,p0,position.y,zone);
    vec3 along=transpose(mat3(modelMatrix))*(diff-world);
    if(dot(along,along)>.001)axis=normalize(along);
    p0=transpose(mat3(modelMatrix))*(world-modelMatrix[3].xyz);
   }
   vec4 p=modelViewMatrix*vec4(p0,1.);
   gl_Position=projectionMatrix*p;V=-p.xyz;N=normalMatrix*normal;
   tangent=normalMatrix*axis;reachSky=canopy;
   R=position;local=p0;info=strand;tc=uv;F=vec2(0.);
   #if defined(FILAMENT) || defined(GUIDE)
    // Position in camera space. Gradually turn a subpixel strand into alpha coverage.
    float pixel=2.*gl_Position.w/(aspectPX*projectionMatrix[0][0]);
    #ifdef GUIDE
    float radius=pixel*pathRadius*(cutKind>.5&&cutKind<1.5?.92:1.05)*(.73+.34*sin(3.14159*tip));
    #else
    float radius=(.62*strand.w+.47*pixel);
    #endif
    vec3 horizon=cross(normalize(V),normalize(tangent));
    vec2 screen=normalize(horizon.xy+vec2(.00001));
    gl_Position.xy+=screen*radius*uv.x*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    F=vec2(strand.w/pixel,radius/pixel);
   #endif
 }`
const fs=common+`
 varying vec3 tangent;varying float reachSky;
 uniform sampler2D fibers;
 uniform vec3 hairTint;
 uniform float hairShine; uniform float cutKind,cropLength,recomb;
 void main(){
  if(covered()||sx()>hairBoundary)discard;
  if(recession>.001&&info.y<rootLoss(R))discard;
  float seed=info.y;
  bool base=info.w<.5;
  float strip=floor(info.w+.5)-1.;
  float reach=cutKind>=1.5?tc.y*(.775+.225*smoothstep(.62,1.,tc.y)):tc.y;
  vec2 uv=vec2((strip+.018+.964*tc.x)/16.,.012+.984*reach);
  vec4 sampleHair=texture2D(fibers,uv);
  float len=tc.y;
  float strandSeed=mix(seed,sampleHair.b,.58);
  float coverage=base?1.:sampleHair.r;
  if(!base&&R.z>-5.&&R.y>21.){
    float chin=smoothstep(.65,.91,len)*smoothstep(1.,16.,R.z);
    float level=clamp(1.-strip/13.,0.,1.);
    coverage*=max(.027,1.-chin*(.24+.86*level));
  }
  float depthFade=smoothstep(-.13,2.12,info.z);
  if(base)coverage=(cutKind>.5&&cutKind<1.5)?0.:smoothstep(.038,.142,tc.y);
  else coverage*=mix(.0003,1.,depthFade);
  if(!base&&cutKind<.5&&recomb>.0){
    float sparse=smoothstep(.12,.52,recomb);
    float fronts=smoothstep(-14.,8.,R.z)*(1.-smoothstep(58.,86.,R.y));
    float strands=mix(.46,1.,smoothstep(.02,.16,tc.y))*mix(1.,.22,smoothstep(.65,.96,tc.y));
    strands*=1.-fronts*.81*smoothstep(.44,.88,tc.y);
    coverage*=mix(1.,strands,sparse);
  }
  if(!base&&cutKind>.5)coverage*=smoothstep(.0,.122,tc.y);
  if(!base&&cutKind>=1.5){
    float longTips=smoothstep(128.,197.,-R.y)*step(2.5,cutKind);
    float thin=mix(.81+seed*.081,.912+seed*.044,longTips);
    coverage*=1.-smoothstep(thin,.989+.009*longTips,tc.y);
    coverage*=1.+.65*longTips*smoothstep(.73,.93,tc.y);
  }
  if(cutKind>.5&&cutKind<1.5&&!base){
    // A longer top carries a larger optical depth. Shorter fades have
    // individual translucent tips instead of opaque black pinpoints.
    float tuft=max(0.,cropLength)*smoothstep(19.,91.,R.y);
    float height=smoothstep(1.4,8.1,info.z*(1.+.97*tuft)+.55*tuft);
    coverage*=mix(.355,.835+.15*tuft,height)*mix(1.,.76,smoothstep(.75,1.,tc.y));
    coverage*=.86+.14*smoothstep(1.,2.8,info.z);
  }
  if(cutKind>=1.5&&!base){
    float outer=smoothstep(1.,13.,strip);
    coverage*=mix(.88,.62,outer)*mix(1.,.71,smoothstep(.39,.92,tc.y));
    // In a curtain fringe the finest cards should resolve to individual
    // filaments at the brow rather than cutting an opaque outline.
    if(cutKind<3.5){
      float veil=smoothstep(0.,17.,R.z)*fall(55.,81.,R.y)*smoothstep(17.,41.,R.y);
      coverage*=1.-veil*smoothstep(3.,13.,strip)*.56;
      // As the bank leaves the centre part there are fewer overlapping
      // locks. Read the translucent filaments here, not a card boundary.
      float roots=smoothstep(-12.,9.,R.z)*smoothstep(14.,43.,R.y)*fall(78.,104.,R.y)*fall(32.,69.,abs(R.x));
      if(cutKind<2.5)roots*=.17+.78*smoothstep(54.,76.,R.y);
      coverage*=1.-roots*(.55+.31*outer);
    }
  }
  float alpha=coverage;
  #ifdef EDGE_PASS
   if(coverage<.028||coverage>.82)discard;
   alpha=clamp(.64*coverage,.0,.39);
  #else
   if(coverage<.045)discard;
   #ifdef HARD_PASS
    if(coverage<.48)discard;
    alpha=1.;
   #else
    alpha=smoothstep(.074,.87,coverage);
   #endif
  #endif
  vec3 n=normalize(N),v=normalize(V),Tg=normalize(tangent);
  vec3 light=normalize(lightDir);
  float facing=abs(dot(n,v));
  float radialAO=mix(.57,1.,smoothstep(.03,.54,facing));
  float depth=mix(.84,1.,smoothstep(.04,.61,len))*(1.-.10*sampleHair.a);
  float volume=mix(.77,1.,smoothstep(1.,17.,info.z));
  float occl=base?.86:(.32+.68*radialAO*depth*volume);
  float tone=mix(.91,1.,len);
  float tuft=noise(vec2(R.x*.22+R.z*.15,R.y*.084+R.x*.024));
  float flock=noise(vec2(R.x*.34+R.z*.27+R.y*.08,R.y*.19+R.z*.11));
  float strands=noise(vec2(tc.x*56.+seed*130.,tc.y*9.+strip));
  tuft=mix(tuft,flock,.59);
  float tint=mix(.58,1.31,strandSeed)*mix(.62,1.28,tuft)*mix(.73,1.32,strands);
  float rough=.75+(strandSeed-.5)*.58+(.63-len)*.14;
  // Longitudinal dual scattering lobes use independent, guide-aligned shifts.
  float t=dot(Tg,normalize(light+v))+.099*(tuft-.42)+.14*(noise(vec2(tc.x*9.+seed,tc.y*7.))-.5);
  float a=abs(t-.105+.115*(seed-.5)+.155*(strandSeed-.5));
  float b=abs(t+.18-.07*(seed-.5)+.066*(strandSeed-.5));
  float h1=pow(max(0.,1.-a*a),64.*rough);
  float h2=pow(max(0.,1.-b*b),39.*rough);
  float ndl=sat(dot(n,light)*.74+.36);
  float back=pow(sat(dot(n,normalize(vec3(.88,.81,-.53)))),2.8);
  float edge=pow(1.-facing,4.);
  vec3 albedo=hairTint*tint*(.75+ndl*.23)*tone;
  vec3 spec=vec3(.051,.049,.048)*h1+vec3(.033,.031,.029)*h2;
  float glossiness=hairShine*(.39+1.19*strandSeed)*(.46+1.27*tuft);
  if(cutKind>1.5){
    float cluster=noise(vec2(R.x*.079+R.z*.071,R.y*.025));
    albedo*=.74+.68*cluster;
    float ribbons=pow(clamp(abs(Tg.y),.0,1.),2.);
    float rimLight=pow(sat(dot(v,-normalize(light+vec3(.09,-.05,0.)))),3.);
    albedo*=1.05+.23*cluster;
    glossiness*=.77+1.24*cluster;
    spec+=vec3(.009,.0064,.0056)*ribbons*(.5+strandSeed)+vec3(.035,.025,.021)*rimLight;
    // Separate the winding outer ribbons from the undercoat. The
    // longitudinal lobe turns with the guide tangent in camera space.
    float ribbon=pow(sat(1.-abs(dot(Tg,normalize(light+v))-.12)),6.);
    float wrap=sat(.66+.33*dot(Tg,v));
    vec3 amber=vec3(1.0,.78,.66);
    float lobe=(.23+.77*ribbon)*(.24+.76*strandSeed)*(.38+.62*cluster);
    spec+=amber*.046*lobe*wrap;
    glossiness*=1.04+.28*smoothstep(-50.,50.,R.z);
    if(cutKind<3.5){
      // Broaden the secondary reflection across neighbouring hair
      // clumps. Tiny variation in the fibre shader keeps it broken up.
      vec3 halfVec=normalize(light+v);
      float along=dot(Tg,halfVec);
      float gloss=exp(-19.*pow(abs(along-.19+.09*tuft),2.))
                 +.52*exp(-28.*pow(abs(along+.31-.15*strandSeed),2.));
      float edgeShade=.6+.4*smoothstep(.0,.34,facing);
      spec*=.69+.12*strandSeed;
      // Thin highlights must resolve within a ribbon, not outline the
      // entire card. The atlas encodes the local pigment of each strand.
      float split=smoothstep(.14,.81,sampleHair.b);
      float pigment=.84+.28*split;
      albedo*=pigment;
      glossiness=mix(glossiness,hairShine, .38)*edgeShade;
      spec+=vec3(.047,.038,.035)*gloss*(.48+.52*reachSky)*(.66+.42*strandSeed);
      // A broad side light follows the outside of each roll. The
      // cuticle lobe at the top of the wave remains more directional.
      float loose=smoothstep(4.,98.,-R.y);
      float band=dot(Tg,normalize(v+vec3(-.73,.27,.12)+.16*light));
      float shape=exp(-26.*pow(abs(band-.075+.076*(tuft-.42)),2.));
      float separation=.76+.39*cluster+.27*tuft;
      float fibres=(.41+.59*strandSeed)*separation*(.54+.66*reachSky);
      spec+=vec3(.046,.035,.031)*shape*fibres*(.45+.65*loose);
      albedo*=1.03+loose*.08;
      glossiness*=(.93+loose*.25)*(.66+.46*split+.16*strands);
    }else{
      float trail=smoothstep(.36,.81,len);
      float sheet=dot(Tg,normalize(v+light));
      float sweep=exp(-14.*pow(abs(sheet+.24-.09*tuft),2.));
      float plait=.58+.79*cluster+.25*tuft;
      spec+=vec3(.037,.029,.024)*sweep*plait*(.44+.56*strandSeed);
      albedo*=1.06+.16*trail+.13*cluster;
      glossiness=mix(glossiness,hairShine*plait,.20+.16*trail);
    }
  }
  vec3 hair=(albedo+spec*glossiness*(.14+.86*ndl)*gain)*occl;
  if(!base&&(cutKind<.5||cutKind>1.5)){
    float depthLight=smoothstep(.12,.94,reachSky);
    hair*=.46+1.06*depthLight;
    hair+=vec3(.008,.006,.004)*depthLight*(.46+.81*strandSeed);
  }
  hair+=vec3(.006,.0045,.0037);
  if(base){
    float x=tc.x*480.,y=tc.y;
    float curl=x+1.9*cos(9.*y+x*.09)+.36*sin(17.*y+x*.64);
    float undercoat=noise(vec2(curl*.57,y*12.));
    float stripe=noise(vec2(curl*4.9,y*8.));
    hair=hairTint*(.54+.29*stripe+.33*undercoat)*(.85+.23*ndl);
  }
  hair+=(.12*back+.024*edge)*vec3(.86,.93,1.)*(.6+.51*strandSeed)*hairShine*(base?.44:1.);
  #ifdef EDGE_PASS
    hair=mix(hair,albedo*.96,.42);
  #endif
  gl_FragColor=vec4(display(hair),alpha);
 }`
const lineFS=common+`
 varying vec3 tangent;
 uniform vec3 hairTint;
 uniform float hairShine,fiberDensity,cutKind;varying float reachSky;
 void main(){
   if(covered()||sx()>hairBoundary||info.w<.0001)discard;
   float a=F.x,x=abs(tc.x)*F.y;
   float cover=min(1.,min(a, .5+.5*a-x));
   if(recession>.001&&info.y<rootLoss(R))discard;
   float seed=info.y,tone=info.z;
   float alpha=clamp(cover*fiberDensity*(.70+.53*seed),0.,.91);
   if(cutKind>1.5&&cutKind<3.5){
     float rootFan=smoothstep(-9.,12.,R.z)*smoothstep(22.,45.,R.y)*fall(81.,104.,R.y)*fall(33.,69.,abs(R.x));
     if(cutKind<2.5)rootFan*=.29+.59*smoothstep(54.,78.,R.y);
     alpha*=1.-.56*rootFan;
   }
   vec3 n=normalize(N),t=normalize(tangent),light=normalize(lightDir),v=normalize(V);
   float facing=abs(dot(v,n)),ndl=sat(.36+.74*dot(n,light));
   float back=sat(dot(n,normalize(vec3(.88,.81,-.53))));
   float sh=dot(t,normalize(v+light));
   float s0=pow(sat(1.-sq(sh-.12+.26*(seed-.5))),56.);
   float s1=pow(sat(1.-sq(sh+.19+.25*(tone-.5))),68.);
   float sheen=hairShine*(.35+.79*tone)*(.66+.42*ndl);
   vec3 base=hairTint*(.58+.99*tone)*(.75+.21*ndl)*(.95+.17*tc.y);
   vec3 c=base+(vec3(.275,.266,.245)*s0+vec3(.136,.128,.121)*s1)*sheen*gain;
   c+=vec3(.125,.139,.146)*back*sheen+vec3(.051,.058,.066)*pow(1.-facing,3.)*sheen;
   gl_FragColor=vec4(display(c*(.69+.51*reachSky)),alpha);
 }`
export function hairMaterialSet(u,renderer){
 let shared={...u,follicleTex:{value:null},motionTex:{value:null},hairTint:{value:new T.Vector3(.119,.094,.081)},cutKind:{value:0},cropLength:{value:0},recomb:{value:0},sway:{value:new T.Vector3()},spring:{value:1},bulk:{value:0},fibers:{value:strandTexture()},hairShine:{value:1},parting:{value:0},sweep:{value:0},fringeLen:{value:0},disorder:{value:0},fiberDensity:{value:1}}
 let gl=renderer.getContext(),msaa=gl.getParameter(gl.SAMPLES)>0
 let body=custom(shared,fiberVS,fs,{side:T.DoubleSide,alphaToCoverage:msaa,defines:msaa?{}:{HARD_PASS:'1'}})
 keepCanvasOpaqueStraight(T,body)
 let fine=custom(shared,fiberVS,fs,{side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,defines:{EDGE_PASS:'1'}})
 keepCanvasOpaque(T,fine)
 // Transparent background requires straight alpha accumulation on the very outermost wisps.
 fine.blendDstAlpha=T.OneMinusSrcAlphaFactor
 let individual=custom(shared,fiberVS,lineFS,{side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,defines:{FILAMENT:'1'}})
 keepCanvasOpaque(T,individual);individual.blendDstAlpha=T.OneMinusSrcAlphaFactor
 return {body,fine,individual}
}
