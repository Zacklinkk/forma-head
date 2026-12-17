import bpy, numpy as np, math
import scene_rig as r
def color(c):
 return tuple(((max(0.,v)+.055)/1.055)**2.4 for v in c)+(1.,)
def new(name,rgb,rough=.51,metal=0.):
 mat=bpy.data.materials.new(name)
 mat.diffuse_color=color(rgb);mat.use_nodes=True
 b=mat.node_tree.nodes.get('Principled BSDF');b.location=(200,70)
 b.inputs['Base Color'].default_value=mat.diffuse_color
 b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
 mat.node_tree.nodes.get('Material Output').location=(530,70)
 return mat,b
def attach(mat,bsdf,name,attribute=False):
 t=mat.node_tree
 n=t.nodes.new('ShaderNodeVertexColor' if not attribute else 'ShaderNodeAttribute')
 if attribute:n.attribute_name=name
 else:n.layer_name=name
 n.location=(-105,140)
 t.links.new(n.outputs['Color'],bsdf.inputs['Base Color'])
 return n
def bump(mat,b,scale,distance,power):
 t=mat.node_tree;n=t.nodes.new('ShaderNodeTexNoise');n.location=(-440,-160);n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=3.3
 n.inputs['Roughness'].default_value=.61
 coords=t.nodes.new('ShaderNodeTexCoord');coords.location=(-680,-110)
 t.links.new(coords.outputs['Object'],n.inputs['Vector'])
 z=t.nodes.new('ShaderNodeBump');z.location=(-125,-231)
 z.inputs['Strength'].default_value=power;z.inputs['Distance'].default_value=distance
 t.links.new(n.outputs['Fac'],z.inputs['Height']);t.links.new(z.outputs['Normal'],b.inputs['Normal'])
def materials():
 m={}
 mat,b=new('Skin • 多通道肌肤',(.945,.745,.643),.471)
 t=mat.node_tree;im=t.nodes.new('ShaderNodeTexImage');im.location=(-736,362)
 im.image=bpy.data.images.load(str(r.ROOT/'build/complexion.webp'));im.image.pack()
 im.image.filepath='//complexion.webp'
 im.interpolation='Cubic'
 ao=t.nodes.new('ShaderNodeVertexColor');ao.layer_name='Contact';ao.location=(-644,153)
 mix=t.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.location=(-159,230);mix.inputs[0].default_value=.71
 alt=t.nodes.new('ShaderNodeTexImage');alt.location=(-1040,628)
 alt.image=bpy.data.images.load(str(r.ROOT/'build/complexion-alt.webp'));alt.image.pack()
 alt.image.filepath='//complexion-alt.webp';alt.interpolation='Cubic'
 typeMix=t.nodes.new('ShaderNodeMixRGB');typeMix.location=(-380,474)
 t.links.new(im.outputs[0],typeMix.inputs[1]);t.links.new(alt.outputs[0],typeMix.inputs[2])
 r.one(typeMix.inputs[0],'default_value','feminine')
 t.links.new(typeMix.outputs[0],mix.inputs[1]);t.links.new(ao.outputs['Color'],mix.inputs[2])
 t.links.new(mix.outputs[0],b.inputs['Base Color'])
 b.inputs['Subsurface Weight'].default_value=.195
 b.inputs['Subsurface Radius'].default_value=(1.,.42,.21)
 b.inputs['Subsurface Scale'].default_value=.00124
 b.inputs['Specular IOR Level'].default_value=.342
 b.inputs['IOR'].default_value=1.41
 bump(mat,b,2090,.000082,.17);m['skin']=mat
 mat,b=new('Eye • 虹膜与巩膜',(.793,.764,.755),.185)
 attach(mat,b,'Pigment')
 b.inputs['IOR'].default_value=1.379
 b.inputs['Coat Weight'].default_value=.36
 b.inputs['Coat Roughness'].default_value=.078
 b.inputs['Specular IOR Level'].default_value=.35
 m['eye']=mat
 mat,b=new('Hair • 深棕色发干',(.105,.076,.062),.442)
 t=mat.node_tree;t.nodes.remove(b)
 h=t.nodes.new('ShaderNodeBsdfHairPrincipled')
 h.location=(70,110);h.parametrization='MELANIN'
 h.inputs['Melanin'].default_value=.947
 h.inputs['Melanin Redness'].default_value=.081
 h.inputs['Roughness'].default_value=.376;h.inputs['Radial Roughness'].default_value=.42
 h.inputs['Random Color'].default_value=.062;h.inputs['Random Roughness'].default_value=.135
 t.links.new(h.outputs[0],t.nodes.get('Material Output').inputs[0]);m['hair']=mat
 m['root']=new('Undercoat • 发根',(.113,.081,.061),.682)[0]
 m['brows']=new('Eyebrows • 眉毛',(.178,.124,.102),.62)[0]
 m['lashes']=new('Eyelashes • 睫毛',(.126,.085,.063),.58)[0]
 for label,c,k,d in [('Titanium rim',(.19,.154,.135),.242,.86),('Temple',(.116,.082,.056),.33,.16),('Hinge',(.392,.395,.405),.228,.918),('Bridge pads',(.793,.697,.672),.378,.047)]:
  m[label]=new(label,c,k,d)[0]
 mat,b=new('Anti-reflection glass • 镜片',(.93,.99,1.),.068)
 t=mat.node_tree;o=t.nodes.get('Material Output');b.location=(-340,0)
 b.inputs['Specular IOR Level'].default_value=.7
 b.inputs['Base Color'].default_value=(.073,.135,.21,1.)
 trans=t.nodes.new('ShaderNodeBsdfTransparent');trans.location=(-350,260)
 mix=t.nodes.new('ShaderNodeMixShader');mix.location=(170,130);mix.inputs[0].default_value=.048
 t.links.new(trans.outputs[0],mix.inputs[1]);t.links.new(b.outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],o.inputs[0])
 m['Lens']=mat
 mat,b=new('Cotton • 白色精梳棉',(.908,.912,.93),.82)
 bump(mat,b,1424,.00011,.31)
 b.inputs['Sheen Weight'].default_value=.26
 m['Shirt']=mat
 for label,c,v in [('bone',(.935,.827,.696),.49),('tooth',(.968,.944,.88),.268),('mucosa',(.692,.301,.265),.375),('cartilage',(.52,.828,.825),.366),('muscle',(.784,.277,.231),.53)]:
  mat,b=new('Atlas • '+label,c,v);attach(mat,b,'Tissue')
  if label=='bone':bump(mat,b,670,.00017,.25)
  if label=='muscle':bump(mat,b,820,.00018,.323)
  m[label]=mat
 return m
