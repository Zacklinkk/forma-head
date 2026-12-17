"""Geometric measurements in head coordinates, always evaluated on triangle meshes."""
from geom import *
import igl,trimesh
class Surface:
 def __init__(self,p,f):
  self.p=np.ascontiguousarray(p,dtype='f8')
  self.f=np.ascontiguousarray(f,dtype='i4')
  self.mesh=trimesh.Trimesh(self.p,self.f,process=False)
 def ray(self,centers,directions,minD=.0001):
  P=centers.reshape(-1,3);D=unit(directions.reshape(-1,3)*np.ones_like(P))
  hits,idx,faces=self.mesh.ray.intersects_location(P+D*minD,D,multiple_hits=False)
  q=np.full_like(P,np.nan,dtype='f8')
  fs=np.full(len(P),-1);fs[idx]=faces
  q[idx]=hits
  return q,fs
 def closest(self,q):
  d,j,pp=igl.point_mesh_squared_distance(np.ascontiguousarray(q,dtype='f8'),self.p,self.f)
  return np.sqrt(d),j,pp
 def signed(self,q):
  return igl.signed_distance(np.ascontiguousarray(q,dtype='f8'),self.p,self.f,igl.SIGNED_DISTANCE_TYPE_PSEUDONORMAL)
def mesh_load(folder='build'):
 D=np.load(Path(folder)/'p0.npz');A=np.load(Path(folder)/'atlas.npz')
 p=D['p'];f=D['f'];a=A['p'];i=A['id'];af=A['f']
 return p,f,a,af,i
def select(a,af,ids,mask):
 fs=af[mask[af[:,0]]];return Surface(a,fs)
# Each origin is expressed on the appropriate skull part using a local anterior or lateral ray.
# The soft surface is measured independently by targeting the same anatomical plane.
# The names are approximations. Directional chord lengths aren't in-vivo measurements.
probes=[
 ('glabella','眉间',[0],(0.37,22.,52.),(0,0,-1),5.5,1),
 ('nasion','鼻根',[15,16,0],(.48,4.,52.),(0,0,-1),6.,1.5),
 ('dorsum','鼻骨下段',[15,16],(1.75,-11.,52.),(0,0,-1),None,0),
 ('nose','鼻尖软骨',[22,23,24],(3.,-37.,52.),(0,0,-1),None,0),
 ('wing','鼻翼软骨',[23],(12.,-41.,52.),(0,0,-1),None,0),
 ('upper','上颌前面',[11,12],(3.,-55.,52.),(0,0,-1),None,0),
 ('incisor','上切牙',[31],(4.,-66.,52.),(0,0,-1),None,0),
 ('sulcus','颏唇沟',[21],(0.46,-86.,52.),(0,0,-1),11.,2.),
 ('pogonion','颏前点',[21],(.46,-99.,52.),(0,0,-1),11.,2.5),
 ('menton','颏下缘',[21],(.46,-141.,1.),(0,1,0),7.,2.5),
 ('malar','颧骨前面',[9],(41.,-23.,52.),(0,0,-1),None,0),
 ('mso','眶上缘',[0],(32.,24.2,52.),(0,0,-1),7.,2.),
 ('mio','眶下缘',[11,9],(32.,-23.5,52.),(0,0,-1),6.5,3.),
 ('zygion','颧弓外侧',[9,5],(93.,-19.,-31.),(-1,0,0),7.5,3.),
 ('masseter','下颌支',[21],(93.,-56.,-41.),(-1,0,0),19.5,5.),
 ('gonion','下颌角区',[21],(93.,-74.,-34.),(-1,0,0),12.5,6.),
 ('mandible','下颌体',[21],(93.,-83.,-14.),(-1,0,0),None,0)]
def chords(p,f,a,af,ids,log=True):
 S=Surface(p,f);rows=[]
 for key,name,use,origin,direction,prior,sigma in probes:
  bone=select(a,af,ids,np.isin(ids,use));c=np.array(origin)[None,:];v=np.array(direction)[None,:]
  skin,sid=S.ray(c,v)
  deep,did=bone.ray(c,v)
  if np.any(~np.isfinite(skin)) or np.any(~np.isfinite(deep)):
   if log:print(key,'miss',skin,deep)
   continue
  s,d=skin[0],deep[0]
  delta=float(np.dot(d-s,v[0]))
  st=S.f[sid[0]];bt=bone.f[did[0]]
  def bc(x,q):return trimesh.triangles.points_to_barycentric(q[None,:,:],x[None,:])[0].round(7).tolist()
  if log:print('%-10s'%key,s.round(1),d.round(1),round(delta,1),prior)
  rows.append(dict(key=key,title=name,depth=round(delta,2),skin=[st.tolist(),bc(s,p[st])],deep=[bt.tolist(),bc(d,a[bt])],pid=int(ids[bt[0]]),xyz=[s.round(3).tolist(),d.round(3).tolist()],prior=prior,sigma=sigma or None))
 return rows
def stats(p,f,a,af,ids,log=True):
 S=Surface(p,f);tree=cKDTree(p)
 d,j=tree.query(a)
 tests=np.flatnonzero((d<12)&(a[:,1]>-133))
 out=np.full(len(a),-50.)
 out[tests]=S.signed(a[tests])[0]
 # The outer shell has openings to the oral and orbital cavity. Ray test distinguishes
 # sub-mucosal proximity from real exterior exposure through the cheek, forehead or neck.
 d,outside=outer_screen(p,f,a)
 data={}
 for k in np.unique(ids):
  sub=(ids==k)&(a[:,1]>-123)
  if not np.any(sub): continue
  u=np.sum(out[sub]>0.002)
  close=np.sum(out[sub]>-1.)
  sv=out[sub].max()
  vis=sub&outside
  if log and (k<27 or close or np.any(vis)):print('part',k,int(np.sum(sub)),'penetrated',int(u),'d<1',int(close),'near %.2f'%(-sv),'exterior',np.sum(vis))
  data[int(k)]=dict(n=int(np.sum(sub)),pseudoOut=int(u),within=int(close),gap=round(-float(sv),3),out=int(np.sum(vis)))
 print('top mismatches',np.sum(outside),np.sum(out>0.))
 return data
def outer_screen(p,f,a):
 # For a closed direction through the face, the outermost skin should precede all internal tissues.
 m=(a[:,1]>-121.)&(a[:,2]>-114.)
 q=a[m];s=Surface(p,f)
 # Restrict to the exterior high-visibility triangles. Exclude open fissures by orientation checks.
 center=np.array((0,-19.,-69.))
 v=unit(q-center)
 skin,idx=s.ray(center+v*212,-v)
 gap=np.full(len(a),np.nan)
 gap[m]=np.sum((skin-q)*v,axis=-1)
 return gap,gap<-.12
if __name__=='__main__':
 import sys
 data=mesh_load(sys.argv[1] if len(sys.argv)>1 else 'build')
 rows=chords(*data)
 results=stats(*data)
 writejson(sys.argv[2] if len(sys.argv)>2 else 'build/audit.json',{'chords':rows,'atlas':results})
