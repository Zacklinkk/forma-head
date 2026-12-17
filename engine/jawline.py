"""Mandibular border sampled from the registered mandible and inferred offsets.
The line is a region over the skin, never drawn on the surface as a fake shadow.
"""
from geom import *
from scipy.interpolate import UnivariateSpline,CubicSpline
from scipy.ndimage import gaussian_filter1d
def line(p,f,atlas,ids):
 from strata import Surface
 bone=atlas[(ids==21)&(atlas[:,0]>0)]
 rows=[]
 for z in np.arange(4.,-56.,-1.3):
  # Inferior support turns from forward/inferior at the chin to inferolateral at the angle.
  direction=mix(.35,.84,smooth(0.,-38.,z))
  r=bone[abs(bone[:,2]-z)<3.25]
  if not len(r):continue
  score=direction*r[:,0]-r[:,1]-.42*(r[:,2]-z)**2
  strength=np.exp((score-score.max())*1.17);strength/=sum(strength)
  u=strength@r
  rows.append([u[0],u[1],z])
 guide=np.array(rows)
 guide=gaussian_filter1d(guide,1.91,axis=0)
 u=np.linspace(0.,1.,len(guide));t=np.linspace(0.,1.,180)
 inner=CubicSpline(u,guide)(t)
 normal=unit(np.c_[.39+.52*smooth(.09,.56,t),-.94+.49*smooth(.11,.83,t),.52-.64*t])
 probe=Surface(p,f)
 q,i=probe.ray(inner,normal)
 assert (i>=0).mean()>.87
 q=gaussian_filter1d(CubicSpline(t[i>=0],q[i>=0])(t),6.2,axis=0)
 vec=unit(q-inner)
 tangent=unit(np.gradient(q,axis=0))
 lateral=unit(np.cross(tangent,vec))
 lateral*=np.where(lateral[:,1]<0,-1.,1.)[:,None]
 normal=unit(vec-(vec*tangent).sum(1)[:,None]*tangent)
 rho=np.linalg.norm(q-inner,axis=1)
 print('jawline',np.percentile(rho,[0,50,100]).round(2),'ordinates',q[::30].round(2),flush=True)
 np.savez('build/border.npz',inside=inner,skin=q,normal=normal,lateral=lateral,t=t)
def ribbon(p):
 g=np.load('build/border.npz')
 x,y,z=p.T;s=np.sign(x)
 a=p.copy();a[:,0]=abs(a[:,0])
 q=g['skin'];D,i=cKDTree(q).query(a)
 u=(a-q[i])
 b=g['lateral'][i];n=g['normal'][i].copy();t=g['t'][i]
 across=(u*b).sum(1);depth=(u*n).sum(1)
 end=gauss(D,20.)*smooth(1.,14.,a[:,0])*smooth(-78.,-49.,z)*smooth(22.,4.,z)
 band=gauss(across,6.4,depth,8.)*end
 # Restrict the broad submandibular return so the platysma continues into the neck.
 edge=(1.34*gauss(across-.65,4.81)-1.98*gauss(across+9.68,7.13))*gauss(depth,11.)*end
 n[:,0]*=s
 return band,n*edge[:,None]
def setup():
 D=np.load('build/p0.npz');A=np.load('build/atlas.npz')
 line(D['p'],D['f'],A['p'],A['id'])
if __name__=='__main__':setup()

