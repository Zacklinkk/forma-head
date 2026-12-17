"""Independent GLB structure checks plus a mesh reload using trimesh."""
import sys,json,hashlib,struct
from pathlib import Path
import numpy as np,trimesh
from PIL import Image
from io import BytesIO
src=Path(sys.argv[1]);target=Path(sys.argv[2])
target.parent.mkdir(parents=True,exist_ok=True)
report={}
for k in sys.argv[3:]or['R1','R2','R3']:
 file=src/(k+'.glb')
 data=file.read_bytes()
 magic,v,total,n,b=struct.unpack('<4sIII4s',data[:20]);assert (magic,v,total,b)==(b'glTF',2,len(data),b'JSON')
 doc=json.loads(data[20:20+n])
 assert not any(x.get('uri') for t in ['buffers','images']for x in doc.get(t,[]))
 assert doc.get('images')
 img=[]
 for x in doc['images']:
    v=doc['bufferViews'][x['bufferView']];o=28+n+v.get('byteOffset',0)
    I=Image.open(BytesIO(data[o:o+v['byteLength']]))
    img.append(dict(size=I.size,mode=I.mode,codec=I.format))
    I.verify()
 assert max(h['size'][0]for h in img)>=1024
 scene=trimesh.load(file,force='scene',process=False,maintain_order=True)
 meshes=list(scene.geometry.values())
 assert len(meshes)>1
 for m in meshes:
    assert np.isfinite(m.vertices).all()
    assert 0<=m.faces.min() and m.faces.max()<len(m.vertices)
 total=int(sum(len(m.faces)for m in meshes));assert total>120000
 report[k]=dict(name=k,bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),textures=img,meshes=len(meshes),triangles=total,bounds=scene.bounds.tolist())
 print(k,len(meshes),total,len(img),scene.extents.round(2).tolist(),flush=True)
target.write_text(json.dumps(report,indent=2))

