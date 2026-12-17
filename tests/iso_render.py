"""Render the five public, population-average digital headforms in native orientation.
No face, shader or geometry from the fitted model is used for the bare input images.
"""
from iso_shapes import *
import cv2, json
from scipy.ndimage import gaussian_filter
sys.path.insert(0,'engine/mv')
from depth_buffer import raster,fragments,unit,interp
def normals(p,f):
 T=p[f];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
 N=unit(np.array([np.bincount(f.ravel(),np.repeat(a,3),minlength=len(p))for a in n.T]).T)
 if N[p[:,2]>p[:,2].max()-4,2].mean()<0:N=-N
 return N
def render(name,angle,S=740):
 V,F=load(name)
 V=V.astype(float)
 s=np.sin(np.radians(angle));c=np.cos(np.radians(angle))
 R=np.array([[c,0,s],[0,1,0],[-s,0,c]])
 Q=V@R.T;N=normals(V,F)
 size=S/346
 projected=np.c_[S*.5+Q[:,0]*size,S*.521-Q[:,1]*size,Q[:,2]]
 z,cell,bary=raster(projected,F,S,S)
 y,x=np.where(cell>=0);q=bary[y,x];fi=cell[y,x]
 b=np.stack((1-q.sum(1),q[:,0],q[:,1]),axis=1)
 n=unit(interp(N,F,fi,b))@R.T
 p=interp(V,F,fi,b)
 diffuse=np.clip(n@unit(np.array([-.39,.62,.65])),0,1)
 nd=np.clip(n[:,2],0,1)
 pz=z.copy();pz[cell<0]=-80
 shade=.45+.44*diffuse+.17*nd**1.5
 # multi-scale cavity term for untextured eye sockets, labial seam and nostrils
 for radius,amount in [(1.25,.40),(3.9,.35),(11,.48),(19,.35)]:
  recess=(cv2.GaussianBlur(pz,(0,0),radius)-z)[y,x]
  shade*=1-amount*np.clip(recess/(1.85+.18*radius),0,1)
 color=shade[:,None]*np.array([159,189,216])[None]
 I=np.full((S,S,3),[229,228,223],'B')
 I[y,x]=np.clip(color,0,255)
 return I
if __name__=='__main__':
 cv2.setNumThreads(2)
 path=Path('qa/v75/iso');path.mkdir(exist_ok=True)
 todo=[]
 for k in names:
  for angle in (0,-42,42,90):
   I=render(k,angle)
   tag='iso-'+k+'-'+str(angle)
   dest=path/(tag+'.png')
   cv2.imwrite(str(dest),I);print(tag,flush=True)
   todo.append(dict(id=tag,path=str(dest),mask=True))
 (root/'iso-jobs.json').write_text(json.dumps(todo))

