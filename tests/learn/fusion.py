"""Cross-validated training subset only, equal subject weighting. Compute a
separate empirical covariance per modality before comparing mixtures."""
from ridge import *
from functools import lru_cache
@lru_cache(maxsize=2)
def attributes(tag):
 z=np.load(root/(tag+'.npz'))
 return {k:z[k]for k in z.files}, {k:i for i,k in enumerate(z['names'])}
def raw(a,form):
 if form in ('light','band','flow','local'):
    m,ix=attributes('pixels')
    return m[form][[ix[k]for k in a['names']]].astype('d')
 return descriptor(a,form)
def process(a,form,mode,parts,check,center=True,power=.3):
 u,ix,count=ids(a)
 D=a['nuisance'];S=raw(a,form)
 membership=np.eye(len(u))[ix]
 average=membership.T/count[:,None]
 delta=lambda X:X-(average@X)[ix]
 H=delta(D)
 C=np.linalg.solve(H.T@H+.039*np.eye(D.shape[-1]),H.T@delta(S)) if center else np.zeros((D.shape[1],S.shape[1]))
 X=S-D@C
 w=weight(a,mode);mu=w@X/w.sum()
 X-=mu
 v=(w@(X**2)/w.sum())**.5
 sd=(v.clip(v.mean()*.38,None)/v.mean())**power
 sd*=np.sqrt(np.sum(w*((X/sd)**2).sum(1))/w.sum())
 X/=sd
 Q=[(raw(b,form)-b['nuisance']@C-mu)/sd for b in check]
 return np.vstack([X,*Q]),dict(mean=mu,cor=C,scale=sd)
def subdata(d,subset):
    return {k:t[subset]for k,t in d.items()}
def predictions(train,tests,config):
    # All covariance and centering terms fitted on the training identities only.
    mode=config['mode'];w=weight(train,mode)
    u,ix,count=ids(train)
    Y=np.stack([teacher(i)for i in u]);mu=Y.mean(0)
    for form,coef in config['features'].items():
        X,pre=process(train,form,mode,None,tests,config.get('center',True),config.get('power',.3))
        if form==next(iter(config['features'])):cov=X[:len(w)]@X.T*coef
        else:cov+=X[:len(w)]@X.T*coef
    cov*=w[:,None]**.5
    K=cov[:,:len(w)]*w[None,:]**.5
    a=cov[:,len(w):].T
    C=np.linalg.solve(K+config['alpha']*np.eye(len(K)),np.eye(len(u))[ix]*w[:,None]**.5)
    return a@C@(Y-mu)+mu
def explore(train,tests,mode):
    forms=['xyz','norm','xy','z','light','band','flow','local','enc1']
    w=weight(train,mode);u,ix,count=ids(train)
    y=np.stack([teacher(i)for i in u]);mu=y.mean(0)
    Y=(np.eye(len(u))[ix]*w[:,None]**.5)
    dims=[len(q['names'])for q in tests];cut=np.cumsum(dims)
    labels=np.vstack([ydata(b)for b in tests]);G=gradients()
    covs={}
    for form in forms:
        A,pre=process(train,form,mode,None,tests)
        A[:len(w)]*=w[:,None]**.5
        covs[form]=A[:len(w)]@A.T
    combos=[{k:1}for k in forms]
    combos+=[{'xyz':1-r,k:r}for k in ['z','light','flow','band','local','enc1']for r in (.04,.21,.54)]
    combos+=[{'xyz':.62,'z':.12,'flow':.07,'band':.08,'local':.11},{'xyz':.5,'z':.1,'flow':.20,'band':.16,'local':.04}]
    for cfg in combos:
        cov=sum(covs[k]*v for k,v in cfg.items())
        s,Q=eigh(cov[:,:len(w)],check_finite=False,driver='evd')
        cross=cov[:,len(w):].T@Q;B=Q.T@Y
        for alpha in [.002,.012,.06,.22,.55,1.3,4.5]:
            pred=cross@(B/(s[:,None]+alpha))@(y-mu)+mu
            dev=[metrics(labels[l:r],pred[l:r],G)for l,r in zip([0]+list(cut[:-1]),cut)]
            loss=np.array(dev)@np.array([.45,.26,.16,.13])
            yield dict(config=dict(features=cfg,mode=mode,alpha=alpha),score=float(loss@[.59,.41]),proxy=dev)
if __name__=='__main__':
 train=data(['train'],'train');tests=[data(['validation'],m)for m in ('base','stress')]
 mode=sys.argv[1]
 out=sorted(explore(train,tests,mode),key=lambda t:t['score'])
 (root/f'fusion-{mode}.json').write_text(json.dumps(out))
 seen=set()
 for x in out:
    k=list(x['config']['features'])[-1]
    if k in seen:continue
    seen.add(k)
    print(mode,round(x['score'],4),x['config']['features'],x['config']['alpha'],np.array(x['proxy'])[:,0].round(4),flush=True)
