"""Track the exact vertices of the inferred pads and the underlying mandible."""
from geom import *
from strata import Surface
import trimesh
def extra(p,f,a,af,ids,look):
 pads=np.load('build/padmap.npz')
 choices=[('jawBorder','下颌缘','下颌下缘至皮肤',[46,-91,-22],256,['jawEdge','jowl','mandible','masseter','jaw']),
          ('belowChin','颏下','颏下至皮肤',[7,-117,-14],258,['submental','neckTension','neckFront','chinOut','jaw']),
          ('cheekPad','下颊','下颊软垫厚度',[44,-59,6],252,['cheekFill','buccalPad','cheekLower','smile']),
          ('malarFat','颧前','颧前软垫厚度',[44,-24,16],250,['malarPad','malar','cheekFill','smile']),
          ('lowerPad','颌旁','下颌旁软垫厚度',[48,-85,-32],256,['jowl','jawEdge','ramus','jaw']),
          ('underPad','颏下垫','颏下软垫厚度',[2,-117,-19],258,['submental','neckTension','jaw'])]
 jaw=Surface(a,af[ids[af[:,0]]==21])
 out=[]
 for key,title,label,pos,id0,controls in choices:
  idx=pads[str(id0)]
  outer,inner=np.split(np.where(ids==id0)[0],2)
  depth=np.linalg.norm(a[outer]-a[inner],axis=1)
  dist=np.linalg.norm(p[idx]-pos,axis=1)
  k=int(np.argmin(dist-.91*depth))
  pid=id0
  if key in ('belowChin','jawBorder'):
   b=p[idx[k]]
   _,j,q=jaw.closest(b[None,:])
   h=q[0];tri=jaw.f[j[0]]
   w=trimesh.triangles.points_to_barycentric(a[tri][None,:,:],q)[0]
   start=['atlas',look[tri].tolist(),np.round(w,6).tolist()]
   end=['skin',[int(idx[k])],[1]];pid=21
  else:
   h=a[inner[k]];b=a[outer[k]]
   start=['atlas',[int(look[inner[k]])],[1]]
   end=['atlas',[int(look[outer[k]])],[1]]
  out.append(dict(id=key,title=title,label=label,pid=pid,axis=0 if key in ('belowChin','underPad')else 1,origin=start,end=end,controls=controls,atRest=round(float(np.linalg.norm(h-b)),3),pad=pid>=250))
 return out
