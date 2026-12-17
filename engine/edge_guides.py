"""Anchor markings and hairs directly to the fitted skin triangles."""
from geom import *
from envelope import boundaries
def surface(rig):
 p,f=rig
 n=norm(p,f);x,y,z=p.T;a=abs(x)
 # Six-point upper eyelid arc from the fitted rest surface. A sparse set of anchors
 # is interpolated across the moving eyelid so lashes follow both blink and eye shaping.
 samples=np.array([[20.9,.19,15.8],[23.,1.33,16.8],[26.2,2.71,17.6],[29.5,3.28,18.1],[32.6,3.43,18.0],[35.,3.23,17.64],[38.,2.87,17.1],[41.,2.04,16.],[43.8,.9,14.8]])
 from scipy.interpolate import PchipInterpolator
 from strata import Surface
 import trimesh
 curve=PchipInterpolator(samples[:,0],samples[:,1:])
 xq=np.linspace(samples[0,0],samples[-1,0],71)
 u=np.c_[xq,curve(xq)]
 s=Surface(p,f)
 anchors=[]
 for sign in [-1,1]:
  d,j,q=s.closest(u*[sign,1,1])
  ij=f[j]
  w=trimesh.triangles.points_to_barycentric(p[ij],q)
  anchors.append(np.column_stack((ij,np.round(w,5))).tolist())
 rings=boundaries(f)
 return dict(lashes=anchors,lipLoop=next(a.tolist()for a in rings if len(a)==152),lids=[a.tolist()for a in rings if len(a)==112])
def couple(p,M,ids=None):
 from elastic import sample
 a=sample(p,'active')
 x,y,z=p.T;ax=abs(x)
 # Blend measured fibre-aligned response with the high-frequency lip/eyelid correctives.
 for key in ('raise','smile','wide','knit','sneer','flare','masseter'):
  t={'raise':.57,'smile':.392,'wide':.291,'knit':.63,'sneer':.48,'flare':.43,'masseter':.66}[key]
  fall=np.ones(len(p))
  if key in ('smile','wide','flare','sneer'):
   fall=1.-.78*gauss(x,17,y+70,10,z-22,8)
  if key in ('raise','knit'):
   fall=1.-.96*gauss(ax-32,18.,y,8.,z-14,11)
  if ids is not None:
   t=.75 if key!='masseter' else .94
   if key=='masseter':pass
  M[key]=mix(M[key],a[key],(t*fall)[:,None])
  if ids is not None:
   # Origins and target muscle surfaces obey the near-field response, without
   # restricting the rest of the convergent insertion fan to those same fibres.
   bands={'smile':[82,83,84,85],'wide':[94,95],'raise':[68,69],'knit':[70,71,72,73],'flare':[78,79,86,87],'sneer':[88,89,90,91],'masseter':[106,107,108,109]}
   m=np.isin(ids,bands[key])
   M[key][m]=a[key][m]
 for k in ('malarPad','buccalPad','mentalPad','browPad'):
  M[k]=a[k].copy()
 # Muscle volume and overlying soft tissue are linked even when sculpting the cheek directly.
 M['cheekFill']=a['cheekFill'].copy()
 # Smooth the expansion away from the orbit and the two mobile lip margins.
 taper=1.-.8*gauss(x,16.,y+69.,10.,z-21.,10.)
 for k in ['cheekFill','malarPad','buccalPad']:
  M[k]*=taper[:,None]
 if ids is None:
  for k in ('malarPad','buccalPad'):M[k]*=.84
  M['smile']+=.20*gauss(ax-43.,20.,y+45.,15.,z-8.,22.)[:,None]*M['cheekFill']
 return M

