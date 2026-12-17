"""Fit guide samples against the current welded scalp and nuchal surface."""
import numpy as np
from scipy.interpolate import LinearNDInterpolator,NearestNDInterpolator
from scipy.ndimage import gaussian_filter,gaussian_filter1d,map_coordinates
from functools import lru_cache
from geom import smooth,unit,norm
from strata import Surface
from envelope import closed
import igl

@lru_cache(maxsize=1)
def nuchal_field():
 p=np.load('build/p0.npz')['p']
 x,y,z=p.T
 theta=np.arctan2(abs(x)/73.,(z+74.)/102.)
 radius=np.hypot(x/73.,(z+74.)/102.)
 k=(y>-124.)&(y<50.)&(theta>1.27)&(abs(x)<74.)&(z<-63.)&~((z>-111.)&(abs(x)>65.)&(y<12.))
 # Near the sagittal seam mirror both sides. This prevents a one-sided
 # slope in the silhouette at theta=pi.
 angles=np.r_[theta[k],2*np.pi-theta[k]]*76.
 Q=np.c_[angles,np.tile(y[k],2)]
 height=np.tile(radius[k],2)
 a,b=np.meshgrid(np.linspace(1.42,np.pi,180)*76.,np.linspace(-112.,30.,144))
 r=LinearNDInterpolator(Q,height)(a,b)
 void=np.isnan(r)
 if void.any():r[void]=NearestNDInterpolator(Q,height)(a[void],b[void])
 return gaussian_filter(r,1.42)

def nuchal(q,d,a,b):
 # Use the posterior neck's horizontal sections below the occiput.
 # Extrapolating a sphere to negative latitude would converge inside the neck.
 k=(a>1.47)&(b<-.14)
 if not k.any():return q
 y=12+97.*np.sin(b[k]);angle=a[k]
 radius=map_coordinates(nuchal_field(),np.stack([(y+112.)*143./142.,(angle-1.42)*179./(np.pi-1.42)]),order=1,mode='nearest')
 pos=np.stack([73.*np.sin(angle)*np.sign(d[...,0][k])*radius,y,102.*np.cos(angle)*radius-74.],1)
 w=smooth(-.14,-.58,b[k])*smooth(1.47,1.97,angle)
 q[k]+=(pos-q[k])*w[:,None]
 return q

@lru_cache(maxsize=1)
def boundary():
 D=np.load('build/p0.npz')
 p,f=closed(D['p'].astype('f8'),D['f'].astype('i4'))
 return p,f

def groom_contact(q,join=None,crew=False):
 # q is batch x samples x xyz. Endpoints at roots and ties are fixed.
 p,f=boundary()
 n,L=q.shape[:2]
 order=np.arange(L)[None,:]
 free=np.broadcast_to((order>0),(n,L)).copy()
 if join is not None:free&=order!=np.rint(np.asarray(join).reshape(-1,1)*(L-1)).astype(int)
 active=free&(q[:,:,1]>-154.)&(q[:,:,2]>-195.)&(abs(q[:,:,0])<100.)
 rows,cols=np.where(active)
 if not len(rows):return q
 sample=np.ascontiguousarray(q[rows,cols],dtype=np.float64)
 dist,face,nearest,_=igl.signed_distance(sample,p,f,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
 touched=dist<(.48 if crew else 1.52)
 if not touched.any():return q
 t,u=rows[touched],cols[touched]
 d=dist[touched]
 direction=unit(sample[touched]-nearest[touched])*np.where(d<0.,-1.,1.)[:,None]
 clearance=(.40 if crew else 1.14)*smooth(0.,.27 if crew else .19,u/(L-1))
 push=np.maximum(clearance-d,0.)
 diff=np.zeros_like(q)
 diff[t,u]=direction*push[:,None]
 # Propagate contact to both neighbours, then project the support once
 # more. This avoids sharp elbows at the occiput and at the auricle.
 sm=gaussian_filter1d(diff,1.07,axis=1,mode='nearest')
 dot=(sm[t,u]*direction).sum(1)
 sm[t,u]+=direction*np.maximum(.0,.98*push-dot)[:,None]
 q[free]+=sm[free]
 # Remain smooth when a thin guide is only just emerging from the scalp.
 if L>5:
  for _ in range(2):
   v=np.diff(q,axis=1)
   dot=(unit(v[:,1:])*unit(v[:,:-1])).sum(2)
   m=smooth(.54,-.45,dot)*free[:,1:-1]*.64
   q[:,1:-1]+=m[:,:,None]*((q[:,:-2]+q[:,2:])*.5-q[:,1:-1])
 return q
