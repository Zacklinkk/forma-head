"""A transfer estimator constructed from per-image measurements and
aggregate statistics. Export a compact constant operator (SVD basis), never
training examples, per-subject labels or vertex lists."""
from fusion import *
from pixels import patch
from probe import save
from paired import poses
import struct,cv2
def compose(train,features,mode,alpha,center=True,power=.3):
    yids,ix,_=ids(train)
    Y=np.stack([teacher(i)for i in yids]);avg=Y.mean(0)
    w=np.sqrt(weight(train,mode))
    K=np.eye(len(w))*alpha
    pre={}
    for k,v in features.items():
        X,p=process(train,k,mode,None,[],center,power)
        X*=w[:,None]
        K+=v*(X@X.T)
        pre[k]=(X,p)
    J=np.linalg.solve(K,np.eye(len(Y))[ix]*w[:,None])
    V=J@(Y-avg)
    result={};bias=avg.copy();pose=None
    for k,v in features.items():
        X,p=pre[k];B=X.T@V*(v/p['scale'][:,None])
        bias-=p['mean']@B
        pose=-p['cor']@B if pose is None else pose-p['cor']@B
        result[k]=B
    result['nuisance']=pose
    return dict(matrix=result,bias=bias,avg=avg)
def compose_single(train,cfg):
    mode=fit(train,**cfg)
    return dict(matrix={cfg['form']:mode['matrix'][:-12],'nuisance':mode['matrix'][-12:]},bias=mode['bias'],avg=mode['avg'])
def compress(model,bits=12,rank=90):
    W=np.vstack(list(model['matrix'].values()))
    U,S,V=np.linalg.svd(W,full_matrices=False)
    keep=min(int((S>1.e-8*S.max()).sum()),rank)
    U=U[:,:keep]*S[:keep];V=V[:keep].T
    def quantize(M):
        scale=np.maximum(abs(M).max(0),1e-16)/(2**(bits-1)-1)
        values=np.round(M/scale).astype('<i2'if bits>8 else 'i1')
        return values,scale
    pu,su=quantize(U);pv,sv=quantize(V)
    return dict(U=pu,V=pv,scale=su*sv,model=model,features=list(model['matrix']))
def matrix(a,form):
    if form=='nuisance':return a['nuisance']
    if form in a:return a[form]
    return raw(a,form)
def apply_model(a,reg):
    if 'U' in reg:
        X=np.column_stack([matrix(a,k)for k in reg['features']])
        return ((X@reg['U'])*reg['scale'])@reg['V'].T+reg['model']['bias']
    return sum(matrix(a,k)@M[:,:] for k,M in reg['matrix'].items())+reg['bias']
def exposed(V):
    Y=np.array([safe_vector(x) for x in V])
    delta=np.sqrt(np.mean(((Y-V)/(hi-lo))**2,axis=-1))
    return Y,delta
def photo(q):
    d=read(root/q/'results.json')
    names=[n for n,v in d.items() if v.get('obs')]
    if q=='textured':names=[n for n in names if n[9:17] in poses]
    if q=='textured':names=[n for n in names if n.endswith('-0')]
    p=np.stack([d[n]['obs']['points']for n in names])
    R=np.stack([d[n]['obs']['mat']for n in names]).reshape(-1,4,4)
    Z=matrices(dict(names=np.array(names),points=p,mat=R))
    f=[patch(cv2.imread(str(root/q/(n+'.png'))),x,m) for n,x,m in zip(names,p,R)]
    for k,l in zip(['light','band','flow','local'],zip(*f)):Z[k]=np.stack(l)
    return Z
def learned(tag,reg='train'):
    train=data([reg]if reg=='train'else ['train','validation'],'train')
    if tag in ['xyz','z','norm','sides','xy']:
        return compose_single(train,read(root/f'select-{tag}.json')[0]['config'])
    if tag=='mix':
        c0=read(root/'fusion-center.json')[0]['config']
    if tag=='mean':
        avg=np.stack([teacher(i)for i in ids(train)[0]]).mean(0)
        return dict(matrix={'nuisance':np.zeros((12,n))},bias=avg,avg=avg)
    if tag=='local':
        c0=read(root/'fusion-base.json')[0]['config']
    if tag=='light':
        c0=dict(features={'light':1},mode='base',alpha=.012)
    if tag=='combo':
        c0=dict(features={'xyz':.67,'local':.33},mode='base',alpha=.022)
    if tag=='reg':
        c0=dict(features={'xyz':.83,'local':.07,'band':.04,'flow':.06},mode='base',alpha=.067)
    if tag=='robust':
        c0=dict(features={'xyz':.7,'local':.3},mode='center',alpha=.1)
    if tag=='smooth':
        c0=dict(features={'xyz':.23,'z':.19,'local':.58},mode='base',alpha=.09)
    return compose(train,**c0)
def forecast():
    sets={'clay':data(['validation'],'base'),'photo':photo('textured')}
    print({k:len(v['names'])for k,v in sets.items()},flush=True)
    allout={k:{}for k in sets}
    for tag in ('mean','xyz','z','norm','mix','local','light','combo','reg','robust','smooth'):
        mod=learned(tag)
        for k,v in sets.items():
            pred=apply_model(v,mod)
            allout[k][tag]=pred
            _,noise=exposed(pred)
            print(k,tag,'distance outside limits',round(float(noise.mean()),5),flush=True)
    for k,v in sets.items():save(root/f'dev-{k}',v,allout[k])
if __name__=='__main__':forecast()
