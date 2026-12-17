"""Second 3D teacher with an extended side/forehead sample, a neutral
linearization, smooth coefficient penalties and a shared anatomical frame.
Optimizes against the scan in 3D only. Calibration/test isolation in split.py.
"""
from sections import *
from ast_metric import unit,fit
from scene import proxy
from paired import poses
from split import parts
from scipy.spatial.transform import Rotation
from multiprocessing import Pool
from scipy.linalg import cho_solve,cho_factor
from functools import lru_cache
d=root/os.getenv('BASIS','fold')
settings=read(d/'basis.json');spec=settings['rules']
nodes=np.asarray(settings['def']['nodes']);radii=np.asarray(settings['def']['radius'])
keys=[v['k']for v in spec]
m=len(keys);count=m+nodes.size
tri=np.fromfile(d/'triangles','i').reshape(-1,3)
rest=mat(d/'rest.f32')[tri].mean(1)
seed=mat(d/'center.f32')[tri].mean(1)
D=np.stack([mat(d/(k+'.f32'))for k in keys],2)
def matrix(P):
 return np.exp(-.5*(((P[:,None]-nodes)/radii[None,:,None])**2).sum(-1))
W=matrix(rest)
inside=(W.max(0)>=.055)&(nodes[:,2]>=-53)&(nodes[:,1]<70)
G=W[:,inside]
L0=np.where(inside)[0]
sites=np.vstack([nodes,rest[::3]])
test=matrix(sites)
J=-test[:,:,None]/radii[None,:,None]**2*(sites[:,None]-nodes)
def guard(c):
    size=np.max(np.linalg.norm(test@c,axis=1))
    slope=np.max(np.linalg.norm(np.einsum('ijk,jr->ikr',J,c,optimize=True),axis=(1,2)))
    return min(1.,5.2/max(.001,size),.31/max(.001,slope))
def as_vector(record):return np.r_[[record[k]for k in keys],np.ravel(record['character']['coeff'])]
lo=np.array([k['a']for k in spec])
hi=np.array([k['b']for k in spec])
init=np.array([k['val']for k in spec])
def parameters(y):
    p=np.clip(y[:m],lo,hi)
    out={k:round(float(x),6)for k,x in zip(keys,p)}
    for k in keys:
        if k.endswith('Bias'):
            room=max(0,1-abs(out[k[:-4]]))
            out[k]=min(room,max(-room,out[k]))
    c=np.clip(y[m:].reshape(-1,3),-3,3)
    return {**out,'character':dict(nodes=nodes.tolist(),radius=radii.tolist(),coeff=np.round(c*guard(c),6).tolist())}
def penalty(k):
    if k.endswith('Bias'):return 27.
    if k in ['chinRound','jawEdge','eyeSize','ramus','oralSupport','upperLip','lowerLip','lipDepth','chinOut','maxilla','spacing','cheekX','lips','malarPad','lowerFace','width','alar','mandible','gonialShape']:return 25.
    if k in ['browTurn','malarTurn','cheekTurn','jawTurn','ramusWidth','ramusDepth','earHollow','jawTaper','jawSlope','malarSweep','orbitTurn']:return 10.
    return 14.
