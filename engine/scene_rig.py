"""Native rig for an editable Blender 4.3 scene. No external scripts are required at playback."""
import bpy, math, numpy as np
from mathutils import Matrix, Vector
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parent.parent
B=ROOT/'build/blender'
M=json.loads((B/'project.json').read_text())
DATA=np.memmap(B/'project.bin',mode='r',dtype='u1')
def arr(k):
 off,n,typ=k
 return np.frombuffer(DATA,dtype=typ,count=n,offset=off)
def coords(a,s=.001):
 a=np.asarray(a).reshape(-1,3)
 return np.column_stack((a[:,0],-a[:,2],a[:,1])).astype(np.float32)*s
def loc(p):return Vector(coords([p])[0])
def col(name):
 c=bpy.data.collections.new(name)
 bpy.context.scene.collection.children.link(c)
 return c
def new(name,data,C):
 obj=bpy.data.objects.new(name,data);C.objects.link(obj)
 return obj
def prop(o,k,v,a,b,description):
 o[k]=v
 o.id_properties_ui(k).update(min=a,max=b,soft_min=a,soft_max=b,default=v,description=description)
def target(obj,key,expr,variables,index=-1):
 # Use only simple expressions that Blender evaluates with auto-execution disabled.
 curve=obj.driver_add(key,index)
 drv=curve.driver;drv.type='SCRIPTED'
 for n,(source,path) in variables.items():
  d=drv.variables.new();d.name=n;d.type='SINGLE_PROP'
  d.targets[0].id=source;d.targets[0].data_path='["'+path+'"]'
 drv.expression=expr
 return drv
def channel(key):return (control,key)
def drive(obj,key,expr,var,index=-1):return target(obj,key,expr,{k:channel(n) for k,n in var.items()},index)
def one(obj,key,c,index=-1):return drive(obj,key,'x',{'x':c},index)
def layer(o,k):
 expr,V={
  'external':('a!=0',{'a':'Layer'}),
  'atlas':('a==0',{'a':'Layer'}),
  'muscle':('a!=1',{'a':'Layer'}),
  'ocular':('a==2',{'a':'Layer'}),
  'mouth':('a==2',{'a':'Layer'}),
  'specs':('a!=0 or s==0',{'a':'Layer','s':'Glasses'}),
  'hair':('a!=0 or s==0',{'a':'Layer','s':'Hair'})
 }[k]
 for attr in ('hide_render','hide_viewport'):drive(o,attr,expr,V)
def animate_property(obj,key,vals):
 for i,v in enumerate(vals):
  obj[key]=float(v);obj.keyframe_insert(data_path='["'+key+'"]',frame=i+1,group='Speech • 口型与演示')
names={
 'nasal':'鼻部整体','bridge':'鼻梁高度','tip':'鼻尖前突','alar':'鼻翼宽度','rotation':'鼻尖上旋','malar':'颧骨高度','zygoma':'颧弓宽度',
 'browBone':'眉弓前突','orbit':'眼眶扩展','spacing':'双眼间距','maxilla':'上颌前突','mandible':'下颌宽度','jawDrop':'下颌角下移','chin':'下巴长度',
 'chinWidth':'下巴宽度','jawArc':'下颌圆润度','chinOut':'下巴前突','lowerFace':'下半脸宽度','width':'整体脸宽','cheekFill':'面颊饱满度',
 'masseter':'咬肌厚度','temple':'太阳穴饱满度','ears':'耳廓外展','lips':'唇厚','mouthWidth':'口裂宽度','philtrum':'人中长度','eyeSize':'眼睛大小','slant':'眼角上扬',
 'jaw':'张口','jawSide':'下颌侧移','tongue':'舌尖抬高','breathe':'呼吸','yaw':'转头','nod':'低头或抬头','roll':'侧倾','gazeX':'视线左右','gazeY':'视线上下',
 'blinkL':'闭左眼','blinkR':'闭右眼','smile':'微笑','wide':'展唇','round':'圆唇','part':'唇分离','bite':'咬唇','press':'抿唇','sneer':'提上唇','flare':'鼻翼舒张',
 'squint':'眯眼','lookLift':'眼睑随动','raise':'抬眉','knit':'皱眉','larynx':'喉部活动','sealL':'左眼闭合修正','sealR':'右眼闭合修正','openFix':'唇侧修正'}
