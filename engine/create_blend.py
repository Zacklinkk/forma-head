"""Create the native Blender project from the same coordinates as the browser."""
import sys,bpy,math
import numpy as np
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import scene_rig as R
import scene_materials as look
import scene_hair as hair
from scene_rig import arr,coords,M
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.name='FORMA  /  Portrait'
s.render.engine='CYCLES'
s.cycles.device='CPU'
s.cycles.samples=32
s.cycles.use_denoising=True
s.cycles.max_bounces=6
s.cycles.transparent_max_bounces=12
s.render.resolution_x=1080
s.render.resolution_y=1250
s.render.resolution_percentage=100
s.render.use_sequencer=False
s.render.fps=M['audio']['fps']
s.frame_start=1;s.frame_end=len(M['frames'])
s.sync_mode='AUDIO_SYNC'
s.unit_settings.system='METRIC';s.unit_settings.length_unit='MILLIMETERS'
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
C=[R.col(k) for k in ['00   Controls ｜ 参数','01   Surface ｜ 表皮','02   Clothing ｜ 服饰','03   Groom ｜ 毛发','04   Skeleton ｜ 颅骨','05   Cartilage ｜ 软骨与关节','06   Muscle ｜ 肌群','07   Orbit ｜ 眼部','08   Oral ｜ 口腔','09   Cervical ｜ 颈部','10   Spine ｜ 脊柱','11   Fat pads ｜ 软组织','12   Studio ｜ 影棚','13   Groom guides ｜ 引导线']]
for i,c in enumerate(C):
 c.color_tag='COLOR_0'+str([5,3,3,3,7,7,1,6,1,1,7,2,4,5][i])
