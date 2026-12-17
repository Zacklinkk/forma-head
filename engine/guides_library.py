"""Make the complete static web guide sets available as editable Blender hair curves."""
from pathlib import Path
import bpy, numpy as np, math,json,os
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
base=root/'build/native'
book=json.loads((base/'data.json').read_text())
def a(k,typ='f4'):return np.fromfile(base/k,typ)
def xyz(v):
 p=np.asarray(v).reshape(-1,3)
 return (np.column_stack([p[:,0],-p[:,2],p[:,1]])*.001).astype('f4')
def obj(col,name,data):
 o=bpy.data.objects.new(name,data);col.objects.link(o)
 return o
def collection(name):
 return bpy.data.collections.new(name)
def material(title,color):
 m=bpy.data.materials.new(title)
 m.diffuse_color=(*color,1.)
 m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*color,1.)
 p.inputs['Roughness'].default_value=.64
 p.inputs['Specular IOR Level'].default_value=.24
 return m
def mesh(target,name,points,indices,m):
 p=xyz(points)
 f=indices.reshape(-1,3)
 d=bpy.data.meshes.new(name)
 d.vertices.add(len(p));d.vertices.foreach_set('co',p.ravel())
 d.loops.add(f.size);d.loops.foreach_set('vertex_index',f.astype('i4').ravel())
 d.polygons.add(len(f));d.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype='i4'))
 d.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool));d.update(calc_edges=True)
 d.materials.append(m)
 return obj(target,name,d)
def grad():
 mat=material('Flow | 青根至橙梢',(.08,.48,.59))
 t=mat.node_tree
 b=t.nodes['Principled BSDF']
 b.inputs['Roughness'].default_value=.64
 h=t.nodes.new('ShaderNodeHairInfo');h.location=(-710,120)
 r=t.nodes.new('ShaderNodeValToRGB');r.location=(-473,126)
 col=r.color_ramp
 col.elements[0].color=(.005,.084,.179,1.)
 col.elements[1].color=(.984,.243,.01,1.)
 col.elements.new(.29).color=(.003,.355,.437,1.)
 col.elements.new(.54).color=(.01,.517,.382,1.)
 col.elements.new(.76).color=(.986,.616,.082,1.)
 t.links.new(h.outputs['Intercept'],r.inputs[0])
 pigment=t.nodes.new('ShaderNodeEmission');pigment.location=(-127,152)
 t.links.new(r.outputs[0],pigment.inputs[0]);pigment.inputs[1].default_value=.80
 t.links.new(pigment.outputs[0],t.nodes['Material Output'].inputs[0]);t.nodes.remove(b)
 return mat
def eye(col,anchor,side):
 x,h,z,rx,ry,rz,iris=anchor
 v=np.linspace(0,math.pi,93)
 u=math.tau*np.arange(100)/100
 X=np.outer(np.sin(v),np.cos(u));Y=np.outer(np.sin(v),np.sin(u));Z=np.broadcast_to(np.cos(v)[:,None],X.shape)
 p=np.column_stack((rx*X.ravel()+x,ry*Y.ravel()+h,rz*Z.ravel()+z))
 i=np.arange(X.size).reshape(X.shape)[:-1];j=np.roll(i,-1,axis=1)
 f=np.stack([np.stack((i,i+100,j),-1),np.stack((i+100,j+100,j),-1)],axis=-2).reshape(-1,3)
 o=mesh(col,'Eye.'+side,p,f,white)
 o.data.materials.append(accent);o.data.materials.append(pupil)
 size=np.mean(Z.ravel()[f],axis=1)
 indices=(size>math.cos(.456*iris)).astype('i4')+(size>math.cos(.216*iris)).astype('i4')
 o.data.polygons.foreach_set('material_index',indices)
def make_model(j):
 c=collection(('A   精修','B   女性')[j]+'   /   Surface')
 head=mesh(c,'Scalp   /   表面 '+str(j+1),a(str(j)+'.skin'),a('skin.f','i4'),skin)
 uv=head.data.uv_layers.new(name='Face UV')
 uv.data.foreach_set('uv',a('uv.f'))
 head.data.update()
 head.data.use_mirror_x=False
 head['Unit']='one metre, UV attached to the fitted skin'
 mesh(c,'Brows',a(str(j)+'.brows'),a('brows.f','i4'),accent)
 mesh(c,'Shirt',a(str(j)+'.shirt'),a('shirt.f','i4'),cloth)
 for k,vec in enumerate(book['heads'][j]):eye(c,vec,'RL'[k])
 for ob in c.objects:ob.hide_select=True
 return c,head
