"""Fixed pose and expression. Separate representation error from fitting error."""
import numpy as np,igl,json
from pathlib import Path
base=Path('build/v75/seed74')
F=np.fromfile(base/'indices','i').reshape(-1,3)
anchor=json.loads(Path('build/photo-anchors.json').read_text())
idx=np.array(anchor['idx']);w=np.array(anchor['weights'])
def areas(P):
 T=P[F]
 A=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)
 weights=np.bincount(F.ravel(),np.repeat(A/6,3))
 return weights
def trial(key):
 P=np.fromfile(base/(key+'-single'),'f').reshape(-1,3).astype('d')
 W=areas(P);ref=P
 T,L=igl.loop(P,F,1)
 A=(P[idx]*w[:,:,None]).sum(1)[:478]
 x,y,z=P.T;x=abs(x)
 mask={'upper':(y>18)|((y> -49)&(z< -116)),'face':(y<=45)&(y> -112)&(z> -29),'ears':(z< -46)&(z> -115)&(x>66)&(y<17)&(y> -50),'mouth':(y< -48)&(y> -90)&(x<34)&(z>9),'cheek':(x>30)&(y< -14)&(y> -72)&(z> -22)}
 out={}
 # Measure error of the coarser triangulation against 125k original pts,
 # and distance from the original to a real Loop-refined mesh. No refit.
 for name in ['loop','dec50','dec10','linear']:
  if name=='loop':S,G=T,L
  elif name=='linear':S,G=igl.upsample(P,F,1)
  else:S,G,_,_=igl.decimate(P,F,{'dec10':20000,'dec50':100000}[name])
  if not len(S):raise ValueError('decimate')
  dist=igl.point_mesh_squared_distance(np.vstack((P,A)),S,G.astype('i'))[0].clip(min=0)**.5
  raw=dist[:len(P)];da=dist[len(P):]
  out[name]={'size':[len(S),len(G)],'marks':[round(float(v),6)for v in [da.mean(),np.percentile(da,95),da.max()]],'zones':{}}
  for k,m in mask.items():
   d=raw[m];out[name]['zones'][k]=[round(float(v),6)for v in [np.average(d,weights=W[m]),np.percentile(d,95),d.max()]]
  print(key,name,len(S),out[name]['marks'],[a[0]for a in out[name]['zones'].values()],flush=True)
 return out
out={k:trial(k)for k in ['R1','R2','R3']}
Path('qa/v75/density.json').write_text(json.dumps(out,indent=2))

