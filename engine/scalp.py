"""Resample the actual upper face into a direction -> scalp distance field for the groom."""
from geom import *
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter
import json
s=np.load('build/p0.npz');o=np.load('build/ao.npy')
v=s['p'];x,y,z=v.T;X=abs(x)
# Prefer cortex under the ear root when projecting scalp.
m=(x>=-.02)&(y>-102)&(z<31)&(o>.28)&~((X>70)&(y<10)&(z<-46)&(z>-101))
center=[0.,12.,-74.]
radii=[73,97,102]
uvp=(v[m]-center)/radii
r=np.linalg.norm(uvp,axis=1);dirs=unit(uvp)
m=(r>.76)&(r<1.205)
dirs=dirs[m];r=r[m]
N=96;H=96
u,vv=np.meshgrid(np.linspace(0.,np.pi,N+1),np.linspace(-1.45,np.pi*.5,H+1),indexing='ij')
Q=np.array([np.sin(u)*np.cos(vv),np.sin(vv),np.cos(u)*np.cos(vv)]).T
Q=Q.transpose(1,0,2).reshape(-1,3)
dd,j=cKDTree(dirs).query(Q,k=9)
w=np.maximum(dd,.002)**-1.76;w/=w.sum(1,keepdims=True)
a=(r[j]*w).sum(1).reshape(u.shape)
a=gaussian_filter(a,.84)
# A smooth, thin interior shell is enough at the ear: avoid sampling the pinna itself.
a=np.where((u>1.26)&(u<1.8)&(vv<-.05)&(vv>-.73),np.minimum(a,.975),a)
a=gaussian_filter(a,.71)
data=np.round((a-1.)*10000).astype(int)
Path('src/lib/scalp.js').write_text('// Scalp samples derived from the fitted rest surface.\nexport const scalp='+json.dumps(data.ravel().tolist(),separators=(',',':'))+';\n')
for ang in range(0,181,15):print(ang,((a[round(ang*N/180),[20,30,40,50,60,70,80]]-1)*100).round(1))

