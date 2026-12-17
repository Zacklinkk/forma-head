"""Trial extra evidence: off-centre radiometry, depth gradients, pose.
Development/calibration only. Each feature is computable on a single RGB."""
from third import *
from auxiliary import raster
rim=np.array([[54,21,162,127,234,93,132,58,172,136,150,149,176,148],
              [284,251,389,356,454,323,361,288,397,365,379,378,400,377]])
def chart(p):
    # Cut rays in the direction of the projected centre of the face.
    # Transition to inward/upward as the occluding outline turns into the chin.
    q=p[rim,:2]
    tan=np.gradient(q,axis=1)
    norm=np.stack([tan[...,1],-tan[...,0]],axis=-1)*np.array([1,-1])[:,None,None]
    norm/=np.maximum(.01,np.linalg.norm(norm,axis=2,keepdims=True))
    return q,norm
def strips(task):
    cv2.setNumThreads(1)
    n,p,mat=task
    key=n.split('-')[0]
    d={'pair':'paired','textured':'textured','studio':'studio'}
    path=(root/d[key]/(n+'.png')) if key in d else raster(n)
    image=cv2.imread(str(path))
    if image is None:raise FileNotFoundError(path)
    r=p[:468].mean(0);sz=np.sqrt(np.mean(np.sum((p[:468]-r)**2,1)))
    q,norm=chart(p)
    # Slanted and frontal photos have different tangents at the same row.
    # Linear response between roll-aligned horizontal and local inward.
    w=np.array([.48,.48,.37,.32,.26,.24,.22,.34,.53,.76,.83,.93,.97,1])
    t=np.arctan2(mat[0,1],mat[0,0]);axis=np.array([np.cos(t),-np.sin(t)])
    normal=norm*w[None,:,None]+axis*np.array([1,-1])[:,None,None]*(1.-w)[None,:,None]
    v=np.linspace(-.044,.817,21)
    U=q[:,:,None,:]+normal[:,:,None,:]*sz*v[None,None,:,None]
    Y=cv2.cvtColor(image,cv2.COLOR_BGR2GRAY).astype('f')
    tile=cv2.GaussianBlur(Y,(0,0),max(.37,.035*sz))
    R=cv2.remap(tile,U.astype('f').reshape(-1,1,2),None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT).reshape(U.shape[:-1])
    D=(R-R.mean(2,keepdims=True))/(R.std(2,keepdims=True)+8.)
    A=(R-R.mean())/(R.std()+10.)
    G=np.gradient(R,axis=2);C=G/np.sqrt(51.+G**2)
    return [np.r_[D.ravel(),C.ravel()],np.r_[A.ravel(),C.ravel()]]
def capture():
    a=trainset(True);o=combine(a,full(data(['validation'],'stress')))
    records=list(zip(o['names'],o['points'],o['mat']))
    print('development photos',len(records),flush=True)
    with Pool(3)as pool: strip,stripB=zip(*pool.map(strips,records,chunksize=8))
    np.savez(root/'photometry.npz',names=o['names'],strip=np.vstack(strip),shaded=np.vstack(stripB))
def ap(d):
    f,ix=attributes('photometry')
    a=[ix[n]for n in d['names']]
    for k in ['strip','shaded']:d[k]=f[k][a]
    # Position and displacement of the outer skin against the midpoint.
    canonical=d['canonical']
    shell=canonical[:,rim]
    X=d['points'][:,rim,:2];R=d['mat'][:,:3,:3]
    P=d['points'][:,:468]
    v=P-P.mean(1,keepdims=True)
    norm=np.sqrt((v*v).sum(2).mean(1))
    centre=np.array([9,9,168,168,6,4,2,13,17,18,200,175,175,152])
    core=canonical[:,centre]
    spans=shell-core[:,None]
    front=d['screen'][:,rim,:2]-d['screen'][:,None,centre,:2]
    diff=np.gradient(shell,axis=2)
    d['edge']=np.concatenate([spans,front,diff*2],axis=3).reshape(len(shell),-1)
    d['both']=descriptor(d,'both')
    d['rim']=descriptor(d,'rim')
    d['xy']=descriptor(d,'xy')
    return d
if __name__=='__main__':capture()
