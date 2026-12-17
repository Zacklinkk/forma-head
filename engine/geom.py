"""All lengths are in scene millimetres. +X screen right, +Y up, +Z anterior."""
from pathlib import Path
import json, math
import numpy as np
from scipy.sparse import coo_matrix,csr_matrix,eye,diags
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
BUILD=Path('build');QA=Path('qa')
def unit(x):
 return x/np.maximum(1e-12,np.linalg.norm(x,axis=-1,keepdims=True))
def mix(a,b,t):return a+(b-a)*t
def clamp(x,a=0,b=1):return np.clip(x,a,b)
def smooth(a,b,x):
 u=clamp((x-a)/(b-a));return u*u*(3-2*u)
def gauss(*a):
 return np.exp(-.5*sum((v/s)**2 for v,s in zip(a[::2],a[1::2])))
def norm(v,f):
 t=v[f]
 cross=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
 return unit(np.stack([np.bincount(f.ravel(),np.repeat(x,3),minlength=len(v)) for x in cross.T],axis=1))
def tri(q):return q[:,[0,1,2,2,3,0]].reshape(-1,3).astype('i4')
def compact(q):
 keep,ix=np.unique(q,return_inverse=True)
 return keep,ix.reshape(q.shape)
def sparse(r,c,k,sh):return coo_matrix((np.broadcast_to(k,np.shape(r)).ravel(),(r.ravel(),c.ravel())),shape=sh).tocsr()
def catmull(q,n):
 # Exact sparse Catmull-Clark operator with cubic B-spline boundary interpolation.
 f=len(q)
 edges=np.stack([q,np.roll(q,-1,1)],-1).reshape(-1,2)
 e,i,c=np.unique(np.sort(edges,axis=1),axis=0,return_inverse=True,return_counts=True)
 assert c.max()<=2
 i=i.ravel();ni=len(e)
 F=sparse(np.arange(f).repeat(4),q.ravel(),.25,(f,n))
 M=sparse(np.arange(ni).repeat(2),e.ravel(),.5,(ni,n))
 adj=sparse(i,np.arange(f).repeat(4),1.,(ni,f))
 E=diags(1-.25*c*(c==2))@M+diags(.25*(c==2))@(adj@F)
 VF=sparse(q.ravel(),np.arange(f).repeat(4),1.,(n,f))
 VE=sparse(e.ravel(),np.arange(ni).repeat(2),1.,(n,ni))
 N=np.maximum(1,np.array(VE.sum(1)).ravel())
 boundary=np.array(VE@(c==1)).ravel()>0
 V=diags((1-boundary.astype(float))/(N*N))@(VF@F+2*VE@M)+diags(np.where(boundary,.5,1-3/N))+VE@diags(.25*(c==1))@M
 from scipy.sparse import vstack
 A=vstack([V,E,F]).tocsr()
 q2=np.stack([q,n+i.reshape(-1,4),np.broadcast_to((n+ni+np.arange(f))[:,None],q.shape),n+np.roll(i.reshape(-1,4),1,1)],2).reshape(-1,4)
 return q2,A
def sub(q,n,it=1):
 T=eye(n,format='csr')
 for k in range(it):
  q,A=catmull(q,T.shape[0]);T=A@T
 return q,T
class Warp:
 """Symmetric thin-plate displacement interpolant with regularised landmarks."""
 def __init__(self): self.a=[];self.b=[];self.s=[]
 def add(self,orig,dest,reg=.2):
  orig=np.array(orig,dtype=float)
  self.a.append(orig);self.b.append((np.array(dest,dtype=float)-orig));self.s.append(reg)
  if abs(orig[0])>.2:
   self.a.append(orig*[-1,1,1]);self.b.append(self.b[-1]*[-1,1,1]);self.s.append(reg)
 def fit(self,kernel='thin_plate_spline'):
  self.rbf=RBFInterpolator(np.array(self.a),np.array(self.b),kernel=kernel,smoothing=np.array(self.s))
  return self
 def __call__(self,v):
  return v+self.rbf(np.asarray(v))
def bb(v):return np.round(np.stack([v.min(0),v.max(0)]),2).tolist()
def writejson(path,s):Path(path).write_text(json.dumps(s,ensure_ascii=False,indent=2))

