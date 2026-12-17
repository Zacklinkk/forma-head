"""Bilateral supervision without pooling different subjects.
Reflection commutes with the ridge solution after separating even / odd terms.
The shipping estimator requires no test-time flip or second detector.
"""
from photometry import *
import zipfile
sign=np.array([-1,1,1])
def symmetry():
    b=zipfile.ZipFile('source/head/face_landmarker.task').read('geometry_pipeline_metadata_landmarks.binarypb')
    m=np.frombuffer(b,dtype='B',count=25*468,offset=8).reshape(-1,5)
    assert np.all(m[:,0]==29)
    P=m[:,1:].copy().view('<f4').reshape(468,5)[:,:3]
    dist=np.linalg.norm(P[:,None]-P[None]*sign,axis=2)
    q=dist.argmin(1)
    assert len(set(q))==468 and dist.min(1).max()==0 and np.all(q[q]==np.arange(468))
    return q
order=symmetry()
def reflected(Y):
    a=inv.nodes
    d=np.linalg.norm(a[:,None]-a[None]*sign,axis=2)
    ind=d.argmin(1)
    assert len(set(ind))==len(a) and d.min(1).max()==0 and (inv.radii==inv.radii[ind]).all()
    u=Y.copy()
    for j,k in enumerate(inv.keys):
        if k.endswith('Bias') or k in ('noseRootX','noseOffset','lipOffset','chinOffset'):u[:,j]*=-1
    u[:,inv.m:]=(Y[:,inv.m:].reshape(len(Y),-1,3)[:,ind]*sign).reshape(len(Y),-1)
    return u
def reflect(X):
    q={**X}
    n=len(X['names'])
    # Roll/yaw are odd; pitch is even. Use the same pseudo-3D depth.
    for name in ['canonical','screen']:q[name]=X[name][:,order]*sign
    q['nuisance']=X['nuisance']*[-1,1,1,-1,1,-1,1,1,-1,-1,1,-1]
    for k in ['band','light']:
        q[k]=X[k].reshape(n,27,27)[:,:,::-1].reshape(n,-1)
    q['flow']=(X['flow'].reshape(n,27,27,2)[:,:,::-1]*np.array([1,-1])).reshape(n,-1)
    pairs=[i if order[k]==k else indices.index(order[k]) for i,k in enumerate(indices)]
    q['local']=X['local'].reshape(n,-1,7,7)[:,pairs,:,::-1].reshape(n,-1)
    for k in ['strip','shaded']:
        if k in X:q[k]=X[k].reshape(n,2,2,14,21)[:,:,::-1].reshape(n,-1)
    for k in ['both','xy','rim']:
        if k in X:q[k]=descriptor(q,k)
    return q
def targets2(d):
    Y=targets(d);Z=reflected(Y)
    return [(Y+Z)*.5,(Y-Z)*.5]
def training(primary=False):
    return trainset(primary)
def setup(train,test,forms,power=.24):
    data=combine(train,test) if test is not None else train
    flip=reflect(data)
    ii=np.flatnonzero(train['pid']<100)
    ref=combine(subdata(data,ii),subdata(flip,ii))
    scale={};values={}
    for k in forms:
        p=features(ref,k,power)
        scale[k]=p;A=basis(data,k,p);B=basis(flip,k,p)
        values[k]=((A+B)*.5,(A-B)*.5)
    return scale,values
def kernel(X,n):
    return {k:[p@p[:n].T for p in both]for k,both in X.items()}
def objective(cfg,train):
    w=weighted(train,cfg['mode'],cfg['color'])
    w[train['pid']>=200]*=cfg['camera']/cfg['color']
    return cfg['alpha']/w
def deleted(K,H,R,Y,B,odd):
    n=len(R)
    A=K[:n]+np.diag(R)
    D=cho_solve(cho_factor(A,check_finite=False),np.eye(n),check_finite=False)
    if odd:c=np.zeros(H.shape[1])
    else:
        m=D.sum(0);c=m@H/m.sum()
        D-=np.outer(m,m)/m.sum()
    P=D@H
    out=[(K[n:]@P+c)@Y]
    for ix in B:
        out.append((H[ix]-np.linalg.solve(D[np.ix_(ix,ix)],P[ix]))@Y)
    return np.vstack(out)
def reg(train,cfg):
    pre,X=setup(train,None,cfg['features'],cfg.get('power',.24))
    Z=targets2(train);R=objective(cfg,train)
    n=len(train['pid'])
    M={};bias=np.zeros(inv.count);pose=np.zeros((12,inv.count))
    for i,y in enumerate(Z):
        K=np.diag(R*(cfg.get('odd',1.) if i else 1.))
        for k,v in cfg['features'].items():
            a=X[k][i];K+=v*(a@a.T)
        A=cho_factor(K,check_finite=False)
        H=cho_solve(A,y,check_finite=False)
        if not i:
            m=cho_solve(A,np.ones(n),check_finite=False)
            mean=m@y/m.sum();H-=m[:,None]*mean
            bias+=mean
        for k,v in cfg['features'].items():
            a,b,c=pre[k];T=(X[k][i].T@H)*(v/c[:,None])
            if k not in M:M[k]=T
            else:M[k]+=T
            bias-=b@T;pose-=a@T
    M['nuisance']=pose
    return dict(matrix=M,bias=bias,avg=mean)