def modifier():
 tree=bpy.data.node_groups.new('Groom | 查看毛流','GeometryNodeTree')
 def socket(label,t='NodeSocketGeometry',direction='INPUT',settings=None,description=''):
  s=tree.interface.new_socket(name=label,in_out=direction,socket_type=t)
  s.description=description
  if settings is not None:s.min_value,s.max_value,s.default_value=settings
  return s
 socket('原始曲线')
 amount=socket('显示比例','NodeSocketFloat',settings=(.001,1.,.12),description='设为 1 显示全部引导线。抽样显示不删除底层曲线。')
 amount.subtype='FACTOR'
 width=socket('线条粗细','NodeSocketFloat',settings=(.05,4.,1.))
 area=socket('分区','NodeSocketInt',settings=(0,3,0),description='0 全部，1 前额与顶部，2 两侧，3 后脑')
 socket('引导线',direction='OUTPUT')
 def node(kind,x,y):
  v=tree.nodes.new(kind);v.location=(x,y);return v
 def link(out,into):tree.links.new(out,into)
 origin=node('NodeGroupInput',-886,200);output=node('NodeGroupOutput',596,247)
 def lookup(k,y):
  z=node('GeometryNodeInputNamedAttribute',-895,y)
  z.data_type='FLOAT';z.inputs['Name'].default_value=k
  return z.outputs['Attribute']
 def op(code,x,y,u,v):
  z=node('ShaderNodeMath',x,y);z.operation=code
  link(u,z.inputs[0])
  if isinstance(v,float):z.inputs[1].default_value=v
  else:link(v,z.inputs[1])
  if code=='COMPARE':z.inputs[2].default_value=.1
  return z.outputs[0]
 weight=lookup('strand_sample',-144);region=lookup('root_zone',-390)
 omit=op('GREATER_THAN',-600,-75,weight,origin.outputs['显示比例'])
 zone=op('GREATER_THAN',-600,-270,origin.outputs['分区'],.5)
 match=op('COMPARE',-600,-490,region,origin.outputs['分区'])
 other=op('GREATER_THAN',-350,-296,zone,match)
 remove=op('MAXIMUM',-134,-136,omit,other)
 erase=node('GeometryNodeDeleteGeometry',99,230);erase.domain='CURVE'
 link(origin.outputs[0],erase.inputs[0]);link(remove,erase.inputs['Selection'])
 radius=node('GeometryNodeInputRadius',-375,28)
 mul=op('MULTIPLY',87,-45,radius.outputs[0],origin.outputs['线条粗细'])
 sweep=node('GeometryNodeSetCurveRadius',333,240)
 link(erase.outputs[0],sweep.inputs[0]);link(mul,sweep.inputs['Radius']);link(sweep.outputs[0],output.inputs[0])
 return tree,amount.identifier,width.identifier,area.identifier

