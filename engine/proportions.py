"""Shared craniofacial registration in scene millimetres.

Keep the lip seam and canthi aligned while filling out the cheek-to-jaw arc.
The mandible, muscles and cutaneous surface all receive the same rest mapping.
"""
from geom import *
def relax_taper(p):
 x,y,z=p.T;ax=np.abs(x);s=np.sign(x)
 # Widen the lateral cheek before the ramus and make the angle transition rounder.
 lateral=smooth(19,60,ax)*smooth(-100,-44,z)
 cheek=gauss(y+36,42)*lateral
 angle=gauss(y+76,24,z+27,42)*smooth(22,52,ax)
 submental=gauss(y+104,17,z+7,28)
 chin=gauss(y+112,14,z-6,23)
 midside=gauss(ax-39,16,y+55,31,z-6,20)
 eye=smooth(4,20,ax)*gauss(ax-31,28,y-2,23,z-9,27)
 ear=gauss(y+16,28,z+76,24)*smooth(58,76,ax)
 # Preserve most of the incisor and oral identity while widening the mental protuberance.
 out=p.copy()
 out[:,0]+=s*(2.95*cheek+3.35*angle+1.02*midside+1.55*ear-.73*eye)
 out[:,0]+=x*.124*submental*gauss(x,43)+x*.069*chin
 # Flatten the point of the V gradually at the sides of the chin, and soften the mental crease.
 out[:,1]-=1.26*submental*smooth(6,28,ax)+1.06*angle
 out[:,1]+=.81*chin*gauss(x,12)
 out[:,2]+=1.65*midside+.64*cheek-.96*chin+.58*gauss(x,19,y+88,7,z-17,14)
 out[:,2]+=1.04*gauss(ax-24,9,y+83,13,z-10,16)
 return out

