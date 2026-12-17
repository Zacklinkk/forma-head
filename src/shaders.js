import * as T from 'three'
import {shadowShader}from './lib/hair-shadow.js'
export const vertex=`
attribute vec3 rest;
attribute vec4 attribs;
attribute vec2 fiber;
varying vec2 tc;
varying vec3 N,V,R,local;
varying vec4 info;
varying vec2 F;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  N=normalMatrix*normal;V=-p.xyz;R=rest;local=position;
  info=attribs;F=fiber;tc=uv;
  gl_Position=projectionMatrix*p;
}`
export const common=`
precision highp float;
uniform vec3 lightDir,photoTint;
uniform vec4 style,slicePlane;
uniform float padStudy;
uniform float pads,oralGap;
uniform float gain,warmth,exposure,gloss,detail,flush,cut,span,aspectPX,surfaceAlpha,showSpecs,hairShade,hairBoundary,expression,blink,clay,alphaHair;
uniform int mode,selected;
uniform sampler2D complexion,complexionAlt,photoSurface;
uniform float photoAmount,monochrome;
uniform vec4 frameShift;
uniform float alternate,styleType,recession;
// Short hair thins over the forehead and vertex first. Keep the temporal
// band and nape. The same spatial rule is used when exporting the strands.
float rootLoss(vec3 p){
 float x=abs(p.x);
 float side=1.-smoothstep(48.,76.,x);
 float front=smoothstep(-128.,-24.,p.z);
 float rise=smoothstep(20.+.26*x,66.+.34*x,p.y);
 float crown=smoothstep(-163.,-94.,p.z)*rise;
 float arch=front*side*smoothstep(8.,44.,p.y);
 float loss=clamp(.23+.72*max(crown,arch)+.035*side,0.,.985);
 return smoothstep(.05,1.,recession)*loss;
}
varying vec2 tc;
varying vec3 N,V,R,local;
varying vec4 info;
varying vec2 F;
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float bell(float a,float s){return exp(-.5*sq(a/s));}
float fall(float a,float b,float v){return 1.-smoothstep(a,b,v);}
float rangeMask(float a,float b,float c,float d,float x){return smoothstep(a,b,x)*fall(c,d,x);}
float H(vec2 p){vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
float sx(){return gl_FragCoord.x/aspectPX;}
bool covered(){return mode==3 && sx()>cut;}
vec3 shade(vec3 C,vec3 n,float amb,float spec,float rough,float sss){
  vec3 v=normalize(V);
  vec3 L=normalize(lightDir),b=normalize(vec3(-L.x*.71,.18,.84)),rim=normalize(vec3(.74,.47,-.61));
  float lit=dot(n,L);
  float f=sat(dot(n,b));
  float nl=sat((lit+.16+sss*.14)/(1.16+sss*.14));
  vec3 diff=mix(vec3(.27,.254,.25),vec3(.356,.355,.369),n.y*.5+.5)
     +vec3(1.02,1.,.96)*nl*.718*gain+f*vec3(.14,.161,.198);
  diff+=vec3(.114,.052,.02)*sss*sat((.39-lit)*1.7);
  vec3 col=C*sqrt(max(vec3(0.),diff*amb));
  float nh=max(.00001,dot(n,normalize(L+v)));
  float powA=mix(155.,8.,rough);
  float g=pow(nh,powA)+.32*pow(nh,powA*.24);
  col+=spec*(g*vec3(1.,.985,.96)*gain+.32*pow(sat(dot(n,normalize(v+b))),44.))*sqrt(amb);
  float edge=pow(sat(1.-dot(n,v)),3.);
  col+=vec3(.71,.825,1.)*pow(sat(dot(n,rim)),1.9)*(.128+edge*.28)*amb;
  col+=vec3(1.,.8,.58)*pow(sat(dot(n,vec3(-.82,.17,-.48))),3.)*.21*amb;
  col+=edge*.038*amb;
  return col;
}
vec3 display(vec3 c){
 vec3 col=c*exposure*vec3(1.+warmth*.1,1.+warmth*.008,1.-warmth*.124);
 return mix(col,vec3(dot(col,vec3(.28,.56,.16))),monochrome*(mode==0?1.:0.));
}
vec3 perturb(vec3 n,float h){
 vec3 dpdx=dFdx(-V),dpdy=dFdy(-V),q0=cross(dpdy,n),q1=cross(n,dpdx);
 float det=dot(dpdx,q0);
 vec3 grad=q0*dFdx(h)+q1*dFdy(h);
 return normalize(n-sign(det)*grad/max(.00001,abs(det)));
}
`
export const skinShader=common+shadowShader+`
uniform vec4 hairEdge;uniform float backEdge,taperHeight;uniform vec3 rootTone;uniform sampler2D shortProfile;
void main(){
 if(covered())discard;
 float sliceDist=dot(slicePlane,vec4(local,1.));
 if(mode==4&&sliceDist>0.)discard;
 vec3 n=normalize(N);
 float x=abs(R.x),y=R.y,z=R.z;
 vec3 C=mix(texture2D(complexion,tc).rgb,texture2D(complexionAlt,tc).rgb,alternate);
 C=clamp(C*photoTint+vec3(info.zw,F.x),vec3(.018),vec3(.995));
 if(photoAmount>.0001){vec4 plate=texture2D(photoSurface,tc);C=mix(C,plate.rgb,photoAmount*plate.a);}
 float front=smoothstep(-22.,8.,z),lip=fall(17.,31.,x)*rangeMask(-84.,-77.,-65.,-60.,y)*front;
 float cheek=bell(x-41.,17.)*bell(y+34.,18.)*front;
 float oily=bell(x,15.)*rangeMask(-53.,-28.,32.,62.,y)*front;
 float brow=bell(y-21.,5.)*bell(x-34.,18.)*front;
 float eye=bell(y,7.)*bell(x-33.,15.)*front;
 float nose=bell(x,19.)*bell(y+33.,15.)*front;
 float ear=smoothstep(66.,76.,x)*rangeMask(-54.,-43.,-3.,12.,y);
 float chin=bell(x,29.)*bell(y+100.,11.)*front;
 float ao=info.x;
 float cavity=pow(max(.0,1.-ao),1.7);
 float mask=rangeMask(-85.,-78.,-60.,-50.,y)*fall(18.,29.,x)*front;
 float wet=mask*lip;
 vec2 uv0=tc*vec2(4150.,2600.);
 float micro=noise(uv0*.68)+.37*noise(uv0*1.72)+.32*noise(uv0*.22);
 float wrinkles=sin(2.9*R.y+.64*cos(R.x*.18)+.20*sin(R.x*.59))*.008*bell(y-35.,9.)*front*expression;
 float height=(micro-.85)*.032*detail+wrinkles;
 n=perturb(n,height*fall(.52,1.,brow));
 C*=1.+detail*(micro-.82)*.022;
 C*=vec3(1.025,1.011,1.01);
 C*=1.-vec3(.0,.051,.062)*flush*(cheek+.67*nose+.68*ear+.5*lip);
 float oc=.43+.57*pow(max(0.,ao),.56);
 oc*=1.-.075*eye;
 oc*=1.-.08*bell(y+103.,9.)*smoothstep(15.,53.,-z);
 oc*=1.-.11*rangeMask(-174.,-121.,-103.,-84.,y)*bell(z+39.,22.);
 float strandShadow=hairShade*step(sx(),hairBoundary);
 if(strandShadow>.5&&styleType>1.5&&y<76.){
   float shadeHair=hairContact((headPose*vec4(local,1.)).xyz,n);
   oc*=1.-.55*shadeHair*fall(34.,76.,y);
 }
 oc*=1.-strandShadow*front*(.115*smoothstep(34.,81.,y)+.13*smoothstep(46.,66.,x)*smoothstep(0.,37.,y));
 // Soft contact from the wire rims.
 float rimDist=abs(length(vec2((x/frameShift.x-35.4)/25.3,((y-frameShift.y)/frameShift.z+5.8)/22.9))-1.);
 oc*=1.-.15*showSpecs*(1.-.87*frameShift.w)*exp(-sq(rimDist/.096))*smoothstep(-3.,16.,z);
 // Faint animated nasolabial compression and periorbital flush.
 float fold=x-(21.+.5*(-y-45.)-.004*sq(y+53.));
 oc*=1.-.19*max(0.,expression)*bell(fold,1.35)*bell(y+56.,10.)*front;
 C*=1.-.11*blink*eye*bell(y+2.,1.6);
 float spec=(.039+.042*oily+.044*lip+.026*nose+.021*cheek-.016*chin)*gloss;
 spec*=1.-.82*sat((.58-C.r)*2.4);
 vec3 col=shade(C,n,oc,spec,.46-.28*wet,.82);
 col+=vec3(.034,.009,.005)*cavity*front;
 col+=vec3(.064,.033,.029)*smoothstep(.3,.87,cavity)*nose;
 if(tc.y>.826 && tc.x>.63)col*=.46;
 if(strandShadow>.1 && y>-98.){
   float t=degrees(atan(1.34*x,z+74.));
   float line=72.-5.*smoothstep(9.,32.,t)-21.*smoothstep(31.,48.,t)-22.*smoothstep(44.,58.,t)-40.*smoothstep(57.,69.,t);
   line+=23.*smoothstep(72.,81.,t)+5.*smoothstep(74.,88.,t)-6.*smoothstep(86.,101.,t);
   line-=48.*smoothstep(99.,115.,t)+26.*smoothstep(111.,137.,t)+12.*smoothstep(137.,163.,t);
   float meridian=degrees(atan(1.39726*x,z+74.));
   float edging=hairEdge.x*fall(29.,58.,meridian)*12.7;
   edging+=hairEdge.y*smoothstep(13.,39.,meridian)*fall(43.,64.,meridian)*13.84;
   edging-=hairEdge.z*exp(-.5*sq(meridian/9.7))*8.56;
   edging-=hairEdge.w*smoothstep(47.,61.,meridian)*fall(71.,79.,meridian)*13.62;
   edging+=backEdge*smoothstep(112.,145.,meridian)*15.4;
   line+=clamp(edging,-17.1,17.1)*sqrt(max(.25,1.-sq(clamp((line-12.)/97.,-.94,.94))));
   float fuzz=noise(vec2(x+y*.16+z*.91,y*.44)*1.76)+noise(vec2(t*3.,y*.39));
   float d=y-line+fuzz*4.5-8.-7.*fall(32.,58.,t)+4.*smoothstep(106.,130.,t);
   float f=smoothstep(-9.,9.,d)*fall(71.,78.,x)*step(-110.,y);
   float earBorder=smoothstep(70.,87.,t)*fall(99.,113.,t)*smoothstep(62.,74.,x)*fall(-7.,14.,y);
   f*=1.-.981*earBorder;
   if(styleType>.5&&styleType<1.5){
     // The colour of a taper is the sum of short roots and exposed scalp.
     float angle=atan(1.39726*R.x,z+74.)*.159154943+.5;
     line=texture2D(shortProfile,vec2(angle,.5)).r*(255./1.18)-112.;
     float rise=smoothstep(26.,66.,meridian);
     // Let the tonal transition continue down the occipital arc rather
     // than concentrating the opacity on a short horizontal strip.
     float arcFall=smoothstep(81.,129.,meridian);
     float temple=smoothstep(39.,71.,meridian)*fall(100.,131.,meridian);
     line-=1.8*temple+3.9*arcFall;
     float crewDepth=y-line+3.36+2.5*(fuzz-1.)+1.08*sin(t*.163);
     float span=(1.+.67*taperHeight*rise);
     float fade=smoothstep(-3.5-3.*rise,(13.9+18.*rise+6.3*arcFall)*span,crewDepth);
     float reach=smoothstep(1.9,(19.8+28.1*rise+7.3*arcFall)*span,crewDepth);
     float slip=1.-smoothstep(.65,.95,n.y);
     float bristle=noise(vec2(t*7.9+R.y*.51,R.y*.83+z*.34));
     vec3 shadeRoot=((.84*rootTone+vec3(.026,.022,.021))+.129*(bristle-.5)+.039*(fuzz-1.))*(.86+.22*n.y);
     float base=(.596*fade+.355*reach)*(1.-slip*(.102+.157*(1.-reach)));
     float edgeOn=1.-smoothstep(.08,.35,abs(dot(n,normalize(V))));
     base=mix(base,.964,smoothstep(.02,.93,reach)*edgeOn);
     base*=1.-.985*earBorder;
     base*=1.-rootLoss(R);
     col=mix(col,shadeRoot,base*fall(75.,80.,x)*smoothstep(-100.,-78.,y));
   }else col=mix(col,((.84*rootTone+vec3(.014,.014,.011))+.073*(fuzz-1.))*(.92+.15*n.y),f*(.74+.255*smoothstep(105.,129.,t)));
   float sweepX=R.x-14.*style.x-10.4*style.y;
   float arc=max(0.,abs(sweepX-8.)-8.);
   float fringe=74.-.24*arc-.006*arc*arc-8.4*bell(sweepX+18.,13.);
   fringe-=10.4*style.z*fall(34.,64.,abs(sweepX));
   fringe+=noise(vec2(R.x*.17,y*.04))*2.9-1.4;
   float frontShadow=smoothstep(-30.,9.,z)*fall(58.,69.,x);
   float broad=bell(y-fringe-5.,19.)*.09;
   if(styleType>.5)frontShadow*=styleType<1.5?.34:styleType>3.5?.22:.48;
   float shadow=smoothstep(-10.,7.1,y-fringe)*.26;
   float tuft=smoothstep(-4.,6.4,y-fringe-3.)*.12;
   col*=1.-frontShadow*(broad+shadow+tuft);
   col*=1.-.085*bell(y-line,11.)*smoothstep(34.,64.,x);
 }
 if(mode==4)col=mix(col,vec3(.276,.38,1.),1.-smoothstep(.12,.79,-sliceDist));
 if(clay>.5)col=shade(vec3(.835,.80,.766),n,.36+.64*ao,.042,.6,.06);
 if(mode==5){
  float m=clamp(info.y/7.,0.,1.);
  vec3 heat=mix(vec3(.14,.33,.60),vec3(.27,.84,.88),smoothstep(0.,.42,m));
  heat=mix(heat,vec3(1.,.69,.23),smoothstep(.4,.78,m));
  heat=mix(heat,vec3(1.,.24,.09),smoothstep(.75,1.,m));
  col=shade(heat,n,.52+.48*ao,.034,.4,.15);
 }
 gl_FragColor=vec4(display(col),surfaceAlpha);
}`
export const internalShader=common+`
void main(){
 int id=int(info.x+.5);
 bool bone=id<22||id==158||(id>=159&&id<=165);
 bool cart=(id>=22&&id<=30)||(id>=166&&id<=170)||(id>=231&&id<=237);
 bool tooth=id>=31&&id<=58;
 bool mouth=id>=31&&id<=61;
 bool pad=id>=250;
 if(pad&&(mode==4?padStudy:pads)<.5)discard;
 bool bMode=mode==2||(mode==3&&sx()>cut+span);
 if(mode==4&&!mouth&&dot(slicePlane,vec4(local,1.))<-.02)discard;
 if(!mouth&&bMode&&!bone&&!cart)discard;
 if(bMode&&id>=59&&id<=61)discard;

 if(!mouth&&mode==3&&sx()<cut&&surfaceAlpha>=.99)discard;
 float ao=info.y;float m=info.z;
 vec3 n=normalize(N);vec3 c;
 float spec=.038;float rough=.39;
 float fine=H(floor((R.xy+R.z*.3)*5.));
 if(bone){
   float t=noise(R.xy*.54+R.z*.56);
   c=mix(vec3(.805,.696,.54),vec3(.97,.902,.78),ao*.77+.11*t);
   if(id==9||id==10)c*=vec3(1.,.95,.87);
   if(id==21)c*=vec3(1.,.963,.911);
   c*=.982+.019*fine+.018*t;
   n=perturb(n,(t*.084+fine*.021));
 }else if(pad){
   vec2 p=R.xy+R.z*vec2(.747,.47);
   vec2 cell=p*.41;
   float d=2.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 off=vec2(float(i),float(j));
    vec2 k=floor(cell)+off;
    vec2 r=off-fract(cell)+vec2(H(k),H(k+vec2(7.3,3.4)));
    d=min(d,dot(r,r));
   }
   c=mix(vec3(1.,.82,.46),vec3(.92,.65,.264),smoothstep(.07,.56,d));
   c=mix(c,vec3(1.,.906,.71),smoothstep(.44,.65,d)*.64);
   n=perturb(n,d*.34+fine*.012);spec=.052;
 }else if(cart){
   c=vec3(.57,.821,.83);spec=.104;
 }else if(tooth){
   c=mix(vec3(.993,.961,.883),vec3(.86,.73,.58),m);spec=.1;
 }else if(mouth){
   c=id==61?vec3(.67,.25,.28):vec3(.67,.312,.313);
   spec=.058;
 }else{
   float f0=F.x+.17*sin(.34*F.x+.16*F.y)+.048*sin(1.4*F.x+.29*F.y);
   float dir=fall(.6,2.2,fwidth(f0));
   float fib=dir*(.065*sin(3.47*f0)+.055*sin(5.29*f0+.7)+.034*sin(7.6*f0));
   float stria=.89+.163*noise(vec2(f0*1.05,F.y*.138));
   c=mix(vec3(.737,.235,.186),vec3(.89,.43,.331),fract(float(id/2)*.618));
   if(id==120||id==121)c=vec3(.9,.781,.656);
   c=mix(c,vec3(.924,.799,.665),m*.9);
   c*=stria+fib+.035*fine;
   n=perturb(n,(fib*.127+fine*.012));spec=.076;
 }
 bool inside=mouth&&(mode==0||mode==5||(mode==3&&sx()<=cut));
 if(inside){
   float oral=rangeMask(-87.,-79.,-64.,-56.,R.y);
   float occl=smoothstep(-1.,17.,R.z);
   c*=mix(.19,.91,occl)*(.5+.45*oral);
   if(id==61){
     // The occlusal shadow deepens across the tongue. The central groove has a
     // subtler reflection than the lateral margins in an open vowel.
     c*=.77+1.02*bell(R.x,9.2);
     c*=1.-.17*bell(R.x,1.4);
     n=perturb(n,(fine-.5)*.04);
   }
   if(tooth){
     // Visibility is decided by the moving lip loop in the depth buffer.
     // Attenuate the ambient and specular terms under each lip and deeper in the arcade.
     bool top=id<45;
     float edge=top?fall(-69.1,-62.2,R.y):smoothstep(-77.5,-70.1,R.y);
     float shadeUnder=mix(.56,1.,edge)*mix(.54,1.,smoothstep(.04,.91,oralGap));
     float arch=1.-.54*smoothstep(6.,23.,abs(R.x));
     float transmission=(.45+.55*edge)*(.76+.24*occl);
     c*=mix(vec3(.94,.846,.78),vec3(.85,.829,.805),transmission)*shadeUnder*arch;
     if(!top)c*=.82;
     spec*=shadeUnder*arch;
   }
   spec*=.26;
 }else if(tooth)ao=mix(ao,1.,.38);
 float occ=.255+.745*sqrt(ao);
 if(inside)occ=mix(.61,1.,ao);
 if(info.w>.5)c=mix(c,vec3(.22,.77,1.),.52);
 vec3 col=shade(c,n,occ,spec,rough,.24);
 if(inside&&tooth) {
   float fade=fall(5.,25.,abs(R.x))*smoothstep(-.5,15.,R.z)*smoothstep(.026,.75,oralGap);
   vec3 ivory=mix(vec3(.613,.55,.484),vec3(.854,.808,.738),sat(n.z*.7+.23));
   col=mix(col,ivory,fade*(id<45?.50:.31));
 }
 gl_FragColor=vec4(display(col),1.);
}`
export function uniforms(){
 const u={}
 for(let [k,v] of Object.entries({recession:0.,photoSurface:null,photoAmount:0.,monochrome:0.,frameShift:new T.Vector4(1,0,1,0),shortProfile:null,taperHeight:0,rootTone:new T.Vector3(.13,.1,.08),hairEdge:new T.Vector4(0,0,0,0),backEdge:0,photoTint:new T.Vector3(1,1,1),lightDir:new T.Vector3(-.43,.59,.94),complexion:null,complexionAlt:null,alternate:0,styleType:0,gain:1,warmth:.01,exposure:1.012,gloss:1,detail:.86,flush:.6,mode:0,cut:.5,span:.145,aspectPX:1,selected:-1,surfaceAlpha:1,showSpecs:1,hairShade:1,hairBoundary:1,expression:0,blink:0,clay:0,alphaHair:1,pads:0,oralGap:0,style:new T.Vector4(),slicePlane:new T.Vector4(1,0,0,0),padStudy:1}))u[k]={value:v}
 return u
}
export function custom(u,vs,fs,options={}){
 return new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:fs,...options})
}