def guides(s,spec,seq):
 key=str(spec['id'])
 stems,ip,sector,faces,groups=a(key+'.flags','i4').reshape(-1,5).T
 width=a(key+'.width')
 p=a(key+'.points').reshape(-1,3)
 assert stems.sum()==len(p) and len(stems)==spec['count']
 name='%02d · %s'%(seq,spec['title'])
 curves=bpy.data.hair_curves.new(name)
 curves.add_curves(stems.tolist())
 curves.attributes['position'].data.foreach_set('vector',xyz(p).ravel())
 o=obj(s.collection,name+' ｜ Guide curves',curves)
 h=spec['head']
 s.collection.children.link(heads[h][0])
 curves.surface=heads[h][1]
 curves.surface_uv_map='Face UV'
 def attr(label,typ,domain,v,field='value',dtype='f4'):
  z=curves.attributes.get(label) or curves.attributes.new(label,typ,domain)
  z.data.foreach_set(field,np.ascontiguousarray(v,dtype=dtype).ravel())
 attr('surface_uv_coordinate','FLOAT2','CURVE',a(key+'.rootUV'),'vector')
 attr('triangle_index','INT','CURVE',faces,dtype='i4')
 attr('cluster_index','INT','CURVE',groups,dtype='i4')
 attr('root_zone','INT','CURVE',sector,dtype='i4')
 attr('tie_index','INT','CURVE',ip,dtype='i4')
 attr('rest_width_mm','FLOAT','CURVE',width)
 rng=np.random.default_rng(721+spec['id'])
 attr('strand_sample','FLOAT','CURVE',rng.random(len(stems)))
 ids=np.repeat(np.arange(len(stems)),stems)
 base=np.cumsum(stems)-stems
 distance=np.arange(len(p))-base[ids]
 t=distance/(stems[ids]-1.)
 radius=(.00034 if spec['kind']==1 else .000368)*(.96-.47*t**4)
 attr('radius','FLOAT','POINT',radius)
 attr('flow','FLOAT','POINT',t)
 attr('anchor','BOOLEAN','POINT',(distance==0)|((ip[ids]!=0)&(distance==ip[ids])),dtype=bool)
 curves.materials.append(flow)
 mod=o.modifiers.new('Display • 抽样与分区','NODES');mod.node_group=layout[0]
 # Each scene contains the full unfiltered native data. This is just a
 # non-destructive viewport filter and can be disabled with a single click.
 count=[1020,2870,1170,1040,925,990][spec['kind']]
 mod[layout[1]]=count/len(stems);mod[layout[2]]=1.;mod[layout[3]]=0
 o['Preset']=key
 o['Guide count']=len(stems)
 o['Guide points']=len(p)
 o['Coordinate unit']='metre'
 o['Attachment']='surface_uv_coordinate · Face UV'
 o['Guide origin']='青色为发根，橙色为发梢。显示比例 1 查看整套曲线。'
 o['Tie points']=int((ip>0).sum())
 o['Initial sample']=float(mod[layout[1]])
 o.update_tag()
 return o
def light(col,name,pos,energy,size,color):
 d=bpy.data.lights.new(name,'AREA');d.energy=energy*.405;d.color=color;d.shape='DISK';d.size=size
 ob=obj(col,name,d);ob.location=pos;ob.rotation_euler=(Vector((0.,.085,-.025))-ob.location).to_track_quat('-Z','Y').to_euler()
 ob.hide_select=True;d.use_shadow=True
def studio():
 c=collection('C    Softboxes')
 light(c,'Key',(-.31,-.5,.48),6.2,.50,(1.,.942,.91))
 light(c,'Fill',(.41,-.33,.12),2.55,.43,(.89,.93,1.))
 light(c,'Top rim',(.13,.37,.46),5.32,.45,(.851,.932,1.))
 light(c,'Rear',(-.26,.37,.032),2.63,.38,(.85,.94,1.))
 w=bpy.data.worlds.new('Soft white');w.use_nodes=True
 t=w.node_tree;bg=t.nodes['Background'];bg.inputs[0].default_value=(.744,.81,.96,1.);bg.inputs[1].default_value=.43
 path=t.nodes.new('ShaderNodeLightPath')
 panel=t.nodes.new('ShaderNodeBackground');panel.inputs[0].default_value=(.718,.784,.895,1.);panel.inputs[1].default_value=1.
 mix=t.nodes.new('ShaderNodeMixShader')
 t.links.new(path.outputs[0],mix.inputs[0]);t.links.new(bg.outputs[0],mix.inputs[1]);t.links.new(panel.outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],t.nodes['World Output'].inputs[0])
 return c,w
def camera(s,name,spec,angle,tilt):
 d=bpy.data.cameras.new(name)
 d.type='ORTHO';d.clip_start=.01;d.clip_end=3.;d.display_size=.05
 kind=spec['kind']
 top=tilt>40
 if top:
  center=Vector((0.,.081,.023));d.ortho_scale=.265
 elif kind in (0,1,2):center=Vector((0.,.081,-.017));d.ortho_scale=.329
 elif kind in (3,5):center=Vector((0.,.112,-.094));d.ortho_scale=.525
 else:center=Vector((0.,.124,-.037));d.ortho_scale=.441
 a,b=math.radians(angle),math.radians(tilt)
 eye=obj(s.collection,name,d);eye.location=center+Vector((math.sin(a)*math.cos(b),-math.cos(a)*math.cos(b),math.sin(b)))*1.28
 eye.rotation_euler=(center-eye.location).to_track_quat('-Z','Y').to_euler()
 eye.hide_select=True
 return eye
