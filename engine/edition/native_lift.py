"""Build an independent, script-free Blender groom. The input book stays untouched.
Bake the common slope once. Store only meaningful, local nonlinear corrections
at each volume knot. The fields are native attributes on the editable curves.
"""
import os, json
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
payload=root/'build/v76/native-lift'
spec=json.loads((payload/'data.json').read_text())
book={item['id']:item for item in spec['models']}
knots=spec['knots']
lo,hi=knots[0],knots[-1]
assert 0 in knots and lo==-64 and hi==76
pilot=os.getenv('LIFT_PILOT')
path=root/'deliver/Forma-v7.6-女士发型.blend' if not pilot else payload/'pilot.blend'
assert Path(bpy.data.filepath).resolve()!=path.resolve()
def raw(i,v):
    k=str(v) if v%1 else str(int(v))
    return np.fromfile(payload/(str(i)+'_'+k+'.points'),'f4').reshape(-1,3)
def xyz(v):
    return v[:,(0,2,1)]*np.array([.001,-.001,.001],dtype='f4')
def attr(data,label,v,typ='FLOAT_VECTOR',key='vector'):
    a=data.attributes.get(label) or data.attributes.new(label,typ,'POINT')
    a.data.foreach_set(key,np.ascontiguousarray(v,dtype='f4').ravel())
def fall(a,b,x):
    v=np.clip((x-a)/(b-a),0.,1.)
    return v*v*(3-2*v)
def key(v):
    return 'forma_'+('press_' if v<0 else 'volume_')+str(abs(v)).replace('.','_')
def channels(data,i):
    p=raw(i,0)
    assert len(p)==len(data.points)==book[i]['points']
    # The piecewise-linear corrections handle comb, shoulder contact and
    # relaxation. No displaced roots, even on the tied half of the hair.
    fixed=np.empty(len(p),dtype=bool)
    data.attributes['anchor'].data.foreach_get('value',fixed)
    assert np.count_nonzero(fixed)>=len(data.curves)
    gain=(raw(i,hi)-raw(i,lo))/(hi-lo)
    gain[fixed]=0
    attr(data,'forma_slope',xyz(gain))
    for j,v in enumerate(knots):
        if not v:continue
        # Hierarchical linear interpolation. Extra midpoints only need
        # their deviation from their neighbours. On free spans this vanishes.
        if len(knots)==17 and j%2:
            diff=raw(i,v)-.5*(raw(i,knots[j-1])+raw(i,knots[j+1]))
        else:diff=(raw(i,v)-p)-gain*v
        # Rounding tolerance in model millimetres, far below the fibre radius.
        diff[np.abs(diff)<.00004]=0
        diff[fixed]=0
        attr(data,key(v),xyz(diff))
    # Soft, normalized masks are used only when deliberately attenuating
    # a region. In their neutral state all three channels follow the slider.
    scalp=fall(18,95,p[:,1])
    rear=(1.-scalp)*fall(86,151,-p[:,2])
    attr(data,'forma_regions',np.stack([scalp,1.-scalp-rear,rear],axis=1))
    width=np.fromfile(root/('build/native/%d.width'%i),'f4')
    lengths=np.fromfile(root/('build/native/%d.flags'%i),'i4').reshape(-1,5)[:,0]
    t=np.empty(len(p),'f4')
    data.attributes['flow'].data.foreach_get('value',t)
    taper=1.-.915*np.power(t,3.1)
    radius=np.repeat(.000127*np.clip(np.power(width,.34),.42,1.72),lengths)*taper
    attr(data,'radius',radius,'FLOAT','value')
