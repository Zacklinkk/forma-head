"""Vertex and midpoint contact of long guides with the posed yoke and shirt."""
import os
from strata import *
root=Path('build')/os.getenv('SERIES','poses')
sf=np.fromfile(root/'shirt.F','u4').reshape(-1,3).astype('i4')
res={}
for row in json.load(open(root/'poses.json')):
 tag=row['tag']
 if row['id']<7 or not (root/(tag+'.drape')).exists(): continue
 s=np.fromfile(root/(tag+'.shirt'),'f4').reshape(-1,3).astype('f8')
 data=np.fromfile(root/(tag+'.drape'),'f4').reshape(-1,6).astype('f8')
 if len(data)==0:continue
 q=data[:,:3]
 n=norm(s,sf)
 group=np.arange(len(s))//164
 sg=np.sign(np.median((n*(s-[0,-246,-94])).sum(1)[group>12]))
 d,j,target=Surface(s,sf).closest(q)
 u=(n[sf[j]].mean(axis=1)*(q-target)).sum(1)*sg
 g=group[sf[j]].mean(1)
 # Exclude the turned-in ribbing and the bottom closure of the bust.
 b=(g>=5.)&(g<24.)
 if not b.any():continue
 b&=q[:,1]<-113
 if not b.any():continue
 i=np.argmin(np.where(b,u,1e4))
 r=dict(points=int(b.sum()),inside05=int(((u<-.5)&b).sum()),inside2=int(((u<-2)&b).sum()),minGap=round(float(u[i]),3),
        group=round(float(g[i]),2),where=data[i].round(1).tolist())
 res[tag]=r
 print(tag,*r.values(),flush=True)
writejson('qa/'+os.getenv('DRAPE','drape')+'.json',res)
