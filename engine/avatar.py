"""Second adult rest surface on the common MakeHuman head cage.

A continuous extension of the registered cage delta through the skull, sockets,
oral cavity, neck and superficial tissue keeps every layer in the same frame.
"""
from geom import *
import mh,portrait
from scipy.ndimage import gaussian_filter
def build():
 p,vs,f,vi,idx,uv,T,vis=portrait.prepare()
 diff=mh.morph('asian-female-young')-mh.morph('asian-male-young')
 E=np.stack([diff[np.unique(mh.q['joint-'+s+'-eye'])].mean(axis=0)for s in ['l','r']])
 d=T@diff[vis]-E.mean(axis=0)
 # Adapt stature at a common display scale. Keep the eyeball radius and
 # preserve head-neck length through the cervical transition.
 x,y,z=p.T
 d+=.042*(vs+d)
 n=smooth(-77.,-173.,y)
 d[:,1]*=1.-.92*n
 d[:,1]=np.clip(d[:,1],-12.,12.)
 d[:,2]=np.clip(d[:,2]*(1.-.36*smooth(-44.,-158.,z)),-7.,15.)
 d[:,0]*=.87+.26*n
 d*=.92
 # The cropped shoulder boundary on the shared shirt should not lift as the
 # crown is shortened. The high collar follows the cervical displacement.
 a=smooth(-232.,-148.,y)
 d*=a[:,None]
 d[:,0]*=smooth(0.,5.,abs(x))
 # A reflected, smooth material extension avoids a seam across the nose.
 left=x<0
 v=p.copy();v[left,0]*=-1.;d[left,0]*=-1.
 # Subsample for an even spatial distribution (not topology-dependent).
 _,ix=np.unique(np.round(v/1.81).astype(int),axis=0,return_index=True)
 V=v[ix];D=d[ix]
 nearest=cKDTree(V)
 off=np.array([0.,-254.,-223.]);step=4.75
 dims=np.array([27,86,66])
 grid=np.indices(dims).reshape(3,-1).T*step+off
 q=[]
 for start in range(0,len(grid),8000):
  dist,j=nearest.query(grid[start:start+8000],k=32)
  weight=1./(22.+dist**2)**1.85
  U=(weight[:,:,None]*D[j]).sum(1)/weight.sum(1)[:,None]
  q.append(U)
 Q=np.concatenate(q)
 t=grid[:,0]
 Q[:,0]*=smooth(0.,9.,t)
 Q*=smooth(123.,84.,t)[:,None]
 Q*=smooth(-252.,-181.,grid[:,1])[:,None]
 Q=gaussian_filter(Q.reshape(*dims,3),[1.18,1.21,1.31,0.])
 Q[0,:,:,0]=0.
 def test(pt):
  from scipy.ndimage import map_coordinates
  return map_coordinates(Q[:,:,:,0],((pt-off)/step).T,order=1)
 np.savez('build/avatar.npz',v=np.round(Q*100.).astype('i2'),off=off,step=step)
 print('body field',Q.shape,Q.min((0,1,2)),Q.max((0,1,2)))
 print('landmarks',test(np.array([[31,0,15],[61,-70,-33],[39,-140,-101]])))
if __name__=='__main__':build()