def setup(s,spec,seq):
 s.name='%02d   %s'%(seq,spec['title'])
 s.collection.children.link(lamps);s.world=env
 s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=18;s.cycles.max_bounces=3;s.cycles.use_denoising=True
 s.render.resolution_x=840;s.render.resolution_y=930;s.render.resolution_percentage=100
 s.render.image_settings.file_format='PNG';s.render.film_transparent=False
 s.view_settings.view_transform='Standard'
 s.unit_settings.system='METRIC';s.unit_settings.length_unit='MILLIMETERS'
 s.display.shading.color_type='MATERIAL'
 guide=guides(s,spec,seq)
 s['Preset id']=spec['id']
 s['Base']='女性' if spec['head'] else '精修'
 angles=[-43,64,0,47,-21,36,0,-38,73,99,148,-121,32,-37,49,-29,36,61]
 pitch=[7,19,0,14,20,8,67,3,6,3,5,10,22,26,11,3,0,3]
 k=spec['id']
 s.camera=camera(s,'A   检查视角',spec,angles[k] if k<len(angles) else 36,pitch[k] if k<len(pitch) else 7)
 for title,angle,tilt in [('Front',0,0),('Side',90,0),('Back',180,0),('Crown',0,71)]:camera(s,title,spec,angle,tilt)
 bpy.context.window.scene=s
 for o in s.objects:
  if o.type in ('CAMERA','LIGHT'):o.hide_set(True)
 guide.select_set(True)
 bpy.context.view_layer.objects.active=guide
 bpy.context.view_layer.update()
 print('Scene',s.name,len(guide.data.curves),len(guide.data.points),flush=True)
 return guide
def save():
 global skin,white,accent,pupil,cloth,flow,heads,lamps,env,layout
 bpy.ops.wm.read_factory_settings(use_empty=True)
 skin=material('Clay',(.373,.35,.338))
 white=material('Globe',(.536,.55,.57))
 accent=material('Graphite',(.157,.181,.217))
 pupil=material('Pupil',(.038,.054,.086))
 cloth=material('Jersey',(.171,.223,.321))
 flow=grad()
 heads=[make_model(j)for j in [0,1]]
 lamps,env=studio()
 layout=modifier()
 first=bpy.context.scene
 order=book['order']
 for seq,k in enumerate(order,1):
  s=first if seq==1 else bpy.data.scenes.new('Model')
  setup(s,next(d for d in book['grooms'] if d['id']==k),seq)
  if os.getenv('SINGLE'):break
 bpy.context.window.scene=first
 for screen in bpy.data.screens:
  for area in screen.areas:
   if area.type=='VIEW_3D':
    space=area.spaces.active
    space.shading.color_type='MATERIAL'
    space.region_3d.view_distance=.427
    space.region_3d.view_location=(0.,.075,-.019)
    space.region_3d.view_perspective='CAMERA'
    space.overlay.show_overlays=False
    space.clip_start=.001
   if area.type=='PROPERTIES':
    try:area.spaces.active.context='MODIFIER'
    except TypeError:pass
 note=bpy.data.texts.new('00   操作说明')
 note.write('''FORMA     /     毛流检查     •     Blender 4.3

右上方场景菜单切换不同发型。每个场景保留该款的完整原生曲线，附着在当前底模的 Face UV 上。
选中 Guide curves。修改器的「显示比例」设为 1 可显示全部曲线，关闭修改器也可查看全部原始曲线。
分区 0 为全部，1 为前额与头顶，2 为两侧，3 为后脑。分区按每条发束的空间位置估计。
F12 或渲染预览显示发根到发梢的渐变。青色是发根，橙色是发梢。默认实色视图只显示统一线色。
在曲线编辑或雕刻模式下可调整发束。不同场景共享两套参考头型，请在副本里改动参考表面。
这是静止的引导线检查文件。头部骨架与说话示范见 Forma-v7.3.blend。动态发型和局部梳发见 HTML 编辑器。
''')
 bpy.context.preferences.filepaths.save_version=0
 dest=root/'deliver'/(os.getenv('BOOK','Forma-发束检查.blend') if not os.getenv('SINGLE')else 'Forma-单场景检验.blend')
 bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
if __name__=='__main__':save()
