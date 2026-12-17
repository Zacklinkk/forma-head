"""Compare matched rest / single-control ablations in the same orthographic frame."""
from strata import *
import sys
from scipy.ndimage import gaussian_filter1d
def run(folder):
 path=Path('build')/folder
 big={}
 shapes=['initial','user1','user2','revision','nosupport','nothick','nolong','noalar','noshape','noexpression','thin','full']
 d={k:np.fromfile(path/(k+'.tri'),'u4').reshape(-1,3)for k in ['skin','oral','atlas']}
 for k in ['oral','atlas']:d[k+'ID']=np.fromfile(path/(k+'.id'),'u2' if (path/(k+'.id')).stat().st_size==(path/('initial.'+k)).stat().st_size//6 else 'u1')
 def sample(key,k,x,ids=None):
  p=np.fromfile(path/(key+'.'+k),'f4').reshape(-1,3).astype('f8')
  f=d[k]
  if ids is not None:f=f[np.isin(d[k+'ID'][f[:,0]],ids)]
  y=-np.arange(44,87.01,.25)
  a,b=np.meshgrid(x,y)
  src=np.c_[a.ravel(),b.ravel(),np.full(a.size,69.)]
  surf=Surface(p,f)
  m=surf.ray(src,np.array([[0.,0.,-1.]]))[0][:,2].reshape(a.shape)
  return y,m
 xs=[.06,3.6,-3.6,7.4,-7.4,12.,-12.,18.,-18.]
 for key in shapes:
  y,skin=sample(key,'skin',xs)
  _,jaw=sample(key,'atlas',xs,[11,12]);_,muscle=sample(key,'atlas',xs,[96,97])
  _,tooth=sample(key,'oral',xs,np.arange(31,45));_,gums=sample(key,'oral',xs,[59])
  p=np.fromfile(path/(key+'.oral'),'f4').reshape(-1,3)
  inc=p[np.isin(d['oralID'],[31,32])]
  z=skin[:,0]
  # Infer the skin setback relative to the straight subnasal-to-vermilion chord.
  def at(v):return np.argmin(abs(y+v))
  ctr=np.arange(at(48),at(65))
  lower=np.arange(at(63),at(71))
  i=ctr[np.nanargmin(z[ctr])];j=lower[np.nanargmax(z[lower])]
  H=np.arange(i,j+1);reg=np.interp(H,[i,j],[z[i],z[j]])
  dip=np.nanmax(reg-z[H]);a=H[np.nanargmax(reg-z[H])]
  mx=at(55);b=at(66)
  fmt=lambda v:round(float(v),3) if np.isfinite(v) else None
  arr=[fmt(t) for t in [-y[i],z[i],-y[j],z[j],z[j]-z[i],z[mx],skin[mx,1:3].mean(),-y[a],dip,jaw[mx,1],gums[mx,1],tooth[b,1],-inc[:,1].min(),skin[b,1]-tooth[b,1]]]
  print(key,arr)
  big[key]=dict(measures=arr,skin=skin,upperJaw=jaw,teeth=tooth,gingiva=gums,orbicularis=muscle)
 def fmtary(v):return [[None if not np.isfinite(m) else round(float(m),3)for m in row]for row in v]
 writejson(path/'section.json',dict(y=y.tolist(),x=xs,records={k:{n:fmtary(v) if n!='measures'else v for n,v in values.items()}for k,values in big.items()}))
 print('columns  downturn y z, crest y z, Δ in Z, centerZ55, ±3.6 Z55, dipY depth, jawZ55, gumZ55, toothZ66, incisalY, distance66')
 print('Y   initial  user2  noMaxilla  noThickness  noPhiltrum  noNose')
 for j in range(16,119,8):
  print(y[j],np.array([big[k]['skin'][j,0]for k in ('initial','user2','nosupport','nothick','nolong','noalar')]).round(2))
if __name__=='__main__':run(sys.argv[1])

