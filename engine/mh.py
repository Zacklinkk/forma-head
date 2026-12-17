from pathlib import Path
import numpy as np
from collections import defaultdict
P=Path('source/head')
def read():
 v=[];uv=[];q=defaultdict(list);u=defaultdict(list)
 for line in (P/'base.obj').read_text().splitlines():
  if line.startswith('v '):v.append(list(map(float,line.split()[1:])))
  elif line.startswith('vt '):uv.append(list(map(float,line.split()[1:])))
  elif line.startswith('g '):group=line.split()[1]
  elif line.startswith('f '):
   ii=[tuple(int(x)-1 for x in p.split('/') if x) for p in line.split()[1:]]
   q[group].append([i[0] for i in ii]);u[group].append([i[1] for i in ii])
 return np.array(v)*100,np.array(uv),{k:np.array(a) for k,a in q.items()},{k:np.array(a) for k,a in u.items()}
v0,uv,q,uq=read()
def morph(name):
 d=np.zeros_like(v0)
 b=np.loadtxt(P/(name+'.target'),ndmin=2)
 if len(b): d[b[:,0].astype(int)] = b[:,1:]*100
 return d
v=v0+morph('asian-male-young')
def centroid(k):return v[np.unique(q[k])].mean(axis=0)
origin=(centroid('joint-l-eye')+centroid('joint-r-eye'))/2
v-=origin
if __name__=='__main__':
 print('size',v.shape,uv.shape,q['body'].shape,'origin',origin)
 for k in q:
  if k.startswith('helper') or any(s in k for s in ['eye','jaw','head','mouth','tongue','neck','ear','teeth','lid']):
   tr=v[np.unique(q[k])]
   print(k,len(tr),tr.mean(axis=0).round(2),tr.min(axis=0).round(2),tr.max(axis=0).round(2))
 print('max',v[:13380].max(axis=0));print('front',v[(v[:,1]>-150)&(v[:,1]<150)].max(axis=0))

