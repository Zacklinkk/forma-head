"""Validate the exported Blender file through the evaluated dependency graph."""
import bpy
import numpy as np
import os,json,hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[2]
base=root/'build/v76/native-lift'
spec=json.loads((base/'data.json').read_text())
book={item['id']:item for item in spec['models']}
pilot=Path(bpy.data.filepath).stem=='pilot'
output=base/'proof' if pilot else root/'qa/v76/native-lift'
output.mkdir(parents=True,exist_ok=True)
def path(i,v):
    k=str(v) if v%1 else str(int(v))
    return base/(str(i)+'_'+k+'.points')
def positions(data):
    p=np.empty((len(data.points),3),'f4')
    data.attributes['position'].data.foreach_get('vector',p.ravel())
    return p[:,(0,2,1)]*np.array([1000.,1000.,-1000.],dtype='f8')
def setparam(ob,controls):
    m=ob.modifiers[0]
    for name,value in controls.items():
        a=m.node_group.interface.items_tree[name]
        m[a.identifier]=value
    ob.update_tag()
    bpy.context.view_layer.update()
    obj=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    assert obj.type=='CURVES' and len(obj.data.points)==len(ob.data.points)
    if hasattr(obj.modifiers[0],'node_warnings'):assert not list(obj.modifiers[0].node_warnings)
    return obj
def compare(s):
    i=s['Preset id'];b=book[i]
    bpy.context.window.scene=s
    a=next(o for o in s.objects if o.type=='CURVES')
    assert a.data.surface and a.data.surface_uv_map in a.data.surface.data.uv_layers
    assert a==bpy.context.view_layer.objects.active
    assert len(a.data.points)==b['points'] and len(a.data.curves)==b['count']
    v=positions(a.data)
    flags=np.fromfile(root/('build/native/%d.flags'%i),'i4').reshape(-1,5)
    origins=np.cumsum(flags[:,0])-flags[:,0]
    bands=flags[:,1]>0
    ties=origins[bands]+flags[bands,1]
    obs=[]
    for t in spec['samples']:
        o=setparam(a,{'蓬松度':float(t)})
        p=positions(o.data)
        assert np.isfinite(p).all()
        target=np.fromfile(path(i,t),'f4').reshape(-1,3)
        assert p.shape==target.shape
        err=np.linalg.norm(p-target,axis=1)
        move=np.linalg.norm(v-p,axis=1)
        valid=t in spec['knots']
        measure=dict(at=t,exact=valid,mean=float(err.mean()),p99=float(np.percentile(err,99)),
             maximum=float(err.max()),over05=int((err>.5).sum()),worstRoot=float(move[origins].max()),
             worstTie=float(move[ties].max()) if len(ties) else 0.,meanShift=float(move.mean()))
        assert not measure['worstRoot'] and not measure['worstTie']
        if valid:assert measure['maximum']<.00025,(i,t,measure)
        if t in (-64,76):assert float(move.mean())>.6
        obs.append(measure)
    regions=['头顶响应','额前与两侧响应','后部响应']
    # The three response controls independently blend the common field.
    out=setparam(a,{k:0. for k in regions})
    assert np.array_equal(positions(out.data),v)
    reach=[]
    for label in regions:
        x=positions(setparam(a,{k:float(k==label) for k in regions}).data)
        assert np.array_equal(x[origins],v[origins]) and np.array_equal(x[ties],v[ties])
        reach.append(float(np.linalg.norm(x-v,axis=1).max()))
        assert reach[-1]>.12
    setparam(a,{k:1. for k in regions})
    result=dict(id=i,title=b['title'],count=len(a.data.curves),points=len(v),ties=len(ties),
                levels=obs,response=reach)
    print('checked',i,b['title'],len(v),[round(v,2)for v in reach],flush=True)
    if os.getenv('LIFT_RENDER','1')=='1' and i in (8,9,15,16):
        s.cycles.samples=8;s.render.resolution_percentage=56;s.render.image_settings.file_format='PNG'
        for t in ((-64,0,76) if i==8 else (76,)):
            setparam(a,{'蓬松度':float(t)})
            s.render.filepath=str(output/f'cut{i}-{t}.png')
            bpy.ops.render.render(write_still=True)
    setparam(a,{'蓬松度':0.})
    return result
assert len(bpy.data.scenes)==(1 if pilot else 9)
assert bpy.data.texts.get('00   使用说明')
assert not bpy.data.libraries
rows=[compare(s) for s in sorted(bpy.data.scenes,key=lambda s:s.name)]
stats={}
for tag,select in [('knots',True),('between',False)]:
    entries=[(m['points'],q) for m in rows for q in m['levels'] if q['exact']==select]
    n=sum(cnt for cnt,q in entries)
    stats[tag]=dict(samples=len(entries),points=n,mean=sum(cnt*q['mean']for cnt,q in entries)/n,
       maximum=max(q['maximum']for _,q in entries),largestP99=max(q['p99']for _,q in entries),
       over05=sum(q['over05']for _,q in entries))
f=Path(bpy.data.filepath)
record=dict(artifact=f.name,sha256=hashlib.sha256(f.read_bytes()).hexdigest(),
  version=bpy.app.version_string,knots=spec['knots'],samples=spec['samples'],stats=stats,models=rows)
(output/'report.json').write_text(json.dumps(record,indent=2,ensure_ascii=False,allow_nan=False)+'\n')
print('Positions vs web export (mm)',stats,flush=True)

