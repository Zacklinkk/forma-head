"""Robust support-line fitting in a compact anatomical basis.

Two side profiles constrain sagittal relief, oblique outlines constrain the lateral
cheek. Each synthetic camera has a nuisance bias absorbing weak-perspective error.
The frontal view and the gross cage are the high-confidence anchors.
"""
from viewfit import *
from scipy.interpolate import BSpline
def basis(p):
 x,y,z=p.T;a=abs(x)
 tags=[]
 def region(x0,dx,y0,dy,z0,dz):
  tags.append(gauss(a-x0,dx,y-y0,dy,z-z0,dz))
 region(0.,8.,-13.,8.,24.,14.)
 region(0.,10.,-33.,8.,35.,12.)
 region(0.,8.,-44.,5.,33.,8.)
 region(0.,12.,-54.,5.5,24.,12.)
 region(0.,18.,-65.,5.,24.,15.)
 region(0.,19.,-76.,5.4,24.,15.)
 region(0.,20.,-86.,6.1,21.,16.)
 region(0.,25.,-100.,11.,17.,22.)
 region(0.,26.,-113.,9.,7.,20.)
 for x0 in [36.,51.]:
  for i,y0 in enumerate([-29.,-51.,-71.,-89.]):
   d=gauss(a-x0,16.,y-y0,18.,z-(14 if x0<45 else 0)+i*1.5,25.)
   tags.append(d*smooth(12.,28.,a)*smooth(-4.,-19.,y)*smooth(71.,56.,a))
 B=np.stack(tags,1)
 return B
def disp(p,coeff=None,internal=False):
 B=basis(p)
 if coeff is None:coeff=np.array(json.load(open('build/fit.json'))['solution'])
 z=B@coeff
 x,y,depth=p.T;a=abs(x)
 d=np.zeros_like(p)
 if internal:z*=.8
 d[:,2]=z
 # A very small correction to the narrow transverse width under the front cheekbone.
 d[:,0]=np.sign(x)*(.59*gauss(a-61.,15.,y+45.,40.,depth+14.,32.))*smooth(26.,55.,a)
 return d
def solve(p):
 poses=cameras()
 # Limit the angular data term to cases with usable reprojection error. Exclude
 # near-front views, ocular-side silhouettes hidden by the frame, and rears.
 Y,S,P=sagittal(p)
 B=basis(p);M=B.shape[1]
 q=np.column_stack((np.zeros_like(Y),Y,S))
 # Average both profiles with agreement weighting and soft rejection of extremes.
 rel=np.clip(np.mean(P,1)-S,-4.,4.)
 w=smooth(-8,-15,Y)*smooth(-116,-109,Y)/np.sqrt(1.+((P[:,0]-P[:,1])/1.75)**2)
 BP=basis(q)
 obs={};partial=[]
 for k,e in poses.items():
  u=np.array(e['camera'])
  yaw=u[0]
  if not 19<abs(yaw)<60 or e['median']>3.1:continue
  name,i=k.split('-')
  right=yaw>0;sgn=np.sign(yaw)
  c,_=contour(name,int(i),right)
  ij=np.where((p[:,2]>-55)&(p[:,1]>-120)&(p[:,1]<1.)&(sgn*p[:,0]>4)&(sgn*p[:,0]<71))[0]
  pixels=project(u,p[ij])
  # Pick silhouette contacts by sub-pixel horizontal support.
  objective=[]
  for y0 in np.arange(-24.,-102.,-2.):
   row=u[-1]-y0*u[3]
   score=sgn*pixels[:,0]-.42*(pixels[:,1]-row)**2
   j=score.argmax()
   r=ij[j];z=p[r]
   gt=np.interp(row,np.arange(len(c)),c)
   err=(gt-score[j])/u[3]
   if abs(err)>13 or abs(z[0])<15:continue
   objective.append([r,err,y0])
  if len(objective)<10:continue
  z=np.array(objective)
  coeff=abs(np.sin(yaw*math.pi/180.))
  rows=B[z[:,0].astype(int)]*coeff
  residual=z[:,1]
  obs[k]=dict(count=len(z),median=round(float(np.median(residual)),3),angle=round(float(yaw),2),error=round(float(e['median']),2))
  print('oblique',k,len(z),np.percentile(residual,[5,25,50,75,95]).round(1))
  partial.append((rows,residual,z[:,2],1./max(1.,e['median']*.7)))
 def err(v):
  c=v[:M];shift=v[M:].reshape(-1,2)
  terms=[w*(BP@c-rel),1.75*c,1.28*np.diff(c[:9]),1.59*np.diff(c[9:].reshape(2,4)).ravel(),.49*(BP@c)]
  for j,(ab,g,y,weight) in enumerate(partial):
   camera=shift[j,0]+shift[j,1]*(y+60)/33.
   terms.extend([weight*.87*(ab@c+camera-g),shift[j]*[1.2,1.7]])
  return np.concatenate(terms)
 v=least_squares(err,np.zeros(M+2*len(partial)),loss='soft_l1',f_scale=1.26,bounds=(-3.4,3.4)).x
 # Angles estimated from synthetic obliques have greater lens and roll uncertainty.
 coeff=v[:M].copy();coeff[9:]*=.265
 surface=p+disp(p,coeff)
 base=support(p,90.,Y)
 fitted=support(surface,90.,Y)
 def rms(wanted):
  return round(float(np.sqrt(np.mean((wanted[(Y<-11.)&(Y>-112.),None]-P[(Y<-11.)&(Y>-112.)])**2))),3)
 fit=dict(poses=poses,oblique=obs,solution=coeff.tolist(),shift=v[M:].reshape(-1,2).round(4).tolist(),profileRmsBefore=rms(base),profileRmsAfter=rms(fitted),profile=dict(y=Y.tolist(),prior=P.round(3).tolist(),before=base.round(3).tolist(),after=fitted.round(3).tolist()))
 writejson('build/fit.json',fit)
 print('Z relief',coeff.round(2),'profile rms',rms(base),rms(fitted),'range',np.percentile(surface[:,2]-p[:,2],[0,100]))
 return surface
if __name__=='__main__':solve(np.load('build/p0.npz')['p'])

