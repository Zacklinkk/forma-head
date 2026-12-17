"""Check the shoulder cloth relative to the material's unposed version."""
from pathlib import Path
import numpy as np,json,sys
P=Path('build')
def read(folder,name,ext='.shirt'):
 return np.fromfile(P/folder/(name+ext),'f4').reshape(-1,3).astype(float)
def assess(folder):
 q=P/folder
 F=np.fromfile(q/'shirt.F','u4').reshape(-1,3)
 F=F[(np.min(F//164,axis=1)>=2)&(np.max(F//164,axis=1)<=23)]
 e=np.unique(np.sort(np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],axis=1),axis=0)
 def length(p):
  return np.linalg.norm(p[e[:,0]]-p[e[:,1]],axis=1)
 stats={}
 for name,*_ in json.load(open(q/'cases.json')):
  a=read(folder,name,'.rest')
  b=read(folder,name)
  d=np.linalg.norm(b-a,axis=1).reshape(-1,164)
  ratios=length(b)/np.maximum(length(a),.001)
  stats[name]={'rolled':float(d[:10].max()),'panel':float(d[10:16].max()),'outside':float(d[16:].max()),'expansion':float(ratios.max()),'shrink':float(ratios.min()),
    'bad':int(((ratios<.6)|(ratios>1.6)).sum())}
 print(folder)
 for k in stats[name]:
  arr=np.array([v[k]for v in stats.values()])
  print(k,np.percentile(arr,[0,50,90,100]).round(3).tolist(),list(stats)[arr.argmax()])
 (Path('qa')/(folder+'-strain.json')).write_text(json.dumps(stats,indent=2))
for key in sys.argv[1:]:
 assess(key)
