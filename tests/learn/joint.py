"""Learn an operator from a single image, including textured calibration.
Kernel ridge with an unpenalized intercept. No test features or scans accessed
for weights, preprocessing, choice of camera or tuning. All views sharing
a source identity form one leave-one-out block. Tested by explicit refits.
"""
from regression import *
from scipy.linalg import cho_solve,cho_factor
from functools import lru_cache
from pixels import patch
from paired import poses,folder
from multiprocessing import Pool
forms=('xyz','z','light','band','flow','local')
def eyes(path):
    cv2.setNumThreads(1);r,p,m=path
    I=cv2.imread(r)
    if I is None:raise FileNotFoundError(r)
    return patch(I,np.asarray(p),m)
def rendered():
    f=root/'joint-color.npz'
    if f.exists():return dict(np.load(f))
    files=[];names=[];points=[];mat=[];pids=[]
    for tag in ('textured','color'):
        d=read(root/tag/'results.json')
        for key in sorted(d):
            v=d[key];o=v.get('obs')
            if not o:continue
            if tag=='textured'and key[9:17]not in poses:continue
            files.append(v['path'])
            names.append(key);points.append(o['points']);mat.append(np.array(o['mat']).reshape(4,4))
            pids.append(poses.index(key[9:17])+101 if tag=='textured'else int(key.split('-')[1])+101)
    x=matrices(dict(names=np.array(names),points=np.array(points),mat=np.array(mat),pid=np.array(pids)))
    with Pool(3)as pool:result=pool.map(eyes,list(zip(files,points,mat)))
    for k,v in zip(forms[2:],zip(*result)):x[k]=np.stack(v)
    assert len(names)==410
    np.savez(f,**x)
    return x
def full(a):
    z,ix=attributes('pixels')
    for k in forms[2:]:a[k]=z[k][[ix[n]for n in a['names']]]
    return a
def combine(*args):return {k:np.concatenate([v[k] for v in args],0) for k in args[0] if all(k in v for v in args)}
def batch(primary=False):
    a=full(data(['train','validation']if primary else ['train'],'train'))
    b=rendered()
    return combine(a,b)
@lru_cache(None)
def label(i):
    if i<100:return teacher(i)
    return vector(read(folder/(poses[i-101]+'-teacher.json')))
def design(a):
    return np.stack([label(i)for i in a['pid']])
def one(A,f):
    if f in A:return A[f].astype('d')
    return descriptor(A,f)
def features(C,form,power=.24,cam=True):
    # Source-only camera normalization. No validation identities enter.
    _,m,count=ids(C)
    X=one(C,form)
    D=C['nuisance']
    if cam:
        mean=np.eye(len(count))[m].T/count[:,None]
        delta=lambda x:x-(mean@x)[m]
        H=delta(D)
        P=np.linalg.solve(H.T@H+.038*np.eye(D.shape[1]),H.T@delta(X))
    else:P=np.zeros((D.shape[1],X.shape[1]))
    v=X-D@P
    offset=v.mean(0)
    sd=v.std(0);q=(sd.clip(.35*sd.mean(),None)/sd.mean())**power
    scale=q*np.linalg.norm(sd/q)
    return P,offset,scale
def basis(X,k,p):
    a,b,c=p
    return (one(X,k)-X['nuisance']@a-b)/c
def weighted(d,mode='balanced',color=1):
    u,ix,count=ids(d)
    same=np.char.endswith(d['names'],'-0')
    clean=np.char.startswith(d['names'],'scan-')&same
    bright=np.char.startswith(d['names'],'textured-')&same
    frontal=np.exp(-.5*(d['nuisance'][:,0]/.21)**2)
    w=np.ones(len(ix))
    if mode=='core':w*=.12+.88*frontal
    if mode=='balanced':w[clean]=6
    if mode=='focus':w*=.24+.76*frontal;w[clean]=4;w[bright]=3
    if mode=='direct':w[clean]=13
    assert mode in ('core','balanced','focus','direct','all')
    w/=np.bincount(ix,w)[ix]
    w[d['pid']>=100]*=color
    return w