names.update(feminine='女性底模',eyeLevel='眼眶高低',browSpan='眉间距',browHeight='整眉高低',browBody='眉弓上下宽度',noseOffset='鼻尖左右位置',lipOffset='口唇左右位置',chinOffset='颏尖左右位置',lowerHeight='下面部高度',midHeight='中面部高度',upperLip='上唇厚度',lowerLip='下唇厚度',upperDepth='上唇前突',lowerDepth='下唇前突',oralSupport='口周支撑',lipSide='唇线两侧',cornerLevel='嘴角高度',lipCurve='唇线弧度',eversion='上唇外翻',lowerEversion='下唇外翻',lipPeak='唇峰高低',lipDepth='双唇前突')
names.update(malarPad='颧前饱满度',buccalPad='下颊饱满度',mentalPad='颏部软垫',browPad='前额饱满度')
names.update(json.loads((ROOT/'src/lib/labels.json').read_text()))
names.update(combAcross='横向侧梳',combBack='前落与后梳',combRise='前发抬升')
names.update(parting='分缝偏移',sweep='梳理方向',fringeLen='刘海长度',disorder='发丝松散度',bulk='发量',slant='外眼角高度')
names.update(M.get('labels',{}))
names.update(swallow='吞咽',rootAir='发根支撑',lockSpread='分束间距',waveSpace='波长',tipTurn='发尾走向',topFlow='顶区方向',templeFlow='鬓角方向',napeFlow='后颈方向',taper='鬓角渐短',fringeDrop='刘海垂度')
for k in M['biases']:names[k]='左右差 • '+names[k[:-4]]
def init_rig(C):
 global arm,control,track
 control=new('01 · FORMA controls ｜ 面部参数',None,C)
 control.empty_display_type='CIRCLE';control.empty_display_size=.048;control.location=(0,.12,-.28)
 track=new('03 · Performance ｜ 语音驱动',None,C)
 track.empty_display_type='PLAIN_AXES';track.empty_display_size=.025;track.location=(0,.12,-.32)
 prop(control,'Layer',0,0,2,'显示层。0 外观，1 肌肉，2 颅骨和软骨')
 prop(control,'Hair',1,0,1,'显示头发')
 prop(control,'Glasses',1,0,1,'显示眼镜')
 prop(control,'Performance',1.,0.,1.,'示范表演权重。手动摆姿势时可调到 0')
 prop(control,'Hair motion',float(M['preset'].get('spring',1)),0.,1.8,'发梢回弹强度')
 for k in M['shapeKeys']+M['styles']:prop(control,k,float(M['preset'].get(k,0.)),-1.,1.,'形态控制 • '+names[k])
 # An animation strip drives a separate performance object so that custom facial parameters
 # are never keyed over. A zero override weight exposes the whole rig for manual posing.
 frames=M['frames']
 acts=[k for k in frames[0] if k in names]
 for k in acts:
  a,b={'yaw':(-52,52),'nod':(-22,23),'roll':(-24,24),'gazeX':(-.4,.4),'gazeY':(-.3,.3),'jawSide':(-1,1),'smile':(-.75,1),'breathe':(-1,1),'larynx':(-1,1),'lookLift':(-1,1)}.get(k,(0,1))
  prop(control,k,float(M['baseline'].get(k,0.)),float(a),float(b),'动画偏移 • '+names[k])
  animate_property(track,k,[t[k] for t in frames])
  control['Output_'+k]=0.
  target(control,'["Output_'+k+'"]',f'max({a},min({b},x+w*t))',{'x':channel(k),'w':channel('Performance'),'t':(track,k)})
 # Assemble a neck, paired condyles and tracking axes. All deform bones share web coordinates
 # locally. In Blender, model Y maps to world Z and model Z to world -Y.
 skeleton=bpy.data.armatures.new('Forma • Head skeleton')
 arm=new('02 · Armature ｜ 颈椎与下颌',skeleton,C)
 arm.show_in_front=False;skeleton.display_type='STICK'
 bpy.context.view_layer.objects.active=arm;arm.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
 def bone(name,head,length,parent=None,deform=True):
  b=skeleton.edit_bones.new(name);b.head=loc(head);b.tail=b.head+Vector((0,0,length*.001))
  b.use_deform=deform
  if parent:b.parent=parent
  return b
 base=bone('Root',[0,-206,-72],83)
 head=bone('Head',[0,-49,-78],118,base)
 jaw=bone('Jaw',[0,-18.2,-64.7],32,head)
 for s in [-1,1]:
  tag='.L' if s>0 else '.R'
  bone('Eye'+tag,[s*31.62,-.11,3.43],11,head,False)
  bone('Condyle'+tag,[s*47.1,-18.2,-64.7],9,jaw,False)
 bpy.ops.object.mode_set(mode='OBJECT')
 arm.hide_render=True;arm.select_set(False)
 for name in ('Head','Jaw','Eye.R','Eye.L'):
  b=arm.pose.bones[name];b.rotation_mode='YXZ'
  if name=='Head':
   for i,k in enumerate(['nod','yaw','roll']):drive(b,'rotation_euler','x*0.017453292519943',{'x':'Output_'+k},i)
   drive(b,'location','x*0.00033',{'x':'Output_breathe'},1)
  elif name=='Jaw':
   drive(b,'rotation_euler','x*.285',{'x':'Output_jaw'},0)
   drive(b,'location','x*.0032',{'x':'Output_jawSide'},0)
   drive(b,'location','x*(-.0007)',{'x':'Output_jaw'},1)
   drive(b,'location','x*x*.00265',{'x':'Output_jaw'},2)
  else:
   drive(b,'rotation_euler','-x',{'x':'Output_gazeY'},0)
   one(b,'rotation_euler','Output_gazeX',1)
 bpy.context.view_layer.update()
 return control,track,arm
