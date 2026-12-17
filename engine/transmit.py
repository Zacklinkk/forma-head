"""Couplings for the reduced volumetric rig. Distance and elastic units are model units."""
from geom import *
from scipy.sparse.linalg import splu
import itertools
def hard_targets(pts,p,ids,active,fields):
 # Downsample each support separately. Preserve separate dental arches. Soft ties at
 # nasal cartilage and sutures allow local morphing. The mandibular condyles are
 # never welded to the temporal bones.
 a=(pts[:,0]>=0)&(active>.003)
 use=((ids<=26)|((ids>=31)&(ids<=58)))&(p[:,0]>=-.1)&(p[:,2]>-112)&(p[:,1]<90)
 q=p[use];k=ids[use]
 _,sel=np.unique(np.c_[np.round(q/3.12).astype(int),k],axis=0,return_index=True)
 q=q[sel];k=k[sel]
 tree=cKDTree(q)
 i,j=tree.query_pairs(5.85,output_type='ndarray').T
 dist=np.linalg.norm(q[i]-q[j],axis=1)
 side=(k==21)|((k>=45)&(k<=58))
 own=(k[i]==k[j])
 sutures=(k[i]<=20)&(k[j]<=20)
 nasal=((k[i]>=22)&(k[i]<=26))|((k[j]>=22)&(k[j]<=26))
 dental=(k[i]>=31)|(k[j]>=31)
 # Prevent the cheek, teeth and condyle from being welded simply by proximity.
 sockets=(dental&(np.isin(k[i],[11,12,21])|np.isin(k[j],[11,12,21])))
 w=np.where(own,1.,np.where(sutures,1.4,np.where(nasal,.64,np.where(sockets,.93,0.))))
 w*=np.exp(-.5*(dist/3.54)**2)*np.where(own,1.,smooth(4.22,2.7,dist))
 w[side[i]!=side[j]]=0.
 d=csr_matrix((w,(i,j)),(len(q),len(q)));d=d+d.T;d.eliminate_zeros()
 L=diags(np.ravel(d.sum(1)))-d
 coef=splu((eye(len(q))+.26*L).tocsc(),permc_spec='MMD_AT_PLUS_A',diag_pivot_thresh=0)
 fq=q.copy();fq[:,0]=abs(fq[:,0])
 local=fields(fq)
 D=np.stack(list(local.values()),-1)
 # Mental length and projection change the mandibular symphysis, not tooth length.
 tooth=k>=31
 for jn,name in enumerate(local):
  if name in ('chin','chinWidth','chinOut','jawArc','jawDrop','lowerFace'):
   D[tooth,:,jn]*=.14
  if name in ('nasal','bridge','alar','rotation','tip'):
   D[tooth,:,jn]*=.09
  if name in ('nasal','tip','alar','rotation'):
   D[k<15,:,jn]*=.65
  if name in ('malar','zygoma','browBone','orbit','spacing','maxilla'):
   D[side,:,jn]*=.035
  if name in ('chin','chinWidth','chinOut','jawArc','jawDrop','mandible'):
   D[~side,:,jn]*=.04
 D=coef.solve(D.reshape(len(q),-1)).reshape(D.shape)
 ds,ix=tree.query(pts[a],k=4)
 # An interpolation restricted to the nearest side of the articulation.
 wq=np.exp(-.21*ds**2)*(side[ix]==side[ix[:,:1]])
 wq/=np.maximum(1e-10,wq.sum(1,keepdims=True))
 v=np.sum(D[ix]*wq[...,None,None],axis=1)
 field=fields(pts)
 for jn,name in enumerate(field):
  # A small positional term smooths the nearest-support tessellation.
  blend=.72 if name in ('tip','alar','rotation','nasal','bridge')else .65
  if name=='maxilla':blend=.83
  field[name][a]=mix(field[name][a],v[...,jn],blend)
  field[name][:,0]*=smooth(0,4.,pts[:,0])
 stats={'supportPoints':len(q),'edges':int(d.nnz//2),'sutureLinks':int(np.sum((w>0)&~own&sutures)),'socketLinks':int(np.sum((w>0)&~own&sockets)),'cartilageLinks':int(np.sum((w>0)&~own&nasal)),'weldedTMJ':int(np.sum((w>0)&(side[i]!=side[j])))}
 print('Hard contact',stats,flush=True)
 return field,stats
def passive(pts,p,ids,h):
 # Couple passive muscle stretches in the FEM domain along sample chains on the
 # actual atlas surfaces. Distinct insertions are compliant, instead of one fixed corner.
 import actuators
 anchors=actuators.endpoints(p,ids)
 aux=[
  (92,(34,-56,-19),(26,-65,6)),(92,(34,-76,-19),(29,-69,7)),
  (96,(2,-59,20),(29,-66,9)),(96,(2,-79,18),(29,-69,8)),
  (98,(28,-93,-6),(30,-70,8)),(100,(28,-96,-1),(13,-74,12)),
  (102,(9,-94,6),(4,-79,11)),(74,(20,-7,8),(42,-9,9)),
  (76,(19,-2,7),(44,-1,8))]
 for i,u,v in aux:
  anchors.append(dict(part=i,head=actuators.snap(p,ids,i,u),tail=actuators.snap(p,ids,i,v)))
 tree=cKDTree(pts);joint=[];links=[];origins=[]
 def link(i,j,k,slip):
  if i==j:return
  q=pts[i]-pts[j];d=np.linalg.norm(q)
  if d>h*4.1:return
  u=q/d
  links.append((i,j,k*h*(np.outer(u,u)+slip*np.eye(3))))
 for spec in anchors:
  i=spec['part'];src=p[spec['head']];dst=p[spec['tail']]
  u=np.linspace(0,1,max(4,int(np.linalg.norm(src-dst)/2.6)))
  target=src[None,:]*(1.-u[:,None])+dst[None,:]*u[:,None]
  muscle=p[ids==i]
  # Blend a chord with the closest actual fibre surface at each sample.
  q=.28*target+.72*muscle[cKDTree(muscle).query(target)[1]]
  dist,ix=tree.query(q)
  if i in (68,70,72,78,82,84,86,88,90,98,100,102,106,108):origins.append(ix[0])
  if i in (82,90,92,94,96,98):joint.extend(ix[-2:].tolist())
  for j,k in zip(ix,ix[1:]):link(j,k,2.18,.105)
 group=sorted(set(joint))
 for i,j in itertools.combinations(group,2):
  ds=np.linalg.norm(pts[i]-pts[j])
  if ds<10.5:link(i,j,1.43*np.exp(-ds**2/93.),.26)
 A=np.array([a[0] for a in links]);B=np.array([a[1] for a in links])
 K=np.stack([a[2] for a in links])
 T=sparse(np.arange(len(A)).repeat(2),np.c_[A,B].ravel(),np.tile([1.,-1.],len(A)),(len(A),len(pts)))
 from scipy.sparse import kron,bsr_matrix
 D=bsr_matrix((K,np.arange(len(A)),np.arange(len(A)+1)),shape=(3*len(A),)*2)
 R=kron(T,eye(3),format='csr')
 diag=np.zeros(len(pts));diag[origins]=3.88*h
 stats=dict(chains=len(anchors),pairs=len(A),sharedInsertionNodes=len(group),origins=len(set(origins)))
 print('Passive fibres',stats,flush=True)
 return R.T@D@R+diags(np.repeat(diag,3)),diag,stats
def expansion(pts,conn,cen,p,ids,sd,h):
 # Distribute virtual work from pressure (integral of p * divergence of u) to
 # all four nodes of the six tetrahedra in every cell. Opposite faces cancel
 # across the interior of the expanded region.
 from adipose import regions
 bits=np.array(list(itertools.product(range(2),repeat=3)),int)
 local_grad=np.zeros((8,3))
 for perm in itertools.permutations(range(3)):
  j=[0];a=0
  for k in perm:a+=1<<(2-k);j.append(a)
  local_grad[j]+=np.linalg.inv(np.c_[np.ones(4),bits[j]*h])[1:].T*(h**3/6.)
 def scatter(P):
  result=np.zeros_like(pts)
  for j in range(8):np.add.at(result,conn[:,j],P[:,None]*local_grad[j])
  result[:,0]*=smooth(0.,8.,pts[:,0]);return result
 x,y,z=cen.T;g=gauss
 pad_mask=(ids>=250)&(ids<=253)
 d,j=cKDTree(p[pad_mask]).query(cen)
 ref=p[pad_mask][j]
 # Overlap a broad superficial field and deeper buccal support. Spread inferiorly
 # through the lower cheek and superiorly across the malar transition.
 front=smooth(-57.,-8.,z)
 reach=smooth(14.,34.,x)*smooth(-114.,-86.,y)*smooth(-2.,-27.,y)*smooth(-55.,-30.,z)
 depth=g(sd+4.9,5.4)*smooth(3.3,-.55,sd)
 profile=.74*g(x-43.,27.,y+48.,32.,z-6.,36.)+.28*g(x-51.,25.,y+66.,28.,z+14.,34.)
 volume=depth*profile*reach*(.38+.62*g(d,14.))
 return scatter(volume),int((volume>.015).sum())

