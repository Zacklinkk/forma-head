"""Warp the *same* groom to the exposed surface of each independent head.
Only the rasterized 2D frames are used by the inference path."""
from iso_render import *
from scipy.spatial import cKDTree
cv2.setNumThreads(2)
H=np.fromfile(iso/'H','f').reshape(-1,3).astype(float)
HF=np.fromfile(iso/'HF','I').reshape(-1,3).astype(np.int32)
HD=np.fromfile(iso/'HD','f').reshape(-1,4)
A=np.fromfile(iso/'P','f').reshape(-1,3).astype(float)
def center(p):
 t=p[p[:,2].argmax()]
 return np.array([0.,t[1]+36.,.5*(t[2]+p[p[:,1]>t[1],2].min())-10.])
O=center(A)
vec=H-O
D=unit(vec)
# interpolate the warp on a sphere to avoid noisy offsets near ear triangles
def shell(V,C):
 P=V-C
 P=P[(P[:,1]>-53)&(np.abs(P[:,0])<108)]
 length=np.linalg.norm(P,axis=1)
 Q=P[(length>52)&(length<139)]
 l=np.linalg.norm(Q,axis=1)
 az,el=np.meshgrid(np.linspace(-np.pi,np.pi,241),np.linspace(-1.,np.pi*.5,91))
 dirs=np.stack((np.sin(az)*np.cos(el),np.sin(el),np.cos(az)*np.cos(el)),axis=2)
 dist,j=cKDTree(unit(Q)).query(dirs,k=12)
 w=1/(dist**2+.0005)
 sm=np.sum(l[j]*w,axis=2)/np.sum(w,axis=2)
 return gaussian_filter(sm,[2.7,3.5],mode=['nearest','wrap'])
def transfer(V):
 c=center(V)
 delta=shell(V,c)-shell(A,O)
 from scipy.ndimage import map_coordinates
 dx=(np.arctan2(D[:,0],D[:,2])+np.pi)*240/(2*np.pi)
 dy=(np.arcsin(np.clip(D[:,1],-1,1))+1)*90/(np.pi*.5+1)
 disp=np.clip(map_coordinates(delta,[dy,dx],order=1,mode='nearest'),-22,20)
 return vec+(disp+1.4)[:,None]*D+c
def shadeHair(I,V,F,J,angle):
 # Same calibrated camera as the bare renders
 S=I.shape[0]
 s=np.sin(np.radians(angle));c=np.cos(np.radians(angle))
 R=np.array([[c,0,s],[0,1,0],[-s,0,c]])
 def project(P):
  Q=P@R.T
  return np.c_[S*.5+Q[:,0]*S/346,S*.521-Q[:,1]*S/346,Q[:,2]]
 z0,_,_=raster(project(V),F,S,S)
 z,cell,bary=raster(project(J),HF,S,S)
 y,x=np.where((cell>=0)&(z>z0+.18))
 q=bary[y,x];fi=cell[y,x]
 b=np.stack((1-q.sum(1),q[:,0],q[:,1]),axis=1)
 n=unit(interp(D,HF,fi,b))@R.T
 free,tint,length,slot=interp(HD,HF,fi,b).T
 f=np.clip(n@unit(np.array([-.54,.56,.63])),0,1)
 spec=np.exp(-((n[:,1]-.59)/.18)**2)
 hi=.72+.66*f+spec*.35
 factor=(.43+.98*tint)*hi*(.76+.24*np.clip(length/6,0,1))
 I[y,x]=np.clip(factor[:,None]*np.array([29,30,35]),0,255)
 return I
path=Path('qa/v75/iso')
todo=[]
for k in names:
 V,F=load(k);J=transfer(V)
 for a in (0,-42,42):
  tag='groom-'+k+'-'+str(a)
  target=path/(tag+'.png')
  I=shadeHair(render(k,a,1480),V,F,J,a)
  cv2.imwrite(str(target),cv2.resize(I,(740,740),interpolation=cv2.INTER_AREA))
  print(tag,flush=True)
  todo.append(dict(id=tag,path=str(target),mask=True))
(root/'iso-covered.json').write_text(json.dumps(todo))

