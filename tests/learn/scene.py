"""Build a separate, textured development set. Each neutral reference mesh is
oriented once, before rendering, using a coarse 2D pose from the pilot
and its own measured nose. No correspondence from the target reaches inference.
"""
from textured import *
from paired import folder
sys.path.insert(0,'tests')
from scipy.spatial import cKDTree
from ast_metric import solve_transform,base,maparea
import igl
class Scaffold:
 def __init__(self,p,t,c=None,tip=None,span=146):
    self.p=p.astype('d');self.f=t.astype(np.int64)
    self.tip=np.array(tip if tip is not None else p[p[:,2].argmax()])
    self.span=span;self.c=c
    self.n=normals(self.p,self.f)
    self.tri=igl.AABB();self.tri.init(self.p,self.f)
    self.kd=cKDTree(self.p)
 def closest(self,p):
    return self.tri.squared_distance(self.p,self.f,np.ascontiguousarray(p, dtype=np.float64))
def crop(data,cut):
    tri=data['T'][cut[data['T']].all(1)]
    ids,t=np.unique(tri,return_inverse=True)
    return {k:data[k][ids]for k in ('v','C','N')}|dict(T=t.reshape(-1,3).astype('i'))
def orient(key):
    target=folder/f'{key}-axis.npz'
    if target.exists()and not os.getenv('REORIENT'):
        with np.load(target)as z:return dict(z)
    cache=json.loads((root/'scan-align/results.json').read_bytes())
    def choose(x):
        if not x.get('obs'):return np.inf
        Q=np.array(x['obs']['mat']).reshape(4,4)
        return -float(Q[2,2])
    candidates={int(k[len('post-'+key+'-'):]):v for k,v in cache.items()if k.startswith('post-'+key+'-')}
    a=min(candidates,key=lambda a:choose(candidates[a]))
    record=candidates[a]['obs']
    if not record:raise ValueError(key)
    h=load(key)
    R=Rotation.from_euler('y',a,degrees=True).as_matrix()
    I,Z,cell,b=render(h,R,m=1.63)
    x,y,_=record['points'][1]
    z=np.median(Z[round(y)-3:round(y)+4,round(x)-3:round(x)+4])
    scale=1.63*(1510-59)/(1510-z)
    tip=np.array([(x-250)/scale,(250-y)/scale,z])@R
    Q=Rotation.from_matrix(np.array(record['mat']).reshape(4,4)[:3,:3]).as_matrix()
    baseR=Q@R
    P=(h['v']-tip)@baseR.T
    window=(abs(P[:,0])<18)&(abs(P[:,1])<18)
    if not window.any():raise ValueError(key)
    nose=P[window][P[window,2].argmax()]
    P-=nose
    h.update(v=P,N=h['N']@baseR.T)
    cropper=lambda X:(np.abs(X[:,0])<91)&(X[:,1]>-96)&(X[:,1]<92)&(X[:,2]>-109)
    face=crop(h,cropper(P))
    t=Scaffold(face['v'],face['T'],tip=np.zeros(3))
    X,T,b=solve_transform(base,t)
    det=np.linalg.det(T)**(1./3)
    polar=T/det
    # Remove orientation, preserve measured scale in millimetres.
    h.update(v=P@polar.T,N=h['N']@polar.T)
    tip2=np.array([0,0,0.]);Q=h['v']
    mask=(abs(Q[:,0])<16)&(abs(Q[:,1])<14)
    tip2=Q[mask][Q[mask,2].argmax()].copy()
    h['v']-=tip2
    print(key,'pilot',a,'angle',np.round(Rotation.from_matrix(baseR).as_euler('yxz',degrees=True),1),'refine',np.round(Rotation.from_matrix(polar).as_euler('yxz',degrees=True),1),'scale',round(det,2),flush=True)
    h['span']=np.array(151*det)
    np.savez(target,**h)
    return h
def proxy(key):
    h=orient(key)
    P=h['v']
    t=h['span']
    region=(abs(P[:,0])<t*.545)&(P[:,1]>-t*.66)&(P[:,1]<t*.64)&(P[:,2]>-t*.595)
    p=crop(h,region)
    return Scaffold(p['v'],p['T'],p['C'],tip=np.zeros(3),span=float(t))
def examples(key,angles=(0,-24,24,-45,45)):
 h=orient(key)
 todo=[]
 for angle in angles:
    R=Rotation.from_euler('y',angle,degrees=True).as_matrix()
    I,z,c,b=render(h,R,offset=np.array([0,24,-85]),s=576,m=1.89,D=1462)
    n=f'textured-{key}-{angle}'
    f=folder/(n+'.png');assert cv2.imwrite(str(f),I)
    todo.append(dict(id=n,path=str(f),keep=True,mask=True))
 return todo
if __name__=='__main__':
 tasks=[]
 for key in sys.argv[1:]:
    tasks.extend(examples(key))
 (root/'texture-jobs.json').write_text(json.dumps(tasks))

