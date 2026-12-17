"""Estimate photometric support from residual distance to a subspace of
calibrated lighting variations. The curve uses only training photographs.
Higher residuals give the nuisance-resistant, strongly regularized operator
more weight. No image names, demographic estimates or domain flags at run time.
"""
from symmetric import *
def support(d,rank=23,R=False):
    ref=subdata(d,include(d,'clay'))
    # The photometric channel is normalized at source like the regressor.
    b=one(ref,'local').astype('d')
    mean=b.mean(0)
    q=b-mean
    cov=q@q.T
    _,E=eigh(cov,subset_by_index=[len(b)-rank,len(b)-1])
    axes=q.T@E;axes/=np.linalg.norm(axes,axis=0,keepdims=True)
    P=np.rint(axes*30000).astype('<i2')
    def residual(data):
        X=one(data,'local').astype('d')-mean
        return np.sqrt(np.maximum(0,(X*X).mean(1)-((X@(P/30000.))**2).sum(1)/X.shape[1]))
    # Estimate an ordinary and an unusually large residual per source face
    # and pool equally across people. A stable margin absorbs mesh variation.
    scores=residual(ref)
    u,_,_=ids(ref)
    lo,hi=np.median([np.percentile(scores[ref['pid']==i],[72,97])for i in u],axis=0)
    gain=max(.04,hi-lo)
    def confidence(X):
        e=residual(X)
        a=np.clip((e-(hi+gain*.18))/(gain*1.7),0,1)
        return 1-a*a*(3-2*a)
    return residual,confidence,dict(channel='local',center=mean.tolist(),rank=rank,axes=base64.b64encode(P.tobytes()).decode(),low=float(hi+gain*.18),span=float(gain*1.7))
def statuses():
    d=training()
    front=full(data(['validation'],'base'))
    stress=full(data(['validation'],'stress'))
    real=subdata(d,d['pid']>=200)
    rgb=subdata(d,(d['pid']>=100)&(d['pid']<200))
    for n in [8,23,48]:
        a,b,c=support(d,n)
        print('rank',n,'thresholds',round(c['low'],3),round(c['span'],3))
        for k,v in zip(('train','test-dev','stress-dev','colour','camera'),(subdata(d,include(d,'clay')),front,stress,rgb,real)):
            print(k,len(v['names']),np.round(np.quantile(a(v),[0,.05,.5,.95,1.]),3),np.mean(b(v)).round(3))
if __name__=='__main__'and 'stats'in sys.argv:statuses()

# Choose a regularizer for uniform, high signal-to-noise surfaces separately.
# This channel can be much less shrinkage-dominated than a natural portrait.
def controlled(d):
    return subdata(d,d['pid']<100)
def find_light():
    train=controlled(training())
    dev0=combine(full(data(['validation'],'base')),full(data(['validation'],'stress')))
    U,i,N=ids(train)
    labels=matrixOf(U);Y=targets(dev0);H=np.eye(len(U))[i]
    all_data=combine(train,dev0)
    n=len(i);g=impact()
    detail={
      'tone':dict(local=.66,light=.10,band=.19,xyz=.05),
      'grad':dict(local=.36,light=.22,flow=.22,band=.18,both=.02),
      'diffuse':options['diffuse'],
      'raw':dict(light=.22,local=.78),
      'pure':dict(local=1.),
      'mixed':dict(local=.78,band=.17,flow=.05),
      'screen':dict(local=.44,both=.15,band=.13,light=.07,flow=.21)}
    K={}
    for f in sorted(set(q for t in detail.values()for q in t)):
        V=basis(all_data,f,features(train,f))
        K[f]=V@V[:n].T
    cases=[];a0=14
    sample=weighted(train,'balanced')
    for tag,profile in detail.items():
        kernel=sum(K[k]*v for k,v in profile.items())
        for mode in ['balanced','direct']:
          w=weighted(train,mode);w/=w.sum()
          c=w@kernel[:n];allmean=kernel@w
          A=kernel-allmean[:,None]-c[None,:]+w@c
          ww=np.sqrt(len(U)*w)
          val,vec=eigh(A[:n]*ww[None,:]*ww[:,None])
          active=val>1e-9
          vec=vec[:,active]*ww[:,None];val=val[active]
          proj=A[n:]@vec
          y=vec.T@H
          for alpha in [.0015,.004,.011,.03,.07,.145,.29]:
             B=((proj/(val+alpha))@y+(w@H))@labels
             error=distances(B,Y,g)
             loss=error@np.array([.41,.31,.22,.06])
             a=float(loss[:a0].mean());b=float(loss[a0:].mean())
             cases.append(dict(name=tag,params=dict(mode=mode,alpha=alpha,features=profile,color=1,camera=1),loss=[a,b],score=.57*a+.43*b,prediction=B))
        print(tag,round(min(c['score']for c in cases if c['name']==tag),5),flush=True)
    cases.sort(key=lambda t:t['score'])
    winner=cases[0]
    check=linear(train,winner['params'],targets(train))
    assert abs(apply_model(dev0,check)-winner['prediction']).max()<1.e-5
    pred={k:next(q['prediction'][:14]for q in cases if q['name']==k)for k in detail}
    for q in cases:del q['prediction']
    print('light candidate',winner,flush=True)
    (root/'controlled-search.json').write_text(json.dumps(cases))
    devset=subdata(dev0,np.arange(len(Y))<14)
    save_input(root/'controlled-clay',devset,pred)
if __name__=='__main__'and 'light'in sys.argv:find_light()