def lights(C):
 target=r.loc((0,-18,-38))
 def softbox(name,xyz,size,power,color):
  d=bpy.data.lights.new(name,'AREA');o=r.new(name,d,C);o.location=xyz;d.color=color;d.energy=power;d.shape='DISK';d.size=size
  o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
  o.hide_set(True)
 softbox('I. Large key',(-.44,-.57,.46),.56,9.2,(1.,.933,.879))
 softbox('II. Soft fill',(.4,-.51,.115),.51,4.04,(.832,.907,1.))
 softbox('III. Crown rim',(.22,.35,.44),.47,4.74,(.884,.943,1.))
 softbox('IV. Cheek rim',(-.34,.18,.095),.43,2.49,(1.,.919,.842))
 softbox('V. Eye glint',(-.105,-.54,.11),.077,.686,(.975,.978,1.))
 state=bpy.context.scene
 world=state.world=bpy.data.worlds.new('North light • 环境光')
 world.use_nodes=True;t=world.node_tree;bg=t.nodes['Background'];bg.inputs[0].default_value=(.73,.787,.9,1.);bg.inputs[1].default_value=.45
 path=t.nodes.new('ShaderNodeLightPath');path.location=(-510,345)
 bg2=t.nodes.new('ShaderNodeBackground');bg2.location=(-257,-210);bg2.inputs[0].default_value=(.67,.73,.805,1.);bg2.inputs[1].default_value=1.52
 mix=t.nodes.new('ShaderNodeMixShader');mix.location=(238,68)
 t.links.new(path.outputs[0],mix.inputs[0]);t.links.new(bg.outputs[0],mix.inputs[1]);t.links.new(bg2.outputs[0],mix.inputs[2])
 t.links.new(mix.outputs[0],t.nodes['World Output'].inputs[0]);t.nodes['World Output'].location=(490,68)
def camera(C,name,yaw=0):
 cam=bpy.data.cameras.new(name);o=r.new(name,cam,C)
 theta=math.radians(yaw);v=r.loc([0,-9,-48])
 o.location=v+r.Vector((math.sin(theta)*1.63,-math.cos(theta)*1.63,0.))
 o.rotation_euler=(v-o.location).to_track_quat('-Z','Y').to_euler()
 cam.lens=162.;cam.sensor_fit='VERTICAL';cam.sensor_height=36.;cam.clip_start=.01;cam.clip_end=25.;cam.display_size=.08
 o.hide_set(True)
 return o

