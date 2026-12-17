"""Adjust both lip lamellae and their musculoskeletal support before detailed refinement."""
from geom import *
from reconstruct import fair
from scipy.interpolate import PchipInterpolator
def registered(p,f,vis,T):
 import mh
 from envelope import boundaries
 x,y,z=p.T;a=abs(x);s=np.sign(x);g=gauss
 A=p.copy()
 # Reduce the over-deep recess between subnasale and the upper vermilion. Keep the
 # philtral columns barely higher than the median groove, not a V-shaped notch.
 shelf=g(x,15.,y+55.9,5.85,z-24.,14.)
 column=g(a-4.3,2.2,y+58.4,4.92,z-24.,8.7)-.37*g(x,3.,y+58.1,4.62,z-24.,10.)
 A[:,2]+=1.03*shelf+.15*column-.12*g(x,18.,y+66.,3.61,z-26.,6.35)
 A[:,2]+=.35*g(x,17.,y+88.,5.6,z-20.,13.)
 # Ease the rest line at the commissures. The corners and their adjoining soft
 # tissue share one field; lip height and expressive lift are separate.
 w=PchipInterpolator([0,7.,13.,17.,20.,22.,25.,28.,31.,37.,44.,60.],
                     [0.,-.05,.03,.11,.04,-.12,-.49,-1.44,-1.84,-1.56,-.62,0.])
 A[:,1]+=w(np.minimum(a,60.))*g(y+68.7,9.7,z-14.1,13.)*smooth(-8.,9.,z)
 A[:,2]+=.42*g(a-28.,7.6,y+68.,8.1,z-13.,13.)+.31*g(a-42.,18.,y+58.,23.,z-6.,23.)
 # Soften the wing of the nose near the upper lip.
 A[:,0]-=s*.59*g(a-16.,6.4,y+42.,7.9,z-25.,9.)
 A[:,2]+=.27*g(a-13.,6.1,y+47.,8.8,z-21.,10.)
 A[:,1]-=.44*g(x,34.,y+111,10.,z-6.,18.)
 # Fair the buccal arc and the broad regions adjoining the modiolus without
 # attenuating the vermilion edge or erasing the lateral lip crease.
 mask=g(a-47.,19.,y+59.,27.,z,39.)*smooth(26.,36.,a)
 mask+=.45*g(a-48.,16.,y+87.,19.,z+18.,21.)
 A=fair(A,f,clamp(mask),6,.373)
 # Couple the two sides of the real mucosal opening at rest. The matching arc
 # runs through paired neighbours, and stays mobile during the jaw rotation.
 loop=next(t for t in boundaries(f)if len(t)==152)
 b=A[loop]
 left=np.argmin(b[:,0]);right=np.argmax(b[:,0])
 start=np.roll(loop,-left)
 turn=np.where(start==loop[right])[0][0]
 u,v=start[:turn+1],np.r_[start[0],start[:turn-1:-1]]
 if A[u,1].mean()<A[v,1].mean():u,v=v,u
 def yline(ids):
  b=A[ids];ii=np.argsort(b[:,0]);b=b[ii]
  return np.interp(x,b[:,0],b[:,1])
 dist=(yline(u)-yline(v))
 lower=smooth(-5.,-21.,(T@mh.morph('mouth-open')[vis])[:,1])
 # Keep under a quarter millimetre of separation at depth. The wet seal carries occlusion.
 correction=np.clip(dist-.16,0.,1.05)*.486
 radius=np.minimum(cKDTree(A[u]).query(A)[0],cKDTree(A[v]).query(A)[0])
 A[:,1]+=(2.*lower-1.)*correction*g(radius,1.59)*smooth(25.4,21.6,a)
 return A
def register_deep(p,ids):
 from optical import disp
 q=p+disp(p,internal=True)
 x,y,z=q.T;a=abs(x);g=gauss
 # Arch and gingiva are moved together. Preserve the gentle overlap of the
 # central incisors. Avoid the rectangular, overlong crowns of the generic atlas.
 upper=((31<=ids)&(ids<=44))|(ids==59)
 lower=((45<=ids)&(ids<=58))|(ids==60)
 m=upper|lower
 weight=smooth(-21.,12.,z)
 q[:,1]+=weight*(1.56*upper+1.08*lower)
 q[:,1]+=.53*np.isin(ids,[33,34])+.24*np.isin(ids,[35,36])
 q[:,2]-=.33*upper*weight
 # Move the superior part of the perioral sling with the anterior lip support.
 tissue=(82<=ids)&(ids<=103)
 q[:,2]+=.71*tissue*g(x,14.,y+55.,6.8,z-16.,15.)
 q[:,1]-=1.16*tissue*g(a-29.,9.4,y+67.,11.1,z-9.,14.)
 return q

