"""Re-open the editable library. Audit every stored point and exercise scene filters."""
from pathlib import Path
import numpy as np, bpy, json, os
root=Path(__file__).resolve().parents[1]
base=root/'build/native'
book=json.loads((base/'data.json').read_text())
specs=book['grooms']
out=root/os.getenv('GUIDES_OUT','qa/native-guides');out.mkdir(parents=True,exist_ok=True)
order=book['order']
def get(attr,field,n,dtype='f4'):
 a=np.empty((len(attr),n),dtype=dtype)
 attr.foreach_get(field,a.ravel())
 return a
def show(o,mod,amount,zone):
 mod[mod.node_group.interface.items_tree['显示比例'].identifier]=float(amount)
 mod[mod.node_group.interface.items_tree['分区'].identifier]=int(zone)
 o.update_tag()
 bpy.context.view_layer.update()
 obj=o.evaluated_get(bpy.context.evaluated_depsgraph_get())
 return len(obj.data.curves)
res=[]
for n,s in enumerate(sorted(bpy.data.scenes,key=lambda z:z.name)):
 bpy.context.window.scene=s
 k=s['Preset id'];name=str(k)
 assert k==order[n],(k,n)
 z=next(x for x in specs if x['id']==k)
 ob=next(o for o in s.objects if o.type=='CURVES')
 p=ob.data
 expected=np.fromfile(base/(name+'.points'),'f4').reshape(-1,3)
 actual=get(p.attributes['position'].data,'vector',3)
 err=np.linalg.norm(actual[:,[0,2,1]]*[1000.,1000.,-1000.]-expected,axis=1)
 assert len(p.curves)==z['count'] and len(p.points)==z['points']
 assert max(err)<.0001,(k,err.max())
 assert p.surface and p.surface_uv_map in p.surface.data.uv_layers
 uv=get(p.attributes['surface_uv_coordinate'].data,'vector',2)
 assert np.max(np.abs(uv-np.fromfile(base/(name+'.rootUV'),'f4').reshape(-1,2)))<1e-5
 flags=np.fromfile(base/(name+'.flags'),'i4').reshape(-1,5)
 t=np.cumsum(flags[:,0])-flags[:,0]
 ids=get(p.attributes['triangle_index'].data,'value',1,'i4').ravel()
 assert np.array_equal(flags[:,3],ids)
 mesh=p.surface.data
 faces=get(mesh.loops,'vertex_index',1,'i4').reshape(-1,3)
 P=get(mesh.vertices,'co',3)[faces[ids]]
 # Physical residual to each assigned scalp triangle, in millimetres.
 offset=actual[t]-P[:,0]
 N=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0])
 gap=np.abs((offset*N).sum(1))/np.maximum(1e-15,np.linalg.norm(N,axis=1))
 assert gap.max()*1000.<.0002
 pin=get(p.attributes['anchor'].data,'value',1,bool).ravel()
 assert pin[t].all() and pin.sum()==len(t)+ob['Tie points']
 mod=ob.modifiers[0]
 counts=[show(ob,mod,1.,j)for j in range(4)]
 assert counts==[len(t)]+[int((flags[:,2]==j).sum())for j in [1,2,3]],counts
 seen=show(ob,mod,ob['Initial sample'],0)
 assert 500<seen<counts[0]
 row=dict(title=z['title'],id=k,curves=counts[0],points=len(actual),regions=counts[1:],pinned=int(pin.sum()),preview=seen,pointErrorMM=round(float(err.max()),7),rootPlaneErrorMM=round(float(gap.max()*1000.),7))
 res.append(row)
 print('Curve test',row,flush=True)
assert len(res)==len(order)==len(specs)
(out/'report.json').write_text(json.dumps(res,indent=2,ensure_ascii=False))
print('Passed',len(res),sum(r['curves']for r in res),sum(r['points']for r in res),flush=True)
select=os.environ.get('GUIDES',','.join(map(str,order)))
for k in select.split(',') if select else []:
 s=next(s for s in bpy.data.scenes if str(s['Preset id'])==k)
 bpy.context.window.scene=s
 s.render.resolution_percentage=int(os.environ.get('SCALE','74'))
 s.cycles.samples=int(os.environ.get('SAMPLES','7'))
 s.render.filepath=str(out/('cut'+str(k)+'.png'))
 bpy.ops.render.render(write_still=True,scene=s.name)
