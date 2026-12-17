"""Desktop OpenGL 4.3 offscreen: vertex occlusion, skin material bake and geometric proofs."""
import moderngl as gl
from PIL import Image
from geom import *
ctx=gl.create_standalone_context(backend='egl',require=430)
def teximage(tex):
 return Image.frombytes('RGBA',tex.size,tex.read(alignment=1))
def ao(p,f,n=None,res=1024,count=80,radius=27.):
 if n is None:n=norm(p,f)
 ctx.enable_only(gl.DEPTH_TEST)
 prog=ctx.program(vertex_shader="""#version 430
 uniform mat3 cam;in vec3 p;
 void main(){gl_Position=vec4(cam*p,1.);}
 """,fragment_shader="""#version 430
 void main(){}
 """)
 depth=ctx.depth_texture((res,res))
 depth.compare_func=''
 depth.filter=(gl.NEAREST,gl.NEAREST)
 fb=ctx.framebuffer(depth_attachment=depth)
 pb=ctx.buffer(p.astype('f4').tobytes());ib=ctx.buffer(f.astype('u4').tobytes())
 vao=ctx.vertex_array(prog,[(pb,'3f','p')],ib)
 comp=ctx.compute_shader("""#version 430
 layout(local_size_x = 128) in;
 layout(std430,binding=0) readonly buffer Mesh {vec4 point[];};
 layout(std430,binding=1) readonly buffer Norms {vec4 normal[];};
 layout(std430,binding=2) buffer Result {vec2 occ[];};
 uniform mat3 cam; uniform vec3 sun;uniform sampler2D shadow;
 uniform float radius;uniform float scale;uniform int len;
 void main(){
 int i=int(gl_GlobalInvocationID.x); if(i>=len)return;
 vec3 n=normal[i].xyz; float theta=max(dot(sun,n),0.);
 if(theta<.02)return;
 vec3 p=(cam*(point[i].xyz+n*.38))*.5+.5;
 float dz=(p.z-textureLod(shadow,p.xy,0.).r)*scale;
 occ[i]+=theta*vec2(1.,smoothstep(.1,1.,dz)*(1.-smoothstep(radius*.45,radius,dz)));
 }
 """)
 P=ctx.buffer(np.c_[p,np.ones(len(p))].astype('f4').tobytes());N=ctx.buffer(np.c_[n,np.zeros(len(p))].astype('f4').tobytes())
 O=ctx.buffer(np.zeros((len(p),2),'f4').tobytes())
 for k,b in enumerate((P,N,O)):b.bind_to_storage_buffer(k)
 comp['shadow']=0;comp['len']=len(p);comp['radius']=float(radius)
 size=340 if abs(p).max()>225 else 285
 comp['scale']=size*2.
 fb.use();depth.use(0)
 for i in range(count):
  y=(i+.5)*2/count-1;t=i*np.pi*(3-5**.5)
  s=np.array([np.cos(t)*np.sqrt(1-y*y),y,np.sin(t)*np.sqrt(1-y*y)])
  a=unit(np.cross([0,1,0],s));b=np.cross(s,a)
  cam=np.stack([a,b,-s],1).astype('f4')/size
  prog['cam'].write(cam.tobytes());comp['cam'].write(cam.tobytes());comp['sun'].value=tuple(s)
  fb.clear(depth=1);vao.render()
  comp.run(group_x=(len(p)+127)//128);ctx.memory_barrier()
 occ=np.frombuffer(O.read(),np.float32).reshape(-1,2)
 for obj in (P,N,O,pb,ib,vao,prog,comp,fb,depth):obj.release()
 return clamp(1-occ[:,1]/np.maximum(occ[:,0],1e-6))
def proof(file,p,f,c=None,n=None,w=720,h=800,half=126,yaw=0,pitch=0,center=(0,-16,-55),tex=None,uv=None,shadow=None):
 ctx.enable_only(gl.DEPTH_TEST)
 if n is None:n=norm(p,f)
 if c is None:c=np.ones_like(p)*np.array([.86,.74,.67])
 if shadow is None:shadow=np.ones(len(p))
 if uv is None:uv=p[:,:2]*0
 prog=ctx.program(vertex_shader="""#version 430
 in vec3 pos;in vec3 normal;in vec3 c;in vec2 uv;in float shadow;
 out vec3 N;out vec3 base;out vec2 coords;out float S;
 uniform mat3 cam; uniform vec3 centre;uniform vec3 projection;
 void main(){
 vec3 p=cam*(pos-centre);gl_Position=vec4(p*projection,1.);
 N=cam*normal;base=c;coords=uv;S=shadow;
 }
 """,fragment_shader="""#version 430
 in vec3 N;in vec3 base;in vec2 coords;in float S;
 uniform sampler2D surface;uniform bool useMap;
 out vec4 c;
 void main(){
 vec3 n=normalize(N);
 vec3 L=normalize(vec3(-.6,.75,.82));float nl=dot(n,L);
 vec3 color=useMap?texture(surface,coords).rgb:base;
 float gloss=pow(max(0.,dot(n,normalize(L+vec3(0,0,1)))),30.);
 c=vec4(color*sqrt((.48+max(0.,nl)*.62)*max(.03,S))+gloss*.049,1.);
 }
 """)
 from scipy.spatial.transform import Rotation
 M=Rotation.from_euler('yx',[yaw,pitch],degrees=True).as_matrix()
 prog['cam'].write(M.T.astype('f4').tobytes());prog['centre'].value=tuple(center)
 prog['projection'].value=(h/(w*half),-1/half,-1/500)
 prog['useMap'].value=bool(tex);prog['surface'].value=0
 if tex:tex.use(0)
 b=ctx.buffer(np.c_[p,n,c,uv,shadow].astype('f4').tobytes());idx=ctx.buffer(f.astype('u4').tobytes())
 va=ctx.vertex_array(prog,[(b,'3f 3f 3f 2f 1f','pos','normal','c','uv','shadow')],idx)
 out=ctx.texture((w,h),4);db=ctx.depth_renderbuffer((w,h));fb=ctx.framebuffer([out],db)
 fb.use();fb.clear(.115,.142,.157,1)
 va.render()
 teximage(out).save(file)
 for x in (prog,va,b,idx,db,out,fb):x.release()
if __name__=='__main__':
 print(ctx.info['GL_RENDERER'],ctx.info['GL_VERSION'])
 a=np.load('build/p0.npz');p=a['p'];f=a['f']
 ambient=ao(p,f,res=1792,count=128,radius=420)
 print('AO',np.percentile(ambient,[0,1,2,5,25,50,90,99]))
 np.save('build/ao.npy',ambient)
 for ang in [0,48,90]:proof('qa/clay%d.png'%ang,p,f,yaw=ang,shadow=ambient,w=622,h=740,half=132,center=(0,-15,-54))

