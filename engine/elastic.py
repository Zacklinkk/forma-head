"""Small-strain volumetric extension of bony and cartilage edits.

A regular material grid clipped to a band near the facial surface, split into
conforming P1 tetrahedra. Static modes are solved in the reference pose and
interpolated in the browser. Coefficients are artistic, not clinical tissue constants.
"""
from geom import *
import itertools,time
from scipy.sparse.linalg import splu
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from scipy.sparse import coo_matrix
def modes(p):
 x,y,z=p.T
 # Dirichlet targets for the medial half. Each key represents a distinct support change.
 d={}
 def drive(key,dx=0,dy=0,dz=0):
  a=np.broadcast_arrays(dx,dy,dz,x)
  d[key]=np.array(a[:3]).T
 r=gauss(x,20,y+28,24,z-28,16)
 alar=gauss(x-13,13,y+41,11,z-24,12)
 dome=gauss(x,14,y+36,13,z-35,13)
 root=gauss(x,11,y+10,18,z-21,10)
 nr=smooth(5,18,z)*smooth(-61,-42,y)*smooth(20,-5,y)
 drive('nasal',dx=x*.195*r+x*.101*alar,dy=-3.15*dome-1.15*alar,dz=3.6*r+3.85*dome+.48*alar)
 drive('bridge',dx=x*.079*root,dy=.65*root,dz=6.2*root+1.66*gauss(x,11,y+20,15,z-26,12))
 drive('tip',dx=-.11*x*dome,dy=-.8*dome,dz=7.65*dome)
 drive('alar',dx=x*.359*alar,dy=-.59*alar,dz=.9*alar)
 drive('rotation',dy=(z-11)*.26*dome,dz=-(y+35)*.193*dome)
 # Midface and periorbital support.
 arch=gauss(x-46,21,y+24,22,z+4,31)*smooth(2,25,x)
 arch2=gauss(x-54,21,y+26,25,z+22,30)*smooth(8,34,x)
 drive('malar',dx=.97*arch,dy=6.65*arch,dz=5.46*arch)
 drive('zygoma',dx=8.9*arch2,dy=1.6*arch2,dz=1.9*arch2)
 brow=gauss(x-23,24,y-16,13,z-13,17)
 drive('browBone',dy=1.15*brow,dz=5.9*brow)
 orbit=gauss(x-32,17,y,14.5,z-1,18)*smooth(0,11,x)
 drive('orbit',dx=(x-32)*.237*orbit,dy=(y+1)*.174*orbit,dz=.3*orbit)
 drive('spacing',dx=5.6*gauss(x-32,23,y,23,z-3,20)*smooth(0,20,x))
 drive('maxilla',dz=6.5*gauss(x,32,y+53,23,z-13,21))
 # Gonion, symphysis and cranial width.
 angle=gauss(x-45,20,y+70,26,z+35,28)*smooth(3,25,x)
 ment=gauss(x,24,y+98,21,z-6,24)
 drive('mandible',dx=11.4*angle,dy=-2.25*angle,dz=-.45*angle)
 drive('jawDrop',dy=-9.1*angle,dz=2.6*angle)
 drive('chin',dy=-10.9*ment,dx=.032*x*ment,dz=.78*ment)
 # Local mental tubercle width, isolated from both the jaw angle and vertical length.
 mental_arc=gauss(x-17,18,y+101,14,z-2,19)*smooth(0,19,x)
 drive('chinWidth',dx=7.25*mental_arc,dy=-2.5*mental_arc,dz=.61*mental_arc)
 # Lateral body of mandible, joining the cheek to the mental tubercle.
 body=gauss(x-41,17,y+78,18,z+11,26)*smooth(9,30,x)
 drive('jawArc',dx=6.7*body,dy=-4.6*body,dz=1.77*body)
 drive('chinOut',dy=-1.21*ment,dz=9.87*ment)
 drive('lowerFace',dx=.143*x*smooth(0,-67,y)*smooth(-136,-96,y)*smooth(-87,-46,z))
 drive('width',dx=.11*x*gauss(x-54,37,y+7,65,z+24,48))
 return d
