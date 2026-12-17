"""Independent real RGB/depth validation. Decode the public Kinect RLE.
No facial fit or detection participates in frame selection or fusion."""
from biwi import *
import struct,sys,igl
from numba import njit
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,median_filter,distance_transform_edt
from functools import lru_cache
root=folder
@lru_cache(None)
def listing():return json.loads((folder/'depth-list.json').read_bytes())
def load_bin(path):
    a=path.read_bytes()
    w,h=struct.unpack_from('<2I',a)
    assert (w,h)==(640,480)
    p=np.zeros(w*h,np.uint16)
    i=0;k=8
    while k<len(a) and i<len(p):
        skip,read=struct.unpack_from('<2I',a,k);k+=8;i+=skip
        assert read<=w*h-i
        p[i:i+read]=np.frombuffer(a,'<u2',read,k)
        i+=read;k+=2*read
    assert k==len(a) and i==w*h
    return p.reshape(h,w)
@lru_cache(None)
def template(n):
    p,f=igl.read_triangle_mesh(str(source/f'{n:02d}.obj'))
    return p.astype('d'),f.astype('int64')
def points(k,detail=False):
    entry=source/listing()[k]
    P=np.loadtxt(str(entry).replace('depth.bin','pose.txt'))
    K=np.loadtxt(entry.parent/'depth.cal',max_rows=3)
    z=load_bin(root/f'measurements/{k}.bin')
    y,x=np.where(z>0)
    p=np.stack([x,y,np.ones_like(x)],1)@np.linalg.inv(K).T*z[y,x,None]
    if detail:return p,P
    return (p-P[3])@P[:3]
def audit(n):
    p,t=template(n)
    index=cKDTree(p)
    for a in [0,-22,22,-42,42]:
        key=f'real-{n:02d}-{a}'
        q,M=points(key,True);q-=M[3]
        v=np.stack([q@M[:3],q@M[:3].T],axis=0)
        for j,x in enumerate(v):
            keep=(abs(x[:,0])<55)&(abs(x[:,1])<54)&(x[:,2]<0)&(x[:,2]>-85)
            d=index.query(x[keep])[0]
            print(n,a,j,len(d),np.percentile(d,[10,50,90]).round(2)if len(d)>0 else '-',flush=True)
if __name__=='__main__'and 'audit' in sys.argv:
    audit(1)

# WORLD in the editor has Y up and Z towards us; align the rasterized
# observations with the supplied camera rotation. Do not deform the depth
# observations to the tracking head or fill holes using the tracking head.
flip=np.array([1.,-1.,-1.])
def sensor(n,angle):
    k=f'real-{n:02d}-{angle}'
    p=points(k)*flip
    x,y,z=p.T
    mask=(abs(x)<100)&(y>-103)&(y<111)&(z>-31)&(z<93)
    return p[mask]
W,H=203,229
def grid(n,a):
    p=sensor(n,a)
    x,y,z=p.T
    y=y.round().astype('i')+108;x=x.round().astype('i')+101
    top=np.full((H,W),-200.)
    np.maximum.at(top,(y,x),z)
    valid=top>-199.
    # Normalized convolution does not bleed background depths into the cheeks.
    u=gaussian_filter(valid.astype(float),1.28)
    v=gaussian_filter(top*valid,1.28)/np.maximum(.001,u)
    v[u<.085]=np.nan
    return v
def combine(stack):
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',RuntimeWarning)
        med=np.nanmedian(stack,0)
        weight=np.isfinite(stack)*np.nan_to_num(1/np.sqrt(1+((stack-med)/2.3)**2))
        support=weight.sum(0)
        z=(np.nan_to_num(stack)*weight).sum(0)/np.maximum(support,.1)
        ok=(support>=2.15)
        return np.where(ok,z,np.nan)
def triangulate(Z):
    y,x=np.indices((H,W));i=np.arange(H*W).reshape(H,W)[:-1,:-1].ravel()
    idx=np.vstack([np.c_[i,i+1,i+W],np.c_[i+1,i+1+W,i+W]])
    h=Z.ravel()[idx]
    keep=np.isfinite(h).all(1)&(np.ptp(h,1)<6.4)
    sel,tri=np.unique(idx[keep],return_inverse=True)
    return np.stack([x-101,y-108,Z],axis=-1).reshape(-1,3)[sel],tri.reshape(-1,3).astype(np.int64)
def build(n):
    p0,f0=template(n);t0=p0*flip
    angles=[0,-22,22,-12,12,-33,33,-42,42,-6,6]
    frames=np.stack([grid(n,a)for a in angles])
    z=combine(frames)
    p,t=triangulate(z)
    center=(abs(p[:,0])<18)&(abs(p[:,1])<19)
    tip=p[center][p[center,2].argmax()]
    Y,X=np.indices((H,W))
    inner=(((X-101)/55)**2+((Y-108+4)/67)**2<1.)
    valid=inner&np.isfinite(z)&np.isfinite(frames[0])
    test=combine(frames[1:])
    good=inner&np.isfinite(test)&np.isfinite(frames[0])
    d=abs(frames[0]-test)[good]
    compare=igl.AABB();compare.init(t0,f0)
    squared,ind,q=compare.squared_distance(t0,f0,p[(abs(p[:,0])<46)&(abs(p[:,1])<50)])
    err=np.sqrt(np.maximum(0,squared))
    np.savez(root/f'measurements/{n:02d}.npz',v=p,T=t,top=z,support=np.isfinite(frames).sum(0),tip=tip)
    stats={'seq':n,'vertices':len(p),'triangles':len(t),'tip':tip.tolist(),'observed':float(valid.sum()/inner.sum()),'testRays':int(len(d)),'repeatMAE':float(d.mean()),'repeatMedian':float(np.median(d)),'trackingDiff':float(err.mean())}
    print(n,len(p),tip.round(2),*[round(stats[k],3) for k in ('observed','repeatMAE','trackingDiff')],flush=True)
    return stats
def geometry(n,mode='fused'):
    from scene import Scaffold
    from ast_metric import solve_transform,base
    if mode=='fused':
        t=np.load(root/f'measurements/{n:02d}.npz')
        ref=Scaffold(t['v'],t['T'],tip=t['tip'],span=150)
    else:
        p,f=template(n);ref=Scaffold(p*flip,f,span=150)
    _,R,_=solve_transform(base,ref)
    ref.span=151*float(np.linalg.det(R)**(1/3))
    return ref
if __name__=='__main__'and 'prepare'in sys.argv:
    from multiprocessing import Pool
    with Pool(4) as pool:stats=pool.map(build,people)
    (Path('qa/v76')/'sensor.json').write_text(json.dumps(stats,indent=1,allow_nan=False)+'\n')
    print('repeatability',np.mean([q['repeatMAE']for q in stats]))
