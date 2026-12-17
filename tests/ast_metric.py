"""Diagnostic on the public *derived* standardized surfaces only.
All mesh comparisons allow an independent seven-parameter similarity alignment.
Use the identical area samples, seed pose and robust solver for every variant.
Median and mean distance to triangle, not a vertex count or depth map residual.
"""
import numpy as np,os,sys,igl,json
from pathlib import Path
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from ast_render import rig,normals,unit
import time
folder=Path('build/v75')/os.getenv('SET','ast-outputs')
result=Path('build/v75')/os.getenv('SCORES','ast-score')
result.mkdir(exist_ok=True)
def mesh(k):return np.fromfile(folder/(k+'.f32'),'f').reshape(-1,3).astype('d')
A=mesh('seed')
if os.getenv('LOCK_SAMPLE'):
    A=np.fromfile(Path('build/v75/ast-outputs/seed.f32'),'f').reshape(-1,3).astype('d')
    assert (folder/'conn.i32').read_bytes()==Path('build/v75/ast-outputs/conn.i32').read_bytes()
R=mesh('rest')
T=np.fromfile(folder/'conn.i32','i').reshape(-1,3).astype(np.int64)
def maparea(p,t):
 q=p[t]
 n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
 return np.linalg.norm(n,axis=1)*.5,unit(n),q.mean(1)
def masks(X):
 x,y,z=X.T;x=abs(x)
 eye=((x-32)/17.5)**2+((y+1.7)/8.1)**2<1.
 mouth=(abs(y+71.5)<2.4)&(x<24)
 # Use physical support around the nose. Avoid the missing eyes, holes and
 # boundary of the cropped scan, and avoid external hair/scalp completely.
 region=((x/63.)**2+((y+36.)/74.)**2<1.)&(z>-13)&~eye&~mouth
 zones={'nose':(x<=18)&(y>=-53)&(y<4),'mouth':(x<26)&(y>=-87)&(y< -53),
  'malar':(x>=26)&(y< -12)&(y>=-60),'chin':y< -87,'forehead':y>=10}
 return region,zones
def surface_ids():
 area,n,P=maparea(A,T);inc,_=masks(P)
 # Visible shell on the undeformed, common mesh. Avoid the mouth cavity.
 near=(P[:,1]>-132)&(P[:,1]<66)&(abs(P[:,0])<87)
 idx=np.round((P[near,:2]+[120,134])*1.05).astype(int)
 zmax=np.full((300,300),-100.)
 np.maximum.at(zmax,(idx[:,0],idx[:,1]),P[near,2])
 from scipy.ndimage import maximum_filter
 zmax=maximum_filter(zmax,3)
 exposed=np.zeros(len(P),bool)
 exposed[near]=P[near,2]+3.3>zmax[idx[:,0],idx[:,1]]
 facing=n[:,2]*np.sign(np.median(n[inc&exposed,2]))>.025
 subset=exposed&inc&facing
 pr=area*subset
 ids=np.random.default_rng(45063).choice(len(area),size=13440,p=pr/pr.sum())
 return ids
ids=surface_ids()
faces=T[ids]
def samples(p):return p[faces].mean(1)
base=samples(A)
_,zones=masks(base)
# The same first 2048 samples estimate pose. Scoring uses a separate draw.
fit=slice(0,2048)
check=slice(2048,None)
class Target:
 def __init__(self,i):
    self.p,self.f=rig(i);self.f=self.f.astype('int64')
    self.tri=igl.AABB();self.tri.init(self.p,self.f)
    self.n=normals(self.p,self.f)
    self.kd=cKDTree(self.p)
    self.tip=self.p[self.p[:,2].argmax()]
    self.span=float(np.ptp(self.p[:,0]))
 def closest(self,P):
    return self.tri.squared_distance(self.p,self.f,np.ascontiguousarray(P))
def solve_transform(p,target,debug=False):
 # Refit scale, pitch, roll, yaw and position from the surface, accounting
 # for slippage of contour correspondences. No estimated fit sees the target.
 Q=p[fit].copy()
 X=p.copy();T=np.eye(3);t=target.tip-Q[Q[:,2].argmax()]
 X+=t
 for j in range(15):
    Y=X[fit]
    if j<9:
      _,ind=target.kd.query(Y);M=target.p[ind];N=target.n[ind]
    else:
      _,sel,M=target.closest(Y)
      N=unit(target.n[target.f[sel]].mean(1))
    oc=Y.mean(0);Z=Y-oc
    rot=np.cross(Z,N)/60
    H=np.column_stack((N,rot,(Z*N).sum(1)/60.))
    d=((M-Y)*N).sum(1)
    W=1./np.sqrt(1+(d/(3.0 if j<3 else 1.8))**2)
    D=H.T*W
    B=D@H
    lam=np.array([.6,.6,.7,2.,2.,1.,3.])
    step=np.linalg.solve(B+np.diag(lam),D@d)
    if not np.isfinite(step).all():raise FloatingPointError()
    q=Rotation.from_rotvec(step[3:6]/60.).as_matrix().T*np.exp(np.clip(step[-1]/60.,-.04,.04))
    b=oc-oc@q+step[:3]
    T=T@q;t=t@q+b;X=X@q+b
    if j>=10 and np.linalg.norm(step)<4e-4:break
 return X,T,t
def score(p,target,debug=False):
 X,T,t=solve_transform(p,target,debug)
 d2,ind,q=target.closest(X[check]);d=np.sqrt(np.maximum(d2,0))
 f=lambda x:round(float(x),5)
 return {**{k:f(d[m[check]].mean())for k,m in zones.items()},
   'mean':f(d.mean()),'p90':f(np.percentile(d,90)),'median':f(np.median(d)),
   'scale':f(np.linalg.det(T)**(1./3.)),'roll':f(np.degrees(np.arctan2(T[0,1],T[0,0]))),
   'span':f(target.span),'relative':f(d.mean()*100/target.span)}
def run():
 rows=sorted(folder.glob('scan-???.json'))
 job,jobs=int(os.getenv('JOB','0')),int(os.getenv('JOBS','1'))
 for f in rows[job::jobs]:
    out=result/f.name
    if out.exists() and not os.getenv('REPLACE'):continue
    n=int(f.stem[-3:]);info=json.loads(f.read_bytes())
    data={'id':n,'input':info['input'],'methods':{}}
    if info['input'][0]:
      t=Target(n)
      for tag in ['seed','rig','frontal','three','frontalPose','threePose']:
        k=f.stem+'-'+tag if tag!='seed'else 'seed'
        if (folder/(k+'.f32')).exists():data['methods'][tag]=score(samples(mesh(k)),t)
    print(n,*[f"{k}={v['mean']:.3f}/{v['scale']:.2f}"for k,v in data['methods'].items()],flush=True)
    out.write_text(json.dumps(data))
if __name__=='__main__':
 if '--basis' in sys.argv:
    out=folder.parent/'ast-shape'/'triangles';out.parent.mkdir(exist_ok=True)
    payload=faces.astype(np.int32).tobytes()
    if out.exists()and out.read_bytes()!=payload:raise ValueError('mismatched sample faces')
    out.write_bytes(payload)
 else:run()