ctrl,track,arm=R.init_rig(C[0])
R.prop(ctrl,'Pads',0,0,1,'肌肉视图显示九块估算软垫')
materials=look.materials()
def mesh(name,collection,P,F,mat,uv=None):
 d=bpy.data.meshes.new(name)
 d.vertices.add(len(P))
 d.vertices.foreach_set('co',np.ascontiguousarray(P,'f4').ravel())
 d.loops.add(F.size);d.loops.foreach_set('vertex_index',np.ascontiguousarray(F,'i4').ravel())
 d.polygons.add(F.size//3)
 d.polygons.foreach_set('loop_start',np.arange(0,F.size,3,dtype='i4'))
 d.polygons.foreach_set('use_smooth',np.ones(F.size//3,dtype='?'))
 d.update(calc_edges=True)
 if uv is not None:
  d.uv_layers.new(name='Dermis').data.foreach_set('uv',np.ascontiguousarray(uv,'f4').ravel())
 d.materials.append(materials[mat])
 return R.new(name,d,collection)
def paint(o,key,rgb,linear=False):
 n=len(o.data.vertices)
 col=np.ones((n,4),'f4')
 col[:,:3]=np.clip(rgb,0,1)
 if not linear:col[:,:3]=((col[:,:3]+.055)/1.055)**2.4
 o.data.color_attributes.new(name=key,type='FLOAT_COLOR',domain='POINT').data.foreach_set('color',col.ravel())
def partstyle(k):
 if k<22 or 158<=k<=165:return (10 if k>=159 else 4),'bone','atlas',(.93,.826,.687)
 if 22<=k<=30 or 166<=k<=170 or 231<=k<=237:return 5,'cartilage','atlas',(.593,.796,.795)
 if 31<=k<=58:return 8,'tooth',None,(.979,.941,.86)
 if 59<=k<=61:return 8,'mucosa','mouth',(.671,.238,.226) if k!=61 else (.664,.254,.236)
 if k>=250:return 11,'muscle','pad',(.97,.702,.335)
 return (7 if 136<=k<=153 else 9 if k>=171 else 6),'muscle','muscle',(.765,.242,.194)
for rig in M['rigs']:
 print('Binding',rig['kind'],flush=True)
 P=coords(arr(rig['p']));F=arr(rig['f']).reshape(-1,3)
 ao=arr(rig['ao']).astype('f4')[:,None]/255.
 if rig['kind']=='skin':
  o=mesh('Face • 表皮',C[1],P,F,'skin',arr(rig['loopUV']))
  paint(o,'Contact',.64+.36*ao,True)
  R.bind(o,rig,slice(None),P);R.layer(o,'external');continue
 for item in rig['parts']:
  i=item['vs'];sl=slice(i,item['ve']);k=item['id']
  j,mat,layer,rgb=partstyle(k)
  o=mesh('%03d · %s'%(k,item['name']),C[j],P[sl],F[item['fs']:item['fe']]-i,mat)
  o['AtlasID']=k;o['Region']=item['group']
  o['Source']='Z-Anatomy / BodyParts3D, fitted' if k<250 else 'Procedural soft pad estimate'
  color=np.array(rgb)[None,:]*(.7+.3*ao[sl])
  if mat=='muscle' and k<250:
   u=arr(rig['tendon'])[sl].astype('f4')[:,None]/255.
   color=(1-u)*color+u*np.array([[.901,.787,.654]])
  paint(o,'Tissue',color)
  R.bind(o,rig,sl,P[sl])
  if layer=='pad':
   for key in ('hide_render','hide_viewport'):R.drive(o,key,'a!=1 or s==0',{'a':'Layer','s':'Pads'})
  elif layer:R.layer(o,layer)
def eye(name):
 # Globe with a polar brown iris, limbus and scleral gradient. Poles share one vertex.
 L=180;N=160
 t=np.arange(N)*math.tau/N
 u=np.r_[np.linspace(.001,.585,94),np.linspace(.59,math.pi-.01,L-94)]
 phi=np.broadcast_to(u[:,None],(L,N)).flatten();theta=np.tile(t,L)
 r=np.sin(phi);v=np.cos(phi)
 P=np.c_[r*np.cos(theta),-v,r*np.sin(theta)]
 P=np.r_[P,[[0,-1,0],[0,1,0]]]
 I=np.arange(L*N).reshape(L,N)
 a=I[:-1].ravel();b=np.roll(I[:-1],-1,axis=1).ravel()
 F=np.r_[np.c_[a,a+N,b],np.c_[b,a+N,b+N],np.c_[np.full(N,L*N),I[0],np.roll(I[0],-1)],np.c_[np.full(N,L*N+1),np.roll(I[-1],-1),I[-1]]]
 o=mesh(name,C[7],P,F,'eye')
 d=np.where(v>0,2.12*r,3.)
 hue=.58+.16*np.cos(68*theta+.53*np.sin(7*d))+.13*np.sin(147*theta+1.8*d)+.16*np.cos(23*theta-d*4)+.04*np.cos(60*d)
 lim=np.clip((1.-d)*7.,0,1)*np.clip((d-.433)*12.,0,1)
 dark=np.array([.054,.031,.023])[None,:]+(lim*hue)[:,None]*np.array([.347,.227,.145])
 white=np.array([.832,.791,.775])[None,:]*(.7+.3*np.clip(v,0,1)[:,None])
 w=np.clip((d-.959)*14.,0,1)[:,None]
 paint(o,'Pigment',np.r_[dark*(1-w)+white*w,[[.04,.025,.02],[.66,.63,.62]]])
 R.parent_to_head(o);R.place(o,name,True);R.layer(o,'ocular')
eye('Eye.R');eye('Eye.L')
for e in M['extra']:
 name=e['name']
 P=coords(arr(e['p']));F=arr(e['f']).reshape(-1,3)
 j=8 if name=='Lining' else 7 if name=='Conjunctiva' else 3 if name in ('Lashes','Brows') else 2
 m={'Brows':'brows','Lashes':'lashes','Lining':'mucosa','Conjunctiva':'mucosa'}.get(name,name)
 o=mesh(name,C[j],P,F,m)
 if name=='Shirt':R.bind(o,e,slice(None),P)
 elif name in ('Lashes','Brows','Lining','Conjunctiva'):
  if name=='Conjunctiva':paint(o,'Tissue',(.542,.281,.237))
  if name=='Lining':paint(o,'Tissue',(.38,.10,.10))
  R.bind(o,e,slice(None),P);R.layer(o,'external')
 else:
  if e.get('shapes'):R.assign_shapes(o,P,hair.decode(e['shapes']))
  R.parent_to_head(o);R.place(o,'Wireframe');R.layer(o,'specs')
cap=M['cap']
o=mesh('Roots • 发根',C[3],coords(arr(cap['p'])),arr(cap['f']).reshape(-1,3),'root')
R.assign_shapes(o,coords(arr(cap['p'])),hair.decode(cap['shapes']))
R.parent_to_head(o);R.layer(o,'hair')
hair.groom(C[3],C[13],materials['hair'])
look.lights(C[12])
s.camera=look.camera(C[12],'01  Portrait')
for i,angle in enumerate((35,-35,90,-90,180)):
 look.camera(C[12],f'0{i+2}  Turntable {angle}°',angle)
audio=M['audio']
seq=s.sequence_editor_create()
strip=seq.sequences.new_sound('LibInfer • Qwen 3.5 Omni • Andre',str(R.ROOT/'src/assets'/audio['file']),1,audio['start'])
if hasattr(strip.sound,'pack'):strip.sound.pack()
else:bpy.ops.file.pack_all()
if strip.sound.packed_file:strip.sound.filepath='//'+audio['file']
else:raise RuntimeError('Speech was not packed')
for cue in audio['cues']:
 s.timeline_markers.new(cue['char']+' · '+cue['py'],frame=audio['start']+int(np.rint(s.render.fps*cue['start'])))
s.frame_set(1)
bpy.context.view_layer.objects.active=ctrl;ctrl.select_set(True)
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':
  q=a.spaces.active;q.region_3d.view_perspective='CAMERA';q.region_3d.view_camera_zoom=9.
  q.clip_start=.001;q.clip_end=70.;q.overlay.show_overlays=False
  q.shading.type='SOLID';q.shading.color_type='MATERIAL';q.shading.show_cavity=True
 elif a.type=='PROPERTIES':a.spaces.active.context='OBJECT'
guide="""FORMA   /   数字面部工作室
打开文件后按空格播放内置普通话示例，按 F12 渲染当前帧。为实时预览建议选择实体模式。
在 00 Controls 中选择 01 · FORMA controls，打开对象属性下方的自定义属性。
Layer 设为 0 查看皮肤，1 查看肌肉，2 查看骨和软骨。Pads 为 1 时显示软组织估算层。
Performance 是示范动画权重。手动摆姿时设为 0 并暂停播放，调整 jaw、blinkL、blinkR 等属性。
Output_ 开头的项目由驱动器自动计算。参数叠加时建议一次只调整一两项，避免自交。
形态采用网页精修版的有效变形值。Bias 控制左右差，人物左侧加上这个值，右侧减去。\nHair 和 Glasses 为开关。发束和引导线为原生曲线。13 Groom guides 中的头皮网格同时驱动造型和示范动作。示范发丝惯性来自网页的 192 个区域，重新给头部关键帧时需另行模拟。\n眉毛有六段位置及厚度控制。上、下睫毛跟随眼睑。喉结可调高度、宽度和软组织厚度，swallow 演示吞咽。
摄像机在 12 Studio。使用小键盘 0 在自由观察与摄影机间切换。
场景使用米制，软组织厚度与内部器官为参考图谱和建模估计，不代表照片人物的真实解剖。
工程包含默认偏分发型。网页里的其他剪裁可另存静态 GLB。灯光、材质、形态、颈部变形和口型修正与实时版有差异。面部调节用于造型研究，不应用于医疗决策。
Credits and licenses in NOTICE below.
"""
bpy.data.texts.new('00 ｜ 使用说明.txt').write(guide+'\n'+audio['text']+'\n\n'+'\n'.join(k+'   '+v for k,v in R.names.items()))
for f in (R.ROOT/'src/assets').glob('*.txt'):
 bpy.data.texts.new(f.name).write(f.read_text())
bpy.context.preferences.filepaths.save_version=0
bpy.context.view_layer.update()
dest=R.ROOT/'deliver/Forma.blend';dest.parent.mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True,relative_remap=False)
print('SAVED',dest,len(bpy.data.objects),len(bpy.data.shape_keys),flush=True)

