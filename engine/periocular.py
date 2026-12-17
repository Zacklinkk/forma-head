"""Rest charts for the brows and eyelid margins, indexed in the welded mesh."""
from strata import *
from pack import store
def build():
 p,f,*_=mesh_load(); s=Surface(p,f)
 def hits(origin):
  loc,j=s.ray(origin,np.array([[0.,0.,-1.]]))
  miss=(j<0)|(loc[:,2]<-43.)
  if miss.any():
   ix=np.where((p[:,2]>-39)&(abs(p[:,0])<69)&(p[:,1]>3.))[0]
   k=ix[cKDTree(p[ix,:2]).query(origin[miss,:2])[1]]
   loc[miss]=p[k]
   j[miss]=s.closest(loc[miss])[1]
  weights=trimesh.triangles.points_to_barycentric(p[f[j]],loc)
  return f[j],weights
 # The brows follow the frontal skin even while a facial expression moves the brow pads.
 # Extended material chart. Turn around the temple instead of clamping all
 # outer follicles to the same longitudinal row. Stay on the orbital rim.
 lo=[0.,-7.]
 xdims=(79,55)
 x,y=np.mgrid[0:79,-7:48].astype('f8')
 x=np.where(x<=49.,x,49.+21.75*np.tanh((x-49.)/21.75))
 low=1.6+4.66*np.exp(-.5*((x-31.)/14.5)**2)-8.5*smooth(44.,64.,x)
 y=.5*(y+low+np.sqrt((y-low)**2+1.58))
 ij=np.c_[x.ravel(),y.ravel()]
 origins=np.c_[np.r_[-ij[:,0],ij[:,0]],np.tile(ij[:,1],2),np.full(len(ij)*2,65.)]
 I,B=hits(origins);B=np.clip(B,0.,1.);B/=B.sum(1)[:,None]
 out=dict(nodes=I.astype('u4'),coeffs=np.round(B*65535.).astype('u2'))
 # Find the visible skin return along a vertical sample, then refine its boundary.
 marks=[]
 for sign in [-1,1]:
  x=np.linspace(21.12,44.63,80)*sign
  y=np.linspace(-6.,5.,51)
  X,Y=np.meshgrid(x,y)
  origins=np.c_[X.ravel(),Y.ravel(),np.full(X.size,57.)]
  q,j=s.ray(origins,np.array([[0.,0.,-1.]]))
  q=q.reshape(Y.shape+(3,)); ok=(j.reshape(Y.shape)>=0)&(q[:,:,2]>3.)
  inds=np.where(~ok.any(0))[0];edge=[]
  for low in [0,1]:
   line=[]
   for col in range(len(x)):
    inside=np.flatnonzero(~ok[:,col])
    h=(inside.min()-1 if low else inside.max()+1)if len(inside) else np.argmin(abs(y-(-2.25 if abs(x[col])<31 else -.55)))
    h=int(clamp(h,0,len(y)-1));a=q[h,col].copy()
    if not np.isfinite(a).all():a=[x[col],y[h],14.]
    line.append(a)
   from scipy.ndimage import gaussian_filter1d
   line=gaussian_filter1d(np.array(line),1.38,axis=0)
   line[:,1]+=(-.19 if low else .23)
   d,j,t=s.closest(line)
   W=trimesh.triangles.points_to_barycentric(p[f[j]],t)
   edge.append(np.c_[f[j],np.round(W,6)].tolist())
  marks.append(edge)
 out['lashes']=np.asarray(marks,dtype='f4')
 store('brows.bin',out,dict(base=lo,dims=list(xdims),count=len(x)))
if __name__=='__main__':build()
