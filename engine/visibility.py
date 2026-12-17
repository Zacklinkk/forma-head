"""Depth-tested occlusion from the actual lip, tooth, gum, tongue and oral lining meshes.
Off-screen orthographic projections, fixed crop. Count visible geometric area, not colour.
"""
from native import ctx,gl
from geom import *
import sys
def check(folder,angles=[0.,35.]):
 path=Path('build')/folder
 sample=json.loads((path/'frames.json').read_text())
 frames=sample['info'];idx=np.fromfile(path/'indices.bin','u4');labels=np.fromfile(path/'labels.bin','u1')
 points=np.memmap(path/'frames.raw',dtype='f4',mode='r').reshape(len(frames),len(labels),3)
 # 0.2 model-mm sampling pitch. Culling matches the web renderer for skin and teeth.
 n=5;size=(72*n,46*n)
 prog=ctx.program(vertex_shader="""#version 430
 in vec3 p;in float label;uniform vec2 cs;flat out float id;
 void main(){
  vec3 u=p-vec3(0.,-75.,16.);
  float x=dot(vec2(cs.x,-cs.y),u.xz);
  float z=dot(cs.yx,u.xz);
  gl_Position=vec4(x/36.,u.y/23.,-z/130.,1.);
  id=label;
 }""",fragment_shader="""#version 430
 flat in float id;out float mask;
 void main(){if(!gl_FrontFacing&&id!=2.)discard;mask=id/255.;}""")
 col=ctx.texture(size,1,dtype='f1');z=ctx.depth_texture(size)
 fb=ctx.framebuffer(color_attachments=[col],depth_attachment=z);fb.use();ctx.enable_only(gl.DEPTH_TEST)
 pb=ctx.buffer(points[0].tobytes());lb=ctx.buffer(labels.astype('f4').tobytes());ib=ctx.buffer(idx.tobytes())
 vao=ctx.vertex_array(prog,[(pb,'3f','p'),(lb,'1f','label')],ib)
 samples=[]
 for ang in angles:
  prog['cs'].value=(np.cos(np.deg2rad(ang)),np.sin(np.deg2rad(ang)))
  rows=[]
  for j,p in enumerate(points):
   fb.clear(0.,0.,0.,1.,depth=1.)
   pb.write(p);vao.render(gl.TRIANGLES)
   image=np.frombuffer(col.read(alignment=1),dtype='u1').reshape(size[::-1])
   area=np.bincount(image.ravel(),minlength=64)/n**2
   teeth=area[31:59].sum()
   upper=area[31:45].sum()
   opening=(image>1).sum()/n**2
   height=np.percentile((image>1).sum(0),99)/n
   white=np.percentile(((image>=31)&(image<=58)).sum(0),99)/n
   rows.append([teeth,upper,opening,height,white])
  m=np.array(rows);t,u,s,h,w=m.T
  closed=np.array([e['closure']>.94 for e in frames])
  active=np.array([e['cue']>=0 for e in frames])
  jaw=np.array([e['jaw']for e in frames])
  d=np.array([e['id']for e in frames]);hz=sample['fps']
  def powers(x):return np.round([x.mean(),*np.percentile(x,[50,90,99,100])],3).tolist()
  report=dict(angle=ang,total=len(t),frames=int(active.sum()),dental=powers(t[active]),upper=powers(u[active]),opening=powers(s[active]),height=powers(h[active]),dentalHeight=powers(w[active]),totalVisibleFraction=round(float(t[active].sum()/max(1.,s[active].sum())),4),closureTeeth=powers(t[closed]) if closed.any()else None,closureGap=powers(h[closed])if closed.any()else None,meanJawAccel=float(abs(np.diff(jaw,2)).mean()*hz**2),meanToothChange=float(abs(np.diff(t)).mean()))
  print(folder,report,flush=True)
  for key in sorted(set(d)):
   k=np.where(d==key)[0];j=k[np.argmax(t[k])]
   print('peak',key,frames[j]['t'],frames[j]['py'],np.round(m[j],2))
  samples.append(dict(stats=report,samples=m.round(3).tolist()))
 writejson(path/'counts.json',samples)
 export=dict(geometry='orthographic',units='nominal model mm; projected geometric areas in mm²',summary=['mean','median','p90','p99','max'],fps=hz,lines=sorted(set(d)),all=[v['stats']for v in samples])
 writejson(Path('qa')/(folder+'-speech.json'),export)
if __name__=='__main__':check(sys.argv[1])

