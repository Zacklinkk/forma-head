"""Sculptable folds over the inferior border, mandibular angle and ascending ramus.

The guide starts at lower mandible contact samples computed in jawline.line.
Continue it to the side of the ramus using actual posterior landmarks taken
from the native atlas. A cross section is interpolated continuously in arc length.
"""
from geom import *
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from functools import lru_cache
@lru_cache(1)
def arc():
 import os
 base=np.load('build/border.npz')
 atlas=np.load('build/atlas.npz')
 bone=atlas['p'][atlas['id']==21]
 bone=bone[bone[:,0]>0.]
 extra=[]
 for Y in np.arange(-72.,-36.,2.):
  nearby=bone[abs(bone[:,1]-Y)<5.]
  score=-nearby[:,2]+nearby[:,0]*.24-.32*(nearby[:,1]-Y)**2
  w=np.exp(.92*(score-score.max()))
  b=w@nearby/w.sum()
  extra.append([b[0]+11.,Y-1.7,b[2]-4.14])
 p=np.r_[base['skin'][::4],extra]
 v=np.r_[0.,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
 span=v[-1];points=np.arange(0.,span,.68)
 spline=CubicSpline(v,p,bc_type='natural')
 P=gaussian_filter1d(spline(points),8.75,axis=0,mode='nearest')
 s=(points/span)
 # Keep the lower body above its halfway contact toward the submental surface.
 P[:,1]+=1.7*gauss(s-.43,.21)
 P[:,0]-=1.35*smooth(.65,.99,s)
 tangent=unit(np.gradient(P,axis=0))
 nominal=unit(np.column_stack((.48+.51*smooth(.01,.38,s),-.9+.86*smooth(.12,.83,s),.36-.68*smooth(.0,.85,s))))
 n=unit(nominal-(nominal*tangent).sum(1)[:,None]*tangent)
 b=unit(np.cross(n,tangent))
 return P,n,b,s
def contour(p):
 # Interpolate neighbouring cross-sections, with broad end falloffs. Avoid visible
 # seams from discontinuous triangle tangents or changes in the nearest bone.
 P,N,B,S=arc()
 x,y,z=p.T;a=abs(x);sign=np.sign(x)
 candidate=(y<-24.)&(y>-143.)&(z<26.)&(z>-92.)&(a>3.)
 region=p[candidate].copy();region[:,0]=abs(region[:,0])
 d,i=cKDTree(P).query(region,k=14)
 w=np.exp(-(d**2-d[:,0,None]**2)/15.3)
 w/=w.sum(1)[:,None]
 def avg(F):return (F[i]*w[...,None]).sum(1)
 n=unit(avg(N));h=unit(avg(B))
 u=region-avg(P)
 side=(u*h).sum(1);depth=(u*n).sum(1)
 s=(S[i]*w).sum(1)
 amp=smooth(4.,20.,region[:,0])*smooth(.999,.721,s)*gauss(depth,12.)*smooth(26.,14.,region[:,2])
 # More diffuse caudally. Slightly broad masseter belly superior to the angle.
 increase=.97+.22*smooth(.2,.6,s)
 roll=(1.84*gauss(side-2.17,6.13)-2.81*gauss(side+11.3,8.11))*increase
 trace=gauss(side-1.1,9.7)*amp
 post=gauss(s-.719,.148)
 angle=(2.74*gauss(side-3.28,8.2)-1.66*gauss(side+9.94,8.4))*post
 n[:,0]*=sign[candidate]
 out=np.zeros((len(p),3));other=np.zeros_like(out);adhesion=np.zeros(len(p))
 out[candidate]=n*(roll*amp)[:,None]
 other[candidate]=n*(amp*angle)[:,None]
 other[candidate,1]-=1.35*post*trace
 other[candidate,2]-=1.5*post*trace
 adhesion[candidate]=trace
 return out,other,adhesion
def cervical(p):
 x,y,z=p.T;a=abs(x);s=np.sign(x)
 # Soft inward traction under the chin carries the muscle sheet across the throat.
 front=gauss(x,31.,y+117.,14.,z+23.,24.)*smooth(7.,-13.,z)
 side=gauss(a-44.,14.,y+98.,22.,z+48.,22.)
 crest=gauss(a-46.,15.,y+111.,44.,z+68.+.38*(y+95.),6.9)
 return np.column_stack((-s*(1.97*side-.64*crest)*smooth(2,23,a),2.33*front+1.04*side,-3.61*front-1.26*side-.22*crest))

