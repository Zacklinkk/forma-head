"""Re-open the saved project in a new process. Exercise rig, render and check embedded data."""
import sys,bpy,os,numpy as np
from pathlib import Path
s=bpy.context.scene;root=Path(__file__).resolve().parent.parent
o=next(o for o in bpy.data.objects if o.name.startswith('01 · FORMA'))
face=bpy.data.objects['Face • 表皮']
def check(t):
 s.frame_set(t)
 o.update_tag()
 bpy.context.view_layer.update()
 print('Pose',t,o['Layer'],face.hide_render,bpy.data.objects['021 · Mandible'].hide_render,'jaw',o['Output_jaw'],'head yaw',o['Output_yaw'],flush=True)
 return face.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
def verts(d):
 p=np.empty((len(d.vertices),3),'f4');d.vertices.foreach_get('co',p.ravel());return p.copy()*1000
assert all(w.packed_file for w in bpy.data.sounds)
assert all(w.packed_file for w in bpy.data.images if 'complexion' in w.name)
S={k:o[k]for k in ('nasal','smile','Performance')}
shirt=bpy.data.objects['Shirt']
assert any(m.type=='ARMATURE' and m.use_deform_preserve_volume for m in shirt.modifiers)
assert all(name in shirt.vertex_groups for name in ('Root','Head'))
def fabric():
 return verts(shirt.evaluated_get(bpy.context.evaluated_depsgraph_get()).data)
a=verts(check(1)); f1=fabric();b=verts(check(49));f2=fabric()
travel=np.linalg.norm(f1-f2,axis=1)
assert .00001<travel.max()<13. and travel[-164*7:].max()<.0002,travel.max()
print('Ribbing travel',travel.max(),'Shoulder travel',travel[-164*7:].max())
assert len(a)==len(b) and np.linalg.norm(a-b,axis=1).max()>1.
o['Performance']=0.;o['nasal']=1.;o['smile']=.83
c=verts(check(20))
assert np.linalg.norm(c-a,axis=1).max()>2.
for key,value in S.items():o[key]=value
for k in [1,2,0]:
 o['Layer']=k;check(1)
 assert face.hide_render==(k!=0)
 assert bpy.data.objects['021 · Mandible'].hide_render==(k==0)
for item in list(bpy.data.objects)+list(bpy.data.shape_keys):
 d=item.animation_data
 if d:
  for f in d.drivers:
   assert f.driver.is_valid, (item.name,f.data_path)
print('Packed',[(h.name,h.packed_file.size)for h in bpy.data.sounds],[(h.name,h.packed_file.size)for h in bpy.data.images if h.packed_file])
print('Rig validation passed',len(a),len(bpy.data.objects))
s.render.resolution_percentage=int(os.environ.get('SCALE','65'))
s.cycles.samples=int(os.environ.get('SAMPLES','6'))
for n in os.environ.get('STILLS','0').split(','):
 cam,fr,layer=(list(map(int,n.split('/')))+[1,0])[:3]
 if '/' not in n:fr=1;layer=0
 if n.count('/')==1:layer=0
 s.camera=next(m for m in bpy.data.objects if m.type=='CAMERA' and m.name.startswith('%02d'%(cam+1)))
 o['Layer']=layer
 check(fr)
 s.render.filepath=str(root/'qa'/('cycles-'+n.replace('/','-')+'.png'))
 bpy.ops.render.render(write_still=True)

