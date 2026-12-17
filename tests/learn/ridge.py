"""Small-data, multi-target camera-residualized ridge. A repeated render
has the same label and shares the total sample weight of its original subject."""
from input import *
from labels import *
from split import parts
from scipy.linalg import eigh
import hashlib
def matrices(a):
    f=landmarks(a)
    return {**a,**f}
def data(stages,mode):
    return matrices(subset(sum((rows(stage,mode)for stage in stages),[])))
def ydata(a):return np.stack([teacher(i)for i in a['pid']])
def ids(a):
    u,ix,count=np.unique(a['pid'],return_inverse=True,return_counts=True)
    return u,ix.astype('i'),count
def residualize(a,form,config):
    u,ix,count=ids(a)
    D=a['nuisance'];S=descriptor(a,form)
    # Regress only within-person pose changes, keeping population
    # correlations between morphology and pose estimates out of that step.
    membership=np.eye(len(u))[ix]
    average=membership.T/count[:,None]
    delta=lambda X:X-(average@X)[ix]
    H=delta(D)
    if config=='off':C=np.zeros((D.shape[1],S.shape[1]))
    else:C=np.linalg.solve(H.T@H+.039*np.eye(D.shape[-1]),H.T@delta(S))
    return S-D@C,C
def weight(a,mode):
    u,ix,count=ids(a)
    w=np.ones(len(ix))
    source=np.char.startswith(a['names'],'scan-')
    front=np.char.endswith(a['names'],'-0')&source
    if mode=='views':pass
    elif mode=='base':w[front]=8
    elif mode=='center':w=np.exp(-.5*(a['nuisance'][:,0]/.255)**2)
    elif mode=='axial':w=np.exp(-.5*(a['nuisance'][:,0]/.105)**2)
    elif mode=='clean':w[front]=40
    elif mode=='only':w*=front
    elif mode=='few':w*=source
    else:raise KeyError(mode)
    w/=np.bincount(ix,w)[ix]
    return w
def transform(a,form,mode,center='on',power=0):
    u,ix,count=ids(a)
    X,C=residualize(a,form,center)
    w=weight(a,mode);mu=w@X/w.sum()
    X-=mu
    v=(w@(X**2)/w.sum())**.5
    sd=(v.clip(v.mean()*.3,None)/v.mean())**power
    X/=sd
    nm=(np.sum(w*(X*X).sum(1))/w.sum())**.5
    X/=nm
    return X,w,dict(mean=mu,cor=C,scale=sd*nm)
def apply(a,form,pre):
    return (descriptor(a,form)-a['nuisance']@pre['cor']-pre['mean'])/pre['scale']
def solve(a,form='both',mode='center',center='on',power=0):
    u,ix,count=ids(a)
    X,w,pre=transform(a,form,mode,center,power)
    Y=np.stack([teacher(i)for i in u]);y=Y.mean(0)
    V=Y-y
    cov=(X.T*w)@X
    target=(X.T*w)@np.eye(len(u))[ix]
    return X,cov,target,V,y,pre
def fit(a,form='both',mode='center',center='on',power=0,alpha=.1):
    _,cov,T,V,mu,pre=solve(a,form,mode,center,power)
    w=np.linalg.solve(cov+alpha*np.eye(len(cov)),T)
    # Collapse the estimator into one matrix. No row of any source scan,
    # rendered image, landmark trace, or subject parameter table is exported.
    full=(w/pre['scale'][:,None])@V
    return dict(form=form,matrix=np.r_[full,-pre['cor']@full],bias=mu-pre['mean']@full,avg=mu)
def predict(a,fit):
    return np.c_[descriptor(a,fit['form']),a['nuisance']]@fit['matrix']+fit['bias']
def candidates(a,tests,forms,modes,cases,alphas):
    stacked={k:np.concatenate([b[k]for b in tests])for k in ['canonical','screen','nuisance','names']}
    sel=np.cumsum([0]+[len(b['names'])for b in tests])
    for form in forms:
      for mode in modes:
        for center,power in cases:
            _,cov,T,V,mu,pre=solve(a,form,mode,center,power)
            S,U=eigh(cov,check_finite=False,driver='evd')
            X=apply(stacked,form,pre)@U;G=U.T@T
            for alpha in alphas:
                q=X@(G/(S[:,None]+alpha))@V+mu
                yield dict(form=form,mode=mode,center=center,power=power,alpha=alpha),[q[s:t]for s,t in zip(sel[:-1],sel[1:])]
def assess(train,tests,params):
    gt=[ydata(b)for b in tests]
    shape=gradients()
    out=[]
    for config,preds in candidates(train,tests,**params):
        dev=np.array([metrics(y,p,shape)for p,y in zip(preds,gt)])
        # Use weighted across-fold/pose errors and give lateral shape an explicit voice.
        mix=float(np.average(dev@np.array([.45,.26,.16,.13]),weights=[.59,.41]))
        out.append(dict(score=mix,config=config,proxy=dev.tolist()))
    return sorted(out,key=lambda q:q['score'])
def brief(rows):
 seen=set()
 for i,q in enumerate(rows):
    c=q['config']
    if c['form']in seen: continue
    seen.add(c['form'])
    print(i,round(q['score'],4),list(c.values()),np.array(q['proxy']).round(3).reshape(-1),flush=True)
if __name__=='__main__':
    train=data(['train'],'train');tests=[data(['validation'],m)for m in ('base','stress')]
    params=dict(forms=['xy','xyz','norm','rim','sides','both','z'],modes=['views','center','axial','only','base'],cases=[('on',0),('on',.85),('off',0)],alphas=[.003,.014,.07,.25,.65,1.5,4])
    tag=sys.argv[1]if len(sys.argv)>1 else 'all'
    if tag!='all':params['forms']=[tag]
    if tag.startswith('enc'):params['modes']=['views','center','base'];params['cases']=[('on',0),('off',.45)]
    x=assess(train,tests,params);brief(x)
    (root/f'select-{tag}.json').write_text(json.dumps(x))