def parent_to_head(o):
 o.parent=arm;o.parent_type='BONE';o.parent_bone='Head'
 b=arm.data.bones['Head']
 o.matrix_parent_inverse=(b.matrix_local@Matrix.Translation((0.,b.length,0.))).inverted()
def bind(o,q,indices,verts):
 jaw=arr(q['jaw'])[indices];neck=arr(q['neck'])[indices]
 for name,w in [('Root',neck),('Head',(1-neck)*(1-jaw)),('Jaw',(1-neck)*jaw)]:
  group=o.vertex_groups.new(name=name)
  bins=np.rint(w*255).clip(0,255).astype('u1')
  for value in np.unique(bins):
   if value:group.add(np.flatnonzero(bins==value).tolist(),float(value/255.),'REPLACE')
 mod=o.modifiers.new('Cervical • Mandibular','ARMATURE');mod.object=arm;mod.use_deform_preserve_volume=True
 morphs={}
 for k,(source,scale) in q['shapes'].items():
  d=arr(source).reshape(-1,3)[indices]
  if not d.size or np.max(np.abs(d))*scale<.022:continue
  morphs[k]=coords(d)*scale
 assign_shapes(o,verts,morphs)
def assign_shapes(o,base,morphs):
 if not morphs:return
 o.shape_key_add(name='Basis',from_mix=False)
 for k,d in morphs.items():
  sk=o.shape_key_add(name=k,from_mix=False)
  sk.data.foreach_set('co',(base+d).ravel())
  sk.slider_min=-1.;sk.slider_max=1.
  if k.startswith('seal'):
   field=k.split('_')[1]
   var={'x':field,'y':'Output_blink'+k[-1],'b':field+'Bias'}
   drive(sk,'value','(x+b)*y' if k[-1]=='L' else '(x-b)*y',var)
  elif k in ('openFix','openSoft'):one(sk,'value','Output_jaw')
  else:one(sk,'value',k if k in M['shapeKeys']+M['styles'] else 'Output_'+k)
def place(o,tag,rot=False):
 p=M['anchors']['rest'][tag]
 for typ in ('location','scale'):
  for i,(ix,sign) in enumerate([(0,1),(2,-1),(1,1)]):
   if typ=='location':v=sign*.001
   else:
    ix+=3
    v=1. if tag=='Wireframe' else .001
   v0=p[ix]*v;getattr(o,typ)[i]=v0
   values={}
   exp=f'{v0:.8g}'
   for k in M['shapeKeys']:
    change=(M['anchors'][k][tag][ix]-p[ix])*v
    if abs(change)<.000042:continue
    key='v'+str(len(values));values[key]=k
    exp+=f'{change:+.6g}*{key}'
   if values:
    terms=[(k,(M['anchors'][k][tag][ix]-p[ix])*v)for k in values.values()]
    if len(exp)<235:drive(o,typ,exp,values,i)
    else:
     groups={};equation=f'{v0:.8g}'
     for j in range(0,len(terms),7):
      path=tag.replace('.','_')+'_'+typ+str(i)+'_'+str(j)
      if path not in control:
       control[path]=0.
       block=terms[j:j+7]
       drive(control,'["'+path+'"]','0'+''.join(f'{z:+.6g}*v{n}'for n,(_,z)in enumerate(block)),{'v'+str(n):k for n,(k,_)in enumerate(block)})
      key='g'+str(j);groups[key]=path;equation+='+'+key
     drive(o,typ,equation,groups,i)
 if rot:
  o.rotation_mode='ZXY'
  drive(o,'rotation_euler','-x',{'x':'Output_gazeY'},0)
  drive(o,'rotation_euler','x'+('-.015' if tag=='Eye.L' else '+.015'),{'x':'Output_gazeX'},2)

