"""Tangential strain and bending regularization for skin displacement fields.

We solve for displacements u (never absolute positions). The resting curvature,
folds, crease and pore-scale relief survive. The medial lip sheet, jaw and cheeks
are welded; the two facing mucosal rims remain distinct topological boundaries.
"""
from geom import *
import igl,time
from scipy.sparse.linalg import splu
def fair_fields(P,F,masks,M,dry=False):
 t0=time.time();P=np.ascontiguousarray(P,dtype='f8');F=np.ascontiguousarray(F,dtype='i8')
 L=igl.cotmatrix(P,F).tocsr()
 # Degenerate long, skinny triangles near the oral seam must not dominate the solve.
 L.setdiag(0.);L.data=np.clip(L.data,0.,6.);L.eliminate_zeros()
 L=diags(np.asarray(L.sum(1)).ravel())-L
 A=igl.massmatrix(P,F,igl.MASSMATRIX_TYPE_BARYCENTRIC).diagonal().clip(.022,15)
 x,y,z=P.T;a=abs(x)
 bend=smooth(-65.,-28.,z)*smooth(69.,46.,a)*smooth(-123.,-88.,y)*smooth(-2.,-21.,y)
 mouth=smooth(28.,13.,np.abs(y+70.))*smooth(-2.,14.,z)*smooth(40.,25.,a)
 veil=(z>-61.)&(y< -4.)&(y> -124.)&(a<73.)
 # Massive tethers near the eyes and the nose. The perioral zone retains lip contact.
 nose=gauss(x,17.,y+38,16.,z-29.,16.)
 specs=[(['cheekFill','malarPad','buccalPad','mentalPad','masseter','temple'],6.7,3.56),
        (['joyPull','lipRaise','cheekRaise','smile','wide','round','sneer','openSoft','lipSupport','lowerCover','cornerLevel','lipSide','cheekLower','jawEdge','ramus','neckTension','speechRise','mouthWidth','submental','jowl','gonialShape'],3.2,1.77)]
 stats=[]
 for keys,r,g in specs:
  keys=[k for k in keys if k in M]
  if not keys:continue
  density=1.+8.4*nose+11.2*mouth+3.*(1.-bend)
  mass=A*density
  # L is the positive cotangent stiffness; L^T A^-1 L is the thin-plate term.
  radius=(1.-.62*mouth)
  B=L.T@diags((g*radius)**4/A)@L
  K=diags(mass)+r*r*L+B
  free=np.flatnonzero(veil)
  block=K[free,:].tocsr()
  # Dirichlet complement is held at the target displacement, not at a rest vertex.
  Aii=block[:,free].tocsc()
  factor=splu(Aii,permc_spec='MMD_AT_PLUS_A',diag_pivot_thresh=0,options=dict(SymmetricMode=True))
  err=0.
  for b in range(0,len(keys),3):
   ids=keys[b:b+3]
   vec=np.concatenate([M[k] for k in ids],axis=1).astype(float)
   goal=mass[free,None]*vec[free]
   fixed=vec.copy();fixed[free]=0.
   rhs=goal-block@fixed
   ret=factor.solve(rhs)
   err=max(err,float(np.linalg.norm(Aii@ret-rhs)/max(1e-8,np.linalg.norm(rhs))))
   for j,k in enumerate(ids):
    target=ret[:,j*3:j*3+3]
    # Cheek pressure is conserved approximately by correcting attenuation of the main patch.
    scale={'cheekFill':1.11,'malarPad':1.04,'buccalPad':1.025,'mentalPad':1.055,'masseter':1.05}.get(k,1.)
    M[k][free]=target*(1.+(scale-1.)*bend[free,None])
  stats.append(dict(n=len(free),controls=keys,membraneLength=r,bendLength=g,residual=err))
  print('membrane',len(free),keys,err,round(time.time()-t0,2),flush=True)
  del factor
 writejson('build/membrane.json',stats)
 return M