def pigment():
    hair=bpy.data.materials.new('栗棕 · 发丝')
    hair.diffuse_color=(.075,.036,.024,1.)
    hair.use_nodes=True
    tree=hair.node_tree
    tree.nodes.remove(tree.nodes.get('Principled BSDF'))
    bsdf=tree.nodes.new('ShaderNodeBsdfHairPrincipled')
    bsdf.model='CHIANG';bsdf.parametrization='COLOR';bsdf.location=(-120,260)
    for key,value in [('Roughness',.393),('Radial Roughness',.484),('Random Roughness',.14),('Coat',.065)]:
        bsdf.inputs[key].default_value=value
    strand=tree.nodes.new('ShaderNodeHairInfo');strand.location=(-890,180)
    palette=tree.nodes.new('ShaderNodeValToRGB');palette.location=(-635,190)
    palette.color_ramp.elements[0].color=(.0095,.0043,.003,1.)
    palette.color_ramp.elements[1].color=(.078,.032,.014,1.)
    palette.color_ramp.elements.new(.59).color=(.032,.013,.008,1.)
    tree.links.new(strand.outputs['Random'],palette.inputs[0])
    tree.links.new(palette.outputs['Color'],bsdf.inputs['Color'])
    tree.links.new(bsdf.outputs[0],tree.nodes.get('Material Output').inputs['Surface'])
    return hair
