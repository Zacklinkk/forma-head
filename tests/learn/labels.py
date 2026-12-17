"""Teacher = a constrained inverse solve on real standardized 3D surfaces.
Derivatives below are for model selection only. Final scores replay the JS rig.
"""
import sys, numpy as np
from pathlib import Path
from input import root,old,read
sys.path.insert(0,'tests')
from ast_metric import samples,T,A,faces,base,maparea,zones
basis=old/'ast-shape'
rules=read(basis/'controls.json')
keys=[z['k']for z in rules]
warp=read(old/'ast-outputs/probe.json')['warp']
nodes=np.asarray(warp['nodes']);radii=np.asarray(warp['radius'])
nk=len(keys)
n=nk+nodes.size
lo=np.r_[[v['a']for v in rules],np.full(n-nk,-3)]
hi=np.r_[[v['b']for v in rules],np.full(n-nk,3)]
coords=np.fromfile(basis/'rest','f').reshape(-1,3).astype('d')
testsites=np.vstack([coords[::15],nodes])
g=np.exp(-.5*(((testsites[:,None]-nodes)/radii[None,:,None])**2).sum(-1))
dg=-g[:,:,None]/radii[None,:,None]**2*(testsites[:,None]-nodes)
def gradients():
    # local surface normal error, with the similarity orbit eliminated
    index=slice(None,None,4)
    P=base[index];N=maparea(A,faces[index])[1];Z=P-P.mean(0)
    H=np.column_stack([N,np.cross(Z,N)/60,(N*Z).sum(1)/60])
    V=np.stack([np.fromfile(basis/('basis-'+k),'f').reshape(-1,3)[index]for k in keys],axis=2)
    G=np.exp(-.5*(((coords[index,None]-nodes)/radii[None,:,None])**2).sum(-1))
    B=np.c_[np.einsum('ijk,ij->ik',V,N),(G[:,:,None]*N[:,None]).reshape(len(P),-1)]
    B-=H@np.linalg.lstsq(H,B,rcond=None)[0]
    zones={'all':np.ones(len(P),bool),'lateral':(abs(P[:,0])>36)&(P[:,1]<15),'jaw':P[:,1]<-64,'center':abs(P[:,0])<24}
    return {k:(B[a].T@B[a])/a.sum() for k,a in zones.items()}
def teacher(i):
    d=read(old/f'ast-direct/scan-{i:03d}.json')['volume']
    return vector(d)
def vector(d):
    assert d['character']['nodes']==warp['nodes'] and d['character']['radius']==warp['radius']
    return np.r_[[d[k]for k in keys],np.ravel(d['character']['coeff'])]
def safe_vector(x):
    y=np.clip(x,lo,hi)
    for i,k in enumerate(keys):
        if k.endswith('Bias'):
            w=max(0.,1-abs(y[keys.index(k[:-4])]))
            y[i]=np.clip(y[i],-w,w)
    d=y[nk:].reshape(-1,3)
    alpha=np.max(np.linalg.norm(g@d,axis=1))
    beta=np.max(np.linalg.norm(np.einsum('ijk,jr->ikr',dg,d,optimize=True),axis=(1,2)))
    d*=min(1,5.2/max(.001,alpha),.31/max(.001,beta))
    return y
def controls(x):
    v=safe_vector(x)
    return {**{k:round(float(q),6)for k,q in zip(keys,v)},'character':{**warp,'coeff':np.round(v[nk:].reshape(-1,3),6).tolist()}}
def metrics(Y,P,grams):
    E=np.clip(P,lo,hi)-Y
    return [float(np.sqrt(np.maximum(0,((E@gram)*E).sum(1))).mean()) for gram in grams.values()]
if __name__=='__main__':
 from split import parts
 grams=gradients();x=np.stack([teacher(i)for i in parts['train']])
 print(x.shape,'mean proxy',metrics(x,x.mean(0),grams))
 print(sorted(zip(keys,x[:,:nk].mean(0).round(2),x[:,:nk].std(0).round(2)),key=lambda z:-z[2])[:14])
 print(np.max(abs(np.array([vector(controls(y)) for y in x])-x)))