def linear(d,cfg,custom=None):
    ref=subdata(d,d['pid']<100)
    w=weighted(d,cfg['mode'],cfg['color'])
    w[d['pid']>=200]*=cfg.get('camera',cfg['color'])/cfg['color']
    L=np.diag(cfg['alpha']/w)
    pre={}
    for k,v in cfg['features'].items():
        p=features(ref,k,cfg.get('power',.24),cfg.get('cam',True))
        A=basis(d,k,p)
        L+=v*(A@A.T)
        pre[k]=(p,A)
    B=design(d)if custom is None else custom
    J=cho_solve(cho_factor(L,check_finite=False),np.eye(len(w)),check_finite=False)
    m=J.sum(0);mu=m@B/m.sum()
    H=J@B-np.outer(m,mu)
    out={};bias=mu.copy();pose=np.zeros((12,B.shape[1]))
    for k,v in cfg['features'].items():
        (a,b,c),X=pre[k];M=(X.T@H)*(v/c[:,None])
        out[k]=M;bias-=b@M;pose-=a@M
    out['nuisance']=pose
    return dict(matrix=out,bias=bias,avg=mu)
def cv_inputs(train,tests,mode='balanced',power=.24,cam=True):
    u,ix,count=ids(train)
    ref=subdata(train,train['pid']<100)
    both=combine(train,tests)
    weights=weighted(train,mode)
    labels=np.stack([label(i)for i in u])
    H=np.eye(len(u))[ix]
    cov={}
    for form in forms:
        p=features(ref,form,power,cam)
        X=basis(both,form,p)
        cov[form]=X@X[:len(ix)].T
    return cov,H,weights,labels
def loo(cov,H,weights,labels,train,alpha,color,persons=False):
    # Schur complement gives the same block leave-out values as refitting
    # without a subject's rows, at fixed source feature scale.
    w=weights.copy();w[train['pid']>=100]*=color
    n0=len(w)
    K=cov[:n0]+np.diag(alpha/w)
    P=cho_solve(cho_factor(K,check_finite=False),np.eye(n0),check_finite=False)
    m=P.sum(0);P-=np.outer(m,m)/m.sum()
    J=P@H
    pred=(cov[n0:]@J+(m@H/m.sum())[None,:])@labels
    rgb=np.empty((n0,labels.shape[1]))
    rgb[:]=np.nan
    for i in np.unique(train['pid']):
        if i<100 and not persons:continue
        ix=np.where(train['pid']==i)[0]
        rgb[ix]=(H[ix]-np.linalg.solve(P[np.ix_(ix,ix)],J[ix]))@labels
    return pred,rgb
options={
 'shape':{'xyz':1.},
 'patch':{'local':1.},
 'tone':{'light':1.},
 'field':{'xyz':.62,'z':.12,'flow':.07,'band':.08,'local':.11},
 'mix':{'xyz':.46,'light':.11,'flow':.07,'band':.07,'local':.29},
 'refine':{'xyz':.79,'light':.04,'local':.17},
 'diffuse':{'xyz':.12,'light':.07,'band':.16,'local':.65},
 'normal':{'xyz':.61,'z':.25,'local':.14},
 'slope':{'xyz':.21,'band':.18,'local':.24,'flow':.37}}
def main(mode):
    train=batch();tests=combine(full(data(['validation'],'base')),full(data(['validation'],'stress')))
    cov,H,weights,L=cv_inputs(train,tests,mode)
    print('rows',len(train['pid']),len(tests['pid']),flush=True)
    origin=np.char.startswith(train['names'],'textured-')&np.char.endswith(train['names'],'-0')
    color=train['pid']>=100
    exact=design(tests);target=design(train)
    G=gradients()
    out=[]
    for name,fs in options.items():
        kernel=sum(cov[k]*v for k,v in fs.items())
        for alpha in [.009,.055,.29]:
            for ratio in [.85,3.4]:
                val,pred=loo(kernel,H,weights,L,train,alpha,ratio)
                blocks=[[exact[:14],val[:14]],[exact[14:],val[14:]],[target[origin],pred[origin]],[target[color],pred[color]]]
                scores=np.array([metrics(y,p,G)for y,p in blocks])
                loss=scores@np.array([.46,.25,.16,.13])
                value=loss@np.array([.30,.25,.24,.21])
                out.append(dict(config=dict(features=fs,mode=mode,alpha=alpha,color=ratio),name=name,score=value,metrics=scores.tolist()))
        best=min([q for q in out if q['name']==name],key=lambda q:q['score'])
        print(mode,name,round(float(best['score']),4),best['config']['alpha'],best['config']['color'],np.array(best['metrics'])[:,0].round(3),flush=True)
    (root/f'joint-{mode}.json').write_text(json.dumps(sorted(out,key=lambda q:q['score'])))
if __name__=='__main__':
    if sys.argv[1]=='setup':print(len(rendered()['names']))
    else:main(sys.argv[1])
