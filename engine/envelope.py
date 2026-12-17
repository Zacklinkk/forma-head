"""Exterior-envelope tests use temporary caps only for the four open rings.
No cap contributes to the render, the displayed depth probes or the muscles."""
from geom import *
import igl
from scipy.sparse.csgraph import connected_components
def boundaries(f):
 edges=igl.boundary_facets(np.ascontiguousarray(f,dtype='i8'))[0]
 succ=dict(edges)
 assert len(succ)==len(edges)
 loops=[]
 while succ:
  start=next(iter(succ));k=start;ring=[]
  while k in succ:
   ring.append(k);k=succ.pop(k)
  assert k==start
  loops.append(np.array(ring))
 return loops
def closed(p,f):
 points=[p];faces=[f];n=len(p)
 for k in boundaries(f):
  # Caps are measurement aids across the conjunctival and oral openings and
  # lower torso boundary. Do not close the mouth when deriving labial contact.
  center=p[k].mean(axis=0)
  if center[1]<-178:center[1]=-281
  if abs(center[0])>10. and center[1]>-26:center[2]=15.36
  if abs(center[1]+70)<5:center[2]=20.84
  points.append(center[None,:]);faces.append(np.c_[np.roll(k,-1),k,np.full(len(k),n)])
  n+=1
 q=np.concatenate(points);g=np.concatenate(faces).astype('i8')
 assert not len(igl.boundary_facets(g)[0])
 return q,g
def evaluate(p,f,a,ids,log=True):
 q,g=closed(p,f)
 d0,j0=cKDTree(q).query(a)
 mask=(a[:,1]>-118.)&(a[:,2]>-140.)&(d0<29.)
 ix=np.where(mask)[0];d=np.full(len(a),-100.)
 sd,j,h,n=igl.signed_distance(np.ascontiguousarray(a[mask],dtype='f8'),q,g,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
 d[mask]=sd
 # Count only the real surface triangles as external contact.
 cap=np.zeros(len(a),bool);cap[ix[j>=len(f)]]=True
 field=(a[:,1]>-118)&(a[:,2]>-140.)&~cap
 out={}
 for k in np.unique(ids[field]):
  cond=(ids==k)&field
  u=int(np.sum(d[cond]>.01))
  if log and (u or (k in [0,9,21,22,23,74,76,80,82,96,106])):print('part',k,cond.sum(),u,'%.2f'%(-d[cond].max()),a[np.flatnonzero(cond)[d[cond].argmax()]].round(1))
  out[int(k)]=dict(n=int(cond.sum()),penetrating=u,clearance=round(min(29.,float(-np.max(d[cond]))),3))
 if log:print('sampled',np.sum(field),'outside',np.sum((d>.01)&field),'near a cap',np.sum(cap),'cap only outside',np.sum((d>.01)&cap))
 return out,d,cap
if __name__=='__main__':
 from strata import mesh_load
 p,f,a,af,ids=mesh_load()
 print([len(t)for t in boundaries(f)])
 result=evaluate(p,f,a,ids)