def controls(flow,brown):
    tree=bpy.data.node_groups.new('相形   ·   蓬松度与分区','GeometryNodeTree')
    tree.is_modifier=True
    values={}
    def socket(name,typ='Float',limits=None,desc='',output=False):
        sock=tree.interface.new_socket(name=name,in_out='OUTPUT' if output else 'INPUT',socket_type='NodeSocket'+typ)
        sock.description=desc
        if limits:
            sock.min_value,sock.max_value,sock.default_value=limits
            sock.force_non_field=True
            values[sock.identifier]=float(limits[-1])
            if limits[:2]==(0,1):sock.subtype='FACTOR'
        return sock
    socket('原始曲线','Geometry')
    socket('蓬松度',limits=(lo,hi,0.),desc='与网页对应。贴服 −64　自然 0　丰盈 +76')
    for label in ['头顶','额前与两侧','后部']:
        socket(label+'响应',limits=(0,1,1.),desc='保留该处对总蓬松度的响应比例。设为零让该处回到自然状态。')
    socket('线宽倍率',limits=(.15,2.8,1.),desc='只改曲线半径，保留引导线位置')
    socket('检查毛流','Bool',desc='在材质预览或渲染中用青色发根、橙色发梢显示毛流').force_non_field=True
    socket('造型','Geometry',output=True)
    def node(kind,x,y,label=''):
        n=tree.nodes.new(kind);n.location=(x,y);n.label=label;return n
    def wire(a,b):
        if isinstance(a,(int,float)):b.default_value=float(a)
        else:tree.links.new(a,b)
    def field(name,x,y):
        n=node('GeometryNodeInputNamedAttribute',x,y)
        n.data_type='FLOAT_VECTOR';n.inputs['Name'].default_value=name
        return n.outputs['Attribute']
    def vec(op,a,b,x,y,label=''):
        n=node('ShaderNodeVectorMath',x,y,label)
        n.operation=op
        wire(a,n.inputs[0]);wire(b,n.inputs['Scale'] if op=='SCALE' else n.inputs[1])
        return n.outputs['Value'] if op=='DOT_PRODUCT' else n.outputs['Vector']
    def num(op,a,b,x,y,clamp=False):
        n=node('ShaderNodeMath',x,y);n.operation=op;n.use_clamp=clamp
        wire(a,n.inputs[0]);wire(b,n.inputs[1])
        return n.outputs[0]
    source=node('NodeGroupInput',-1740,300)
    destination=node('NodeGroupOutput',2370,300)
    c=source.outputs
    response=node('ShaderNodeCombineXYZ',-1480,-85,'分区响应')
    for j,keyname in enumerate(['头顶响应','额前与两侧响应','后部响应']):
        wire(c[keyname],response.inputs[j])
    local=vec('DOT_PRODUCT',field('forma_regions',-1480,-280),response.outputs[0],-1220,-140)
    amount=num('MULTIPLY',c['蓬松度'],local,-1010,-80)
    base=vec('SCALE',field('forma_slope',-760,-50),amount,-260,-30,'基本位移')
    def basis(v,y):
        x=knots.index(v)
        stride=2 if len(knots)==17 and x%2==0 else 1
        # Saturate at both outside endpoints. Interior shapes are linear hats.
        if x==0 or x==len(knots)-1:
            z=knots[stride if x==0 else -1-stride]
            return num('MULTIPLY',num('SUBTRACT',amount,z,-800,y),1./(v-z),-545,y,True)
        w=knots[x+stride]-v
        assert w==v-knots[x-stride]
        dx=num('SUBTRACT',amount,v,-800,y)
        a=num('ABSOLUTE',dx,0.,-607,y)
        width=num('DIVIDE',a,w,-412,y)
        return num('SUBTRACT',1.,width,-216,y,True)
    # A balanced reduction keeps the tree readable and avoids accumulating
    # rounding noise on the unchanged areas of the hairstyle.
    terms=[]
    for j,v in enumerate(k for k in knots if k!=0):
        y=-365-j*340
        h=basis(v,y)
        terms.append(vec('SCALE',field(key(v),10,y),h,246,y,'补偿  %+g'%v))
    x=445
    while len(terms)>1:
        out=[]
        for i in range(0,len(terms)-1,2):
            y=.5*(terms[i].node.location.y+terms[i+1].node.location.y)
            out.append(vec('ADD',terms[i],terms[i+1],x,y))
        if len(terms)%2:out.append(terms[-1])
        x+=205;terms=out
    delta=vec('ADD',base,terms[0],x,-74,'最终偏移')
    shape=node('GeometryNodeSetPosition',1530,300,'固定发根与发圈')
    wire(c[0],shape.inputs['Geometry']);wire(delta,shape.inputs['Offset'])
    radius=node('GeometryNodeInputRadius',1230,650)
    thickness=num('MULTIPLY',radius.outputs[0],c['线宽倍率'],1500,660)
    width=node('GeometryNodeSetCurveRadius',1740,300)
    wire(shape.outputs[0],width.inputs[0]);wire(thickness,width.inputs['Radius'])
    color=node('GeometryNodeSetMaterial',2000,300,'显示发根至发尾')
    choose=node('GeometryNodeSwitch',1766,664,'毛流检查')
    choose.input_type='MATERIAL'
    choose.inputs['True'].default_value=flow
    choose.inputs['False'].default_value=brown
    wire(c['检查毛流'],choose.inputs['Switch'])
    wire(choose.outputs[0],color.inputs['Material'])
    wire(width.outputs[0],color.inputs[0]);wire(color.outputs[0],destination.inputs[0])
    return tree,values

def render_view(s,k):
    # Front three-quarter for the loose cuts. See the elastic in side/rear view.
    import math
    angle,pitch={7:(-28,4),8:(29,4),9:(76,4),10:(-27,4),11:(-108,5),
                 15:(31,3),16:(-23,6),17:(66,5),18:(-34,4)}[k]
    short=k in (7,15)
    center=Vector((0.,.098 if k not in (9,11,17)else .126,-.018 if short else (-.044 if k in (9,17)else -.077)))
    sc=s.camera
    a,b=math.radians(angle),math.radians(pitch)
    sc.location=center+Vector((math.sin(a)*math.cos(b),-math.cos(a)*math.cos(b),math.sin(b)))*1.28
    sc.rotation_euler=(center-sc.location).to_track_quat('-Z','Y').to_euler()
    sc.data.ortho_scale=.34 if short else (.441 if k in(9,17) else (.441 if k==18 else .508))
    s.view_settings.view_transform='AgX'
    s.view_settings.look='AgX - Medium High Contrast'
    s.cycles.samples=24
    s.cycles.max_bounces=7
    s.cycles.glossy_bounces=5
    s.cycles.transmission_bounces=6
    s.cycles.use_denoising=True
    s.render.resolution_x,s.render.resolution_y=1080,1200
    s.render.filepath='//渲染/'+book[k]['title']+'-'
