"""Geometry-only diagnostic renders and ear cross sections. Camera aimed at the
pinna, long focal length. Skin, no hair, frames, pigment maps or screen warp."""
from pathlib import Path
import numpy as np,sys,cv2
from scipy.spatial.transform import Rotation
sys.path.insert(0,'tests')
from iso_render import raster,unit,interp,normals
root=Path('build/v76');F=np.fromfile(root.parent/'v75/ast-outputs/conn.i32','i').reshape(-1,3)
def load(key='R3',ver='anatomy75'):return np.fromfile(root/ver/(key+'.f32'),'f').reshape(-1,3).astype('d')
def render(V,a,side=1,m=4.45,x=74,y=-17,z=-76,w=315,h=385,bg=247,tilt=0):
 center=np.array([side*x,y,z])
 R=Rotation.from_euler('yx',[a*side,tilt],degrees=True).as_matrix()
 J=(V-center)@R.T
 A=np.c_[w*.5+J[:,0]*m,h*.5-J[:,1]*m,J[:,2]]
 sel=(A[:,0]>-30)&(A[:,0]<w+30)&(A[:,1]>-30)&(A[:,1]<h+30)
 tri=F[sel[F].any(1)]
 Z,cell,bary=raster(A,tri,w,h)
 b,a=np.where(cell>=0);u=bary[b,a];idx=cell[b,a]
 bc=np.stack([1-u.sum(1),u[:,0],u[:,1]],axis=1)
 n=unit(interp(normals(V,F),tri,idx,bc))@R.T
 h0=(.33+.59*np.clip(n@unit(np.array([-.31,.61,.74])),0.,1.)+.1*np.clip(n[:,2],0.,1.))
 mask=(cell>=0).astype('f')
 shade=np.where(cell>=0,Z,0)
 for radius,amount in [(1.55,.32),(3.9,.31),(10,.38),(21,.26)]:
    recess=(cv2.GaussianBlur(shade,(0,0),radius)/np.maximum(cv2.GaussianBlur(mask,(0,0),radius),.05)-Z)[b,a]
    h0*=1-amount*np.clip(recess/((1.+.24*radius)*5/m),0,1)
 I=np.full((h,w,3),bg,'B')
 I[b,a]=np.clip(h0[:,None]*np.array([208,217,227]),0,255)
 return I
def compare(keys,dest,angles=[0,-25,-62,-92,-137,175],**kw):
 page=[]
 for ver,k in keys:
    V=load(k,ver)
    page.append(np.hstack([render(V,a,**kw)for a in angles]))
 assert cv2.imwrite(str(root/(dest+'.png')),np.vstack(page))
if __name__=='__main__':
 cv2.setNumThreads(1)
 if len(sys.argv)>1:
    compare([(q,'R3')for q in sys.argv[1:]],'auricles',[0,-29,-73,-115,177],m=4.16,h=330,w=253)
 else:
    compare([('anatomy75',k)for k in ('raw','rest','R3')],'pinna',[0,-24,-68,-114,172],m=4.2,h=328,w=230)

