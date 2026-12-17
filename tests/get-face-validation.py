"""Local evaluation only. Keep public test-set photographs outside deliverables."""
from pathlib import Path
import json,zipfile,tarfile,struct,re
root=Path('build/v75')
def write(key,rows):
 (root/(key+'-labels.json')).write_text(json.dumps(rows))
 (root/(key+'-jobs.json')).write_text(json.dumps([dict(id=k,path=o['path'],mask=key=='wild',small=False)for k,o in rows.items()]))
 print(key,len(rows),flush=True)
d=root/'stats';d.mkdir(exist_ok=True)
if (root/'stats.zip').is_file():
 with zipfile.ZipFile(root/'stats.zip')as z:
  for rel in z.namelist():
   if rel.lower().endswith(('.csv','.stl','.pdf')):
    path=d/Path(rel).name
    if not path.exists():path.write_bytes(z.read(rel))
# An optional reduced archive was checked for pixel integrity. It is not
# used or required for the 300-W results in validation 7.5.
if (root/'dwflw.tar.gz').exists():
 folder=root/'low';folder.mkdir(exist_ok=True)
 with tarfile.open(root/'dwflw.tar.gz')as t:
  rows={}
  for m in t:
   if m.name.endswith('.png')and m.isfile():
    name=Path(m.name).name
    if len(name)<160:(folder/name).write_bytes(t.extractfile(m).read())
   if m.name.endswith('/labels.csv'):labels=t.extractfile(m).read().decode().splitlines()
  for row in labels:
   a=row.split(',');name=Path(a[-1]).name
   f=folder/name
   p=[float(x)*112 for x in a[:196]]
   rows['w'+name.split('_')[0].zfill(4)]=dict(path=str(f),marks=list(zip(p[0::2],p[1::2])),dims=[112,112],flags=[int(x)for x in a[196:202]],pose=list(map(float,a[202:205])))
  write('low',dict(sorted(rows.items())))
folder=root/'wild';folder.mkdir(exist_ok=True)
with zipfile.ZipFile(root/'d300.zip')as z:
 rows={}
 for name in sorted(z.namelist()):
  if not name.endswith('.pts'):continue
  data=z.read(name).decode().split('{')[1].split('}')[0].strip()
  points=[[float(x)-1 for x in r.split()] for r in data.splitlines() if r.strip()]
  assert len(points)==68 and all(len(p)==2 for p in points)
  pic=name[:-3]+'png';filename=Path(pic).name;f=folder/filename
  if not f.exists():f.write_bytes(z.read(pic))
  with f.open('rb')as img:w,h=struct.unpack('>II',img.read(24)[16:24])
  rows[f.stem]=dict(path=str(f),marks=points,dims=[w,h])
 write('wild',rows)