variants={
 'tangent':dict(both=.21,local=.27,flow=.38,band=.14),
 'slope':dict(xyz=.21,local=.24,flow=.37,band=.18),
 'screen':dict(xy=.13,xyz=.18,band=.13,local=.28,flow=.28),
 'local':dict(both=.23,local=.57,flow=.09,band=.11),
 'pose':dict(xyz=.38,xy=.19,flow=.24,local=.19),
 'diffuse':options['diffuse'],
 'arch':dict(rim=.11,xyz=.19,band=.12,flow=.24,local=.34),
 'material':dict(both=.13,rim=.12,local=.25,flow=.5)
}
def tests4():
    train=training()
    tests=combine(full(data(['validation'],'base')),full(data(['validation'],'stress')))
    u,m,count=ids(train);n=len(m);H=np.eye(len(u))[m]
    source=matrixOf(u)
    target=reflected(source)
    F=[.5*(source+target),.5*(source-target)]
    front=np.char.startswith(tests['names'],'scan-')
    B=[np.flatnonzero(train['pid']==i)for i in u if i>=100]
    photo=subdata(train,np.concatenate(B))
    q=np.char.startswith(photo['names'],'studio-')|np.char.startswith(photo['names'],'textured-')
    persons=subdata(photo,q)
    labels=targets(combine(tests,persons))
    G=impact()
    X=setup(train,tests,sorted(set(k for group in variants.values()for k in group)))[1]
    C=kernel(X,n)
    del X
    print('Gram',n,len(labels),flush=True)
    def estimate(K,cfg):
        R=objective(cfg,train)
        return sum(deleted(K[j],H,R*(cfg['odd']if j else 1),F[j],B,j)for j in range(2))
    mask=np.r_[np.ones(len(front),bool),q];views=dev(photo)
    obs=dev(persons);has=include(persons,'studio')
    def errors(Y):
        S=distances(Y[mask],labels,G)
        U=S[:len(front)];D=S[len(front):]
        a=np.vstack([U[front].mean(0),U[~front].mean(0)]+[D[k].mean(0)for k in [~has&obs,~has&~obs,has&obs,has&~obs]])
        loss=a@np.array([.41,.31,.22,.06])
        return float(loss@[.24,.12,.11,.08,.28,.17]),a.tolist(),loss.tolist()
    record=[];picks={};answers={}
    for name,params in variants.items():
        K=[sum(C[k][j]*v for k,v in params.items())for j in range(2)]
        best=None;bestScore=1e6
        for alpha in [.044,.102,.21,.42]:
          for coef in [.64,1.8,4.]:
            cfg=dict(features=params,mode='balanced',alpha=alpha,color=coef,camera=coef,odd=1.5)
            y=estimate(K,cfg)
            score,levels,loss=errors(y)
            item=dict(name=name,config=cfg,errors=levels,score=score,loss=loss)
            record.append(item)
            if score<bestScore:
                picks[name]=item
                bestScore=score;best=y
        print(name,picks[name]['config']['alpha'],picks[name]['config']['color'],round(bestScore,5),np.round(picks[name]['loss'],4),flush=True)
        answers[name]=best[:len(front)][front],best[len(front):][views]
    (root/'sym-picks.json').write_text(json.dumps(picks,indent=1))
    (root/'sym-search.json').write_text(json.dumps(record))
    choice=min(record,key=lambda r:r['score'])
    v,b=answers[choice['name']]
    # Full fit and complete-camera deletion must reproduce both answers.
    cfg=choice['config']
    query=subdata(tests,front)
    diff=abs(apply_model(query,reg(train,cfg))-v).max()
    print('full parity',diff,flush=True)
    assert diff<1e-5
    key=v1[0]+201
    train1=subdata(train,train['pid']!=key);cam=subdata(photo,views)
    err=abs(apply_model(subdata(cam,cam['pid']==key),reg(train1,cfg))-b[cam['pid']==key]).max()
    print('camera parity',err,flush=True)
    assert err<1e-5
    for j,(c,d)in enumerate([('clay',query),('photo',cam)]):
        val={k:t[j] for k,t in answers.items()}
        val['direct']=targets(d)
        save_input(root/('sym-'+c),d,val)
def export(name,key,primary):
    train=training(primary)
    cfg=read(root/'sym-picks.json')[key]['config']
    pid=np.unique(train['pid']);assert not set(pid)&set(parts['test'])
    mean=matrixOf(pid).mean(0)
    average=(mean+reflected(mean[None])[0])*.5
    model=reg(train,cfg)
    q=serialize(model,name,len(pid),len(train['pid']),cfg,average,rank=192)
    (root/(name+'-mean.json')).write_text(json.dumps(inv.parameters(average)))
    test=combine(full(data(['validation'],'base')),subdata(train,dev(train)))
    z=apply_model(test,q)
    print('max compression drift',abs(z-apply_model(test,model)).max(),flush=True)
    (root/(name+'-verify.json')).write_text(json.dumps(dict(zip(test['names'],z.tolist()))))
if __name__=='__main__':
 if sys.argv[1]=='cv':tests4()
 else:export(sys.argv[1],sys.argv[2],'final'in sys.argv)

