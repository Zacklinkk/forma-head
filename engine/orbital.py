"""Material correspondences for palpebral fibres inside the moving eyelid.
The measured rest offsets to each true three-vertex skin patch are preserved.
"""
from geom import *
from strata import Surface
import trimesh
def eyelid(a,ids):
 # Include the distal levators as well as the surrounding orbicularis.
 # The proximal sections stay in the orbit, clear of the moving lid.
 mask=np.isin(ids,[74,75,76,77,148,149])
 idx=np.flatnonzero(mask)
 skin=np.load('build/p0.npz');p=skin['p'];f=skin['f']
 d,j,q=Surface(p,f).closest(a[idx])
 I=f[j];b=trimesh.triangles.points_to_barycentric(p[I],q)
 b=np.nan_to_num(b,0.).clip(0.,1.);b/=np.maximum(.01,b.sum(1))[:,None]
 weight=np.where(ids[idx]>=148,smooth(7.2,2.65,d),smooth(5.4,1.74,d))
 normals=unit(a[idx]-q)
 valid=weight>.012
 links=np.c_[idx,I]
 data=np.c_[b,weight]
 print('Anchors below lids',int(valid.sum()),'rest gap',np.percentile(d[valid],[0,50,100]).round(2))
 return dict(lidNodes=links[valid].astype('u4'),lidMix=data[valid].astype('f4'))