def element(h,nu=.34):
 # lambda and shear modulus in model units.
 mu=1.;lam=2*mu*nu/(1-2*nu)
 bits=np.array(list(itertools.product(range(2),repeat=3)),int)
 K=np.zeros((24,24))
 for perm in itertools.permutations(range(3)):
  ids=[0];a=0
  for j in perm:a+=1<<(2-j);ids.append(a)
  e=bits[ids]*h
  g=np.linalg.inv(np.c_[np.ones(4),e])[1:].T
  for i,j in itertools.product(range(4),repeat=2):
   r=ids[i]*3;s=ids[j]*3
   K[r:r+3,s:s+3]+=(h**3/6)*(mu*np.eye(3)*np.dot(g[i],g[j])+mu*np.outer(g[j],g[i])+lam*np.outer(g[i],g[j]))
 assert np.max(np.abs(K-K.T))<1e-7 and np.linalg.eigvalsh(K).min()>-1e-7
 return bits,K
def solve(h=3.35):
 import igl,actuators
 from envelope import closed
 t=time.time()
 A=np.load('build/atlas.npz');skinfile=np.load('build/p0.npz')
 skin=skinfile['p'];s,v=closed(skin,skinfile['f'])
 p=A['p'];ids=A['id']
 hard=(ids<=26)|((ids>=31)&(ids<59))
 boneFaces=A['f'][hard[A['f'][:,0]]]
 boneTree=cKDTree(p[hard])
 def distance(q):
  return igl.signed_distance(np.ascontiguousarray(q,dtype='f8'),s,v,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0]
 off=np.array([0.,-41.*h,-29.*h])
 dims=np.array([29,67,46])
 bits,K=element(h)
 ijk=np.indices(dims-1).reshape(3,-1).T;cen=off+(ijk+.5)*h
 bd=boneTree.query(cen)[0]
 sd=distance(cen)
 # Voxelized thin band, bounded by the outer shell plus a half-cell collar for stable interpolation.
 retained=(sd<.74*h)&((sd>-21.4)|((sd>-32.0)&(bd<6.9)))
 ijk=ijk[retained];cen=cen[retained];sd=sd[retained]
 # Piecewise relative shear stiffness per cell. Attachment, muscle, padding and thin
 # superficial tissue get different numerical properties. No patient-specific constants.
 pad=cKDTree(p[ids>=250]).query(cen)[0]
 muscle=cKDTree(p[(ids>=68)&(ids<=115)]).query(cen)[0]
 layer=np.zeros(len(cen),dtype='i4')
 layer[muscle<3.3]=1
 layer[pad<2.45]=2
 layer[sd>-.91]=3
 stiffness=np.choose(layer,[.90,1.42,.49,1.69])
 und,conn=compact(np.ravel_multi_index((ijk[:,None,:]+bits[None]).transpose(2,0,1),dims))
 pts=off+np.array(np.unravel_index(und,dims)).T*h
 dof=(conn[:,:,None]*3+np.arange(3)).reshape(-1,24)
 I,J=np.nonzero(np.abs(K)>1e-8)
 print(len(conn),'hexahedra',len(pts),'nodes',len(I),'nnz/element',flush=True)
 KL=coo_matrix(((stiffness[:,None]*K[I,J]).ravel(),(dof[:,I].ravel(),dof[:,J].ravel())),(pts.size,)*2).tocsr()
 KL.eliminate_zeros()
 bd=np.sqrt(igl.point_mesh_squared_distance(pts,p,boneFaces.astype('i8'))[0])
 x,y,z=pts.T
 support=72*smooth(5.24,.85,bd)
 # Fine tethering near the nasal tip and mobile nasal cartilage.
 support*=mix(1,1.7,gauss(x,18,z-29,16,y+35,18))
 edge=1.-smooth(-95,-69,z)*smooth(81,56,y)*smooth(-136,-112,y)
 # Diagonal constraints for a fixed base and sagittal symmetry.
 diag=np.repeat((support+edge*46+.027)[:,None],3,1)
 diag[x<1e-4,0]+=4000.
 KL=KL+diags(diag.ravel())
 import transmit
 d,bs=transmit.hard_targets(pts,p,ids,support,modes)
 passive,attached,ms=transmit.passive(pts,p,ids,h)
 KL=(KL+passive).tocsr();KL.eliminate_zeros()
 support+=attached

 # RHS group 1 is the support change. Group 2 drives localized muscle loads and pad pressure.
 act=actuators.attraction(pts,p,ids)
 act['cheekFill'],count=transmit.expansion(pts,conn,cen,p,ids,sd,h)
 actuators.LOADS['cheekFill']=5.9
 B=np.stack([a*support[:,None] for a in d.values()]+list(act.values()),-1).reshape(pts.size,-1)
 print('factorizing',KL.shape,KL.nnz,'t',round(time.time()-t,1),flush=True)
 LU=splu(KL.tocsc(),permc_spec='MMD_AT_PLUS_A',diag_pivot_thresh=0,options=dict(SymmetricMode=True))
 print('solving',LU.nnz,'t',round(time.time()-t,1),flush=True)
 val=LU.solve(B)
 err=np.linalg.norm(KL@val-B)/np.linalg.norm(B)
 print('relative residual',err)
 val=val.reshape(len(pts),3,-1)
 actuators.normalise(val[:,:,len(d):],list(act),pts,distance(pts))
 # Smoothly extend values into ghost cells for continuous trilinear sampling.
 ind=np.full(np.prod(dims),-1,dtype='i4');ind[und]=np.arange(len(pts))
 mask=ind.reshape(dims)<0
 dist,nearest=distance_transform_edt(mask,return_indices=True)
 mode=val[ind.reshape(dims)[tuple(nearest)]]
 mode*=smooth(5.7,.83,dist)[...,None,None]
 mode=gaussian_filter(mode,(.51,.51,.51,0.,0.))
 mode[0,:,:,0,:]=0
 # field packed as C x X x Y x Z x 3.
 out=mode.transpose(4,0,1,2,3).astype('f4').copy()
 np.savez('build/elastic.npz',modes=out[:len(d)],h=h,off=off,dims=dims,keys=np.array(list(d)))
 np.savez('build/active.npz',modes=out[len(d):],h=h,off=off,dims=dims,keys=np.array(list(act)))
 np.savez('build/volume.npz',nodes=pts,conn=conn,materials=layer,cellCenters=cen)
 stats=dict(attachments=ms,links=bs,cheekHexahedra=count,elements=int(6*len(conn)),nodes=len(pts),dof=pts.size,step=h,poisson=.34,residual=err,keys=list(d),activations=list(act),tissueCells=dict(zip(('matrix','muscle','pads','skin'),np.bincount(layer).tolist())))
 writejson('build/elastic.json',stats)
 print('time',round(time.time()-t,1),flush=True)
 return stats
def sample(p,source='elastic'):
 D=np.load('build/'+source+'.npz')
 off=D['off'];h=D['h'];s=np.sign(p[:,0]);a=p.copy();a[:,0]=np.abs(a[:,0])
 u=((a-off)/h).T
 fields={}
 for k,M in zip(D['keys'],D['modes']):
  v=np.array([map_coordinates(M[...,j],u,order=1,mode='constant') for j in range(3)]).T
  v[:,0]*=s;fields[str(k)]=v
 return fields
if __name__=='__main__':
 solve()
 landmarks=np.array([[0,-35,39],[19,-41,21],[0,-10,21],[42,-24,16],[63,-22,-25],[32,0,16],[20,-2,14],[45,-1,10],[33,20,18],[0,-69,25],[0,-107,16],[50,-77,-34],[33,-52,16],[0,-50,24]],float)
 for k,v in sample(landmarks).items():print(k,' '.join(str(i)+':'+','.join(str(round(float(c),1)) for c in a) for i,a in enumerate(v) if np.linalg.norm(a)>.85))