def solve(target,weight=1.):
    P,a,b=solve_transform(seed,target)
    reg=np.r_[[penalty(k)*weight for k in keys],np.repeat(np.interp(radii[inside],[12,21,34],[5.3,3.8,3.1]),3)]
    n=len(reg)
    x=np.zeros(n)
    lim=np.r_[lo-init,np.full(n-m,-3.)]
    high=np.r_[hi-init,np.full(n-m,3.)]
    track=[]
    for it in range(11):
        Q=seed+np.einsum('ijk,k->ij',D,x[:m])+G@x[m:].reshape(-1,3)
        X=Q@a+b
        dd,ind,M=target.closest(X)
        N=unit(target.n[target.f[ind]].mean(1))
        err=((M-X)*N).sum(1)
        # Missing outer crop is not evidence for a narrower head. Reject
        # matches whose displacement is tangent to the observed boundary.
        tangent=np.maximum(0,dd-err**2)
        quality=1/(1+tangent/1.25)
        quality[2048:]*=.74
        quality*=1./np.sqrt(1+(err/(2.8 if it<3 else 1.62))**2)
        quality[2048:]*=1/(1+dd[2048:]/(35 if it<4 else 14))
        ctr=X.mean(0);u=X-ctr
        H0=np.column_stack([N,np.cross(u,N)/60,(N*u).sum(1)/60])
        proj=N@a.T
        H1=np.einsum('ijk,ij->ik',D,proj)
        H2=(G[:,:,None]*proj[:,None]).reshape(len(X),-1)
        H=np.column_stack([H0,H1,H2])
        ht=H.T*quality
        rhs=ht@err
        B=ht@H
        # Quartic regularization discourages saturation and fixes
        # parameter null directions without tying paired controls together.
        k=np.r_[1./np.maximum(.32,np.where(x[:m]>=0,hi,abs(lo))),np.full(n-m,.167)]
        y=x.copy();y[:m]+=init*.67
        grad=reg*y*(1+.75*(y*k)**2)
        hess=reg*(1+2.25*(y*k)**2)
        B.flat[::len(B)+1]+=np.r_[[1.,1.,1.,3.,3.,3.,2.],hess]
        rhs[7:]-=grad
        update=cho_solve(cho_factor(B,check_finite=False),rhs,check_finite=False)
        y=x+update[7:]
        # Recompute free coordinates when a hard box bound is active.
        for _ in range(3):
            over=(y<lim)|(y>high)
            if not over.any():break
            active=np.r_[np.zeros(7,bool),over];ok=~active
            update[active]=np.clip(y,lim,high)[over]-x[over]
            rhs2=rhs[ok]-B[ok][:,active]@update[active]
            update[ok]=cho_solve(cho_factor(B[ok][:,ok],check_finite=False),rhs2,check_finite=False)
            y=x+update[7:]
            y[over]=np.clip(y,lim,high)[over]
            if ((y<lim)|(y>high)).any():break
        y=np.clip(y,lim,high)
        c=np.zeros_like(nodes,dtype=float)
        c[inside]=y[m:].reshape(-1,3)
        scale=guard(c)
        y[m:]*=scale
        eta=.73
        x+=eta*(y-x)
        R=Rotation.from_rotvec(update[3:6]*eta/60).as_matrix().T*np.exp(np.clip(update[6]*eta/60,-.035,.035))
        a=a@R;b=(b-ctr)@R+ctr+update[:3]*eta
        track.append((float(np.mean(abs(err[:2048]))),scale))
    c=np.zeros_like(nodes,dtype=float)
    c[inside]=x[m:].reshape(-1,3)
    return parameters(np.r_[x[:m]+init,c.ravel()]),track
def target(i):
 return Target(i)if i<100 else proxy(poses[i-101])
def work(i):
 tag=os.getenv('TARGETS','teachers');out=d/tag;out.mkdir(exist_ok=True)
 f=out/f'{i:03d}.json'
 if f.exists()and not os.getenv('REPLACE'):return
 q,t=solve(target(i),float(os.getenv('PEN','1')))
 f.write_text(json.dumps(q,allow_nan=False))
 print(i,np.round([t[0][0],*t[-1]],3),flush=True)
if __name__=='__main__':
    group=sys.argv[1]if len(sys.argv)>1 else 'dev'
    ids=parts['train']+parts['validation']+list(range(101,111))if group=='dev' else (parts[group] if group in parts else [int(i)for i in sys.argv[1:]])
    print('controls',len(keys),len(nodes),'active',len(L0),len(ids),flush=True)
    with Pool(int(os.getenv('WORKERS',4)))as pool:pool.map(work,ids,chunksize=1)