def main():
    assert len(bpy.data.scenes)==19
    bpy.context.preferences.filepaths.save_version=0
    sequence=[8,7,9,10,11,15,18,16,17]
    if pilot:sequence=[int(pilot)]
    scenes={s['Preset id']:s for s in bpy.data.scenes}
    w=bpy.context.window
    w.scene=scenes[sequence[0]]
    for i,s in scenes.items():
        if i not in sequence:bpy.data.scenes.remove(s)
    bpy.data.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
    flow=next(a for a in bpy.data.materials if a.name.startswith('Flow |'))
    brown=pigment()
    layout,values=controls(flow,brown)
    for j,k in enumerate(sequence,1):
        s=w.scene=scenes[k]
        s.name='%02d   %s'%(j,book[k]['title'])
        o=next(obj for obj in s.objects if obj.type=='CURVES')
        o.name=s.name+'  ·  造型'
        o.modifiers.clear()
        o.data.materials[0]=brown
        channels(o.data,k)
        mod=o.modifiers.new('01   蓬松度与分区','NODES')
        mod.node_group=layout
        for socket,value in values.items():mod[socket]=value
        del o['Initial sample']
        o['Guide origin']='毛流检查可显示青色的发根和橙色的发梢。'
        o['基准']='相形 7.6   •   女士   •   自然'
        o['毛流取样']='，'.join(str(v)for v in knots)
        o.update_tag()
        render_view(s,k)
        w.view_layer.objects.active=o
        o.select_set(True)
        bpy.context.view_layer.update()
        print(s.name,len(o.data.curves),len(o.data.points),o.data.surface.name,flush=True)
    w.scene=scenes[sequence[0]]
    for scr in bpy.data.screens:
        for area in scr.areas:
            if area.type=='PROPERTIES':
                try:area.spaces.active.context='MODIFIER'
                except TypeError:pass
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.shading.type='SOLID';space.shading.color_type='MATERIAL'
                space.shading.show_cavity=False
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=5.
                space.overlay.show_overlays=False
    for note in list(bpy.data.texts):bpy.data.texts.remove(note)
    note=bpy.data.texts.new('00   使用说明')
    note.write("""相形    /    女士发型实验室    •    Blender 4.3

在右上角场景菜单切换造型。选中“造型”曲线，打开扳手图标的修改器面板。
先拖“蓬松度”滑杆。−64 为贴服，0 为自然，+76 为丰盈。可以用 I 插帧。
想只改变头顶时，把“额前与两侧响应”和“后部响应”都设成 0。区域之间有渐变。
线宽倍率仅影响发丝的渲染粗细。“检查毛流”通过 F12 渲染显示发根至发梢的渐变。
编辑模式中可修整原始曲线。保留发根 UV 和发圈固定点，更换点数后原偏移属性将不再对应。

所有场景使用同一底模和独立发束。通过绑定、分层吹整、曲线松弛及肩部接触计算静态曲线。
与网页版相同的采样档位为 """+'  /  '.join(str(q)for q in knots)+"""。
其间对同一根曲线上的对应点做分段线性插值，分区响应为艺术控制。没有在 Blender 中重算接触。
网页另有分缝、卷度、头型、笔刷和旋转时的动力学。这里的黏土底模只用于检查落点。
文件无需启动脚本或外部素材，参数和引导线均可在 Blender 内部查看和编辑。
""")
    note.use_fake_user=True
    bpy.data.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True,check_existing=False)
    print('Saved',path,path.stat().st_size,'bytes',flush=True)
if __name__=='__main__':main()
