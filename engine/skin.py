"""Render an unlit material atlas onto the fitted rest topology, using real 3-D positions.
The source portrait is never sampled for eyeballs, spectacles, inner oral surfaces or hair."""
from native import *
def bake(second=False):
 from scipy.interpolate import RBFInterpolator
 D=np.load('build/p0.npz');p=D['p'];f=D['f'];vid=D['vid'];ix=D['inds'];uv=D['uv']
 occ=np.load('build/ao.npy')
 n=norm(p,f)
 im=Image.open('source/head/female.png' if second else 'source/head/scan.png').convert('RGB')
 tx=ctx.texture(im.size,3,im.tobytes(),alignment=1)
 tx.build_mipmaps()
 tx.filter=gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR
 ctx.enable_only(0)
 prog=ctx.program(vertex_shader="""#version 430
 in vec3 pos;in vec3 normal;in vec2 uv;in float shadow;in vec3 guide;in vec2 F;
 out vec3 P;out vec3 N;out vec2 coord;out float S;out vec3 G;out vec2 target;
 void main(){gl_Position=vec4(uv*2.-1.,0.,1.); P=pos; N=normal;coord=uv;S=shadow;G=guide;target=F;}
 """,fragment_shader="""#version 430
 in vec3 P;in vec3 N;in float S;in vec2 coord;in vec3 G;in vec2 target;uniform bool secondary;
 uniform sampler2D refColor;out vec4 albedo;
 float g(float x, float s){return exp(-.5*x*x/(s*s));}
 float box(float a,float b,float c,float d,float x){return smoothstep(a,b,x)*(1.-smoothstep(c,d,x));}
 vec3 skin(vec2 px){return textureLod(refColor,px/vec2(textureSize(refColor,0)),0.).rgb;}
 float hash(vec2 p){return fract(52.982*radians(57.2958)*fract(dot(p,vec2(.06711056,.00583715))));}
 void main(){
 float x=abs(P.x),y=P.y,z=P.z;
 vec3 n=normalize(N);
 vec2 pix=gl_FragCoord.xy;
 vec2 sampleUV=vec2(604.8+4.515*P.x,577.4-4.519*y);
 float nasal=g(x,17.)*g(y+41.,12.);
 float mouth=g(x,28.)*g(y+71.,10.);
 // Matte material projection using camera landmarks. Eyelid thickness is procedural.
 sampleUV+=vec2(1.,4.)*nasal+vec2(1.1,3.3)*mouth;
 float ee=(x-32.)/13.2;
 float lim=clamp(abs(ee),0.,1.);
 float edge=pow(lim,1.8);
 float mid=577.5-3.4*ee+11.7*edge;
 float upper=564.+20.8*edge-3.4*ee;float lower=596.-8.*edge-2.4*ee;
 float eyeBox=box(14.,20.,46.,53.,x)*box(-13.,-7.,7.,16.,y);
 float below=smoothstep(mid-1.,mid+1.,sampleUV.y);
 float offset=mix(min(sampleUV.y,upper-1.8),max(sampleUV.y,lower+2.5),below);
 sampleUV.y=mix(sampleUV.y,offset,eyeBox);
 vec2 uvFirst=vec2(604.8+4.515*P.x,577.4-4.519*y);
 vec2 full=secondary?target+(sampleUV-uvFirst)*vec2(1.14,1.16):sampleUV;
 vec3 face=skin(full);
 // Replace the painted brow underlay with procedural orbital skin. The live
 // mesh over this band draws actual individual brow hairs with their own roots.
 float arch=20.42+.105*(x-28.)-.014*pow(max(0.,x-31.),2.);
 float bnd=box(4.,12.,55.,63.,x)*box(6.5,12.,30.,36.,y);
 float browBand=bnd*(1.-smoothstep(6.,12.,abs(y-arch)));
 vec2 skinSource=vec2(full.x+cos(y*1.1)*1.7,(secondary?395.:419.)-2.6*(y-20.));
 vec3 forehead=skin(skinSource);
 vec3 tissue=forehead*mix(vec3(.863,.806,.789),vec3(1.034,1.,1.),smoothstep(6.,26.,y));
 vec3 soften=mix(face,tissue,smoothstep(.04,.21,tissue.r-face.r));
 face=mix(face,mix(soften,tissue,.80),browBand);
 if(secondary){
    face=mix(face,vec3(.84,.59,.54),.18*eyeBox*smoothstep(.04,.23,face.r-face.g));
    face*=vec3(1.067,1.065,1.066);
 }
 float high=smoothstep(.81,.98,dot(face,vec3(.33,.51,.16)));
 face-=vec3(.047,.055,.052)*high+vec3(.038,.053,.05)*nasal*smoothstep(.8,.93,dot(face,vec3(.3,.52,.18)));
 float lipzone=box(-87.,-80.,-64.,-59.,y)*(1.-smoothstep(22.,32.,x));
 float crease=g(y+70.55-3.4*pow(x/30.,4.),.62)*smoothstep(31.5,20.,x);
 float lowerArc= (y+4.-3.*pow(clamp(ee,0.,1.3),2.));
 float upperArc= (y-3.3+4.1*edge-.75*ee);
 // Roll the natural lid line over the edge without sampling the iris.
 float lash=eyeBox*g(upperArc,.42)*smoothstep(18.,25.,x);
 float rim=eyeBox*g(lowerArc,.51);
 face*=1.-.18*lash;
 face=mix(face,vec3(.69,.392,.35),rim*.31);
 vec2 pore=vec2(361.,634.)+abs(fract((P.xy+P.z*vec2(.541,.91))*.024)*2.-1.)*vec2(93.,66.);
 vec3 basal=secondary?vec3(.87,.701,.616)+(skin(pore+vec2(-54.,62.))-vec3(.824,.647,.572))*.28:vec3(.914,.745,.652)+(skin(pore)-vec3(.917,.729,.631))*.37;
 basal*=vec3(1.,.991,.978);
 float ear=smoothstep(65.,76.,x)*box(-58.,-43.,0.,13.,y)*box(-101.,-82.,-59.,-40.,z);
 basal=mix(basal,basal*vec3(.985,.853,.811),ear*.75);
 float neck=smoothstep(-89.,-147.,y);
 basal*=1.-neck*.038;
 float amask=smoothstep(-30.,5.,z)*smoothstep(-124.,-109.,y)*(1.-smoothstep(48.,76.,y))*(1.-smoothstep(56.,68.,x));
 amask*=1.-smoothstep(57.,70.,length(vec2(x,max(y-20.,0.)*.93)));
 amask*=1.-smoothstep(110.,119.,-y+.0078*x*x);
 amask*=1.-smoothstep(58.,67.,x+.002*pow(max(-y-29.,0.),2.));
 vec3 c=mix(basal,face,amask);
 c*=vec3(1.0,1.018,1.022);
 // Local shading is baked only in deep creases and at the nostril turn.
 // A front-view crease has a counterpart at the same X/Y on the
 // occiput. Gate the painted pigment by anterior depth before baking UV.
 float anterior=smoothstep(-6.,8.,z);
 float innerNose=anterior*box(-49.,-46.,-42.,-38.,y)*box(4.,6.,14.,16.,x)*smoothstep(32.,24.,z);
 c=mix(c,vec3(.274,.112,.089),innerNose*.62);
 c*=1.-anterior*crease*.19;
 float eyePocket=smoothstep(-8.,1.,G.z)*box(-15.,-9.,10.,16.,G.y)*box(11.,18.,37.,41.,abs(G.x))*smoothstep(9.,3.,G.z);
 c=mix(c,vec3(.34,.16,.145),eyePocket);
 if(coord.y>.826){
  if(coord.x>.635) c=vec3(.272,.088,.09);
  else c=basal;
 }
 c*=mix(vec3(.73,.59,.54),vec3(1.),smoothstep(.03,.84,S));
 c+=(hash(pix)-.5)*.016;
 albedo=vec4(clamp(c,0.,1.),1.);
 }
 """)
 tx.use(0);prog['refColor']=0
 prog['secondary']=second
 mapped=np.zeros((len(p),2))
 if second:
  male=np.load('build/scan.npy')[:,:2];female=np.load('build/female.npy')[:,:2]
  idx=np.unique(np.r_[np.arange(0,468,6),[468,473,33,133,263,362,159,145,386,374,13,14,17,0,61,291,37,267,269,39,40,270,84,314,2,1,94,98,327,152,234,454,97,326,107,336,70,300,105,334]])
  transform=RBFInterpolator(male[idx],female[idx],smoothing=58.,kernel='thin_plate_spline')
  pix=np.array([604.8,577.4])+D['original'][:,:2]*[4.515,-4.519]
  mapped=np.concatenate([transform(chunk)for chunk in np.array_split(pix,18)])
 b=ctx.buffer(np.c_[D["original"][vid],n[vid],uv,occ[vid],D['vs'][vid],mapped[vid]].astype('f4').tobytes())
 i=ctx.buffer(ix.astype('u4').tobytes())
 # Skip any optimized-out normal attribute.
 fmt='3f 3f 2f 1f 3f 2f' if 'normal' in prog else '3f 12x 2f 1f 3f 2f'
 attrs=['pos']+(['normal'] if 'normal' in prog else [])+['uv','shadow','guide','F']
 va=ctx.vertex_array(prog,[(b,fmt,*attrs)],i)
 size=(4096,2560)
 atlas=ctx.texture(size,4)
 fb=ctx.framebuffer([atlas]);fb.use();fb.clear(.88,.68,.58,0);va.render()
 # Dilate texture gutters (mip-safe).
 post=ctx.program(vertex_shader="""#version 430
 void main(){vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(a,0.,1.);}
 """,fragment_shader="""#version 430
 uniform sampler2D inputTexture;out vec4 outColor;
 void main(){
 ivec2 co=ivec2(gl_FragCoord.xy);
 vec4 v=texelFetch(inputTexture,co,0);
 if(v.a>.9){outColor=v;return;}
 vec4 sum=vec4(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec4 s=texelFetch(inputTexture,co+ivec2(x,y),0);sum+=s*s.a;
 }
 outColor=sum.a>0.?vec4(sum.rgb/sum.a,1.):v;
 }
 """)
 vao=ctx.vertex_array(post,[]);t2=ctx.texture(size,4);fb2=ctx.framebuffer([t2])
 for j in range(6):
  (fb2 if j%2==0 else fb).use();(atlas if j%2==0 else t2).use(0);vao.render(vertices=3)
 im=teximage(atlas)
 im.save('build/complexion-alt.webp' if second else 'build/complexion.webp','WEBP',quality=94,method=5,exact=True)
 atlas.build_mipmaps()
 for ang in [0,55]:
  proof(('qa/skin-alt%d.png' if second else 'qa/skin%d.png')%ang,p[vid],ix,n=n[vid],shadow=occ[vid]*.48+.52,uv=uv,tex=atlas,yaw=ang,w=736,h=838,half=111,center=(0,-26,-40))
if __name__=='__main__':bake();bake(True)

