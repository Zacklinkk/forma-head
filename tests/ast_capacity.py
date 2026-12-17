"""Capacity probe with privileged 3D shape as input. It is never used for a
photo prediction, template training, or selecting results on individual cases.
3D nearest-surface constraints plus bounded rig parameters; in the last arm,
also allow the web editor's smooth, three-dimensional registration field.
"""
from ast_metric import *
from ast_render import count
basis=folder.parent/'ast-shape'
outputs=folder.parent/'ast-direct'
outputs.mkdir(exist_ok=True)
read=lambda f:json.loads(f.read_bytes())
rules=read(basis/'controls.json')
seed=np.fromfile(basis/'start','f').reshape(-1,3).astype('d')
coords=np.fromfile(basis/'rest','f').reshape(-1,3).astype('d')
assert abs(seed-base).max()<.0001
modes=['small','front','depth','volume']
W=read(folder/'probe.json')['warp']
centers=np.asarray(W['nodes']);std=np.array(W['radius'])
assert len(centers)==67
def loadcol(k):return np.fromfile(basis/('basis-'+k),'f').reshape(-1,3)[fit].astype(float)
D=np.stack([loadcol(v['k'])for v in rules],axis=2)
def initial_constraint(rule):
    a,b=rule['a']-rule['val'],rule['b']-rule['val']
    return [a,b,7. if rule['k'].endswith('Bias')else 4.]
constraints=np.asarray([initial_constraint(v)for v in rules])
def gaussians(p):return np.exp(-.5*(((p[:,None]-centers)/std[None,:,None])**2).sum(-1))
G=gaussians(coords[fit])
def invert(target,mode,initial):
    X,t0,b0=initial
    sel=np.ones(len(rules),bool)if mode in ('depth','volume')else np.array([r[mode]for r in rules])
    d=np.ascontiguousarray(D[:,:,sel]);m=d.shape[-1]
    field=mode=='volume'
    if field:
        L=G.max(0)>.012
        B=G[:,L];v=B.shape[1]*3
    else:v=0
    nr=m+v
    J=np.zeros((nr,))
    lower,upper,pen=constraints[sel].T
    if v:
        sd=np.repeat(std[L],3)
        lower=np.r_[lower,np.full(v,-3.)];upper=np.r_[upper,np.full(v,3.)]
        pen=np.r_[pen,np.interp(sd,[12,21,34],[4.,2.6,1.9])]
    a=t0.copy();b=b0.copy();limits=np.diag(np.r_[[.9,.9,1.1,1.6,1.6,1.6,1.5],pen])
    for it in range(8):
        y=seed[fit]+np.einsum('ijk,k->ij',d,J[:m])
        if field:y+=B@J[m:].reshape(-1,3)
        y=y@a+b
        _,ind,M=target.closest(y)
        N=unit(target.n[target.f[ind]].mean(1))
        err=((M-y)*N).sum(1)
        w=1./np.sqrt(1+(err/1.65)**2)
        ctr=y.mean(0);u=y-ctr
        H0=np.column_stack((N,np.cross(u,N)/60,(N*u).sum(1)/60))
        proj=N@a.T
        H1=np.einsum('ijk,ij->ik',d,proj)
        if v:
            H2=(B[:,:,None]*proj[:,None]).reshape(len(y),-1)
            H=np.column_stack([H0,H1,H2])
        else:H=np.column_stack([H0,H1])
        ht=H.T*w
        rhs=ht@err;rhs[7:]-=pen*J
        mat=ht@H+limits
        # Damped active-set box solve
        locked=np.zeros(7+nr,bool);sol=np.zeros(nr+7)
        for rep in range(5):
           free=~locked
           sol[free]=np.linalg.solve(mat[free][:,free],rhs[free]-mat[free][:,locked]@sol[locked])
           raw=J+sol[7:]
           bound=raw.clip(lower,upper);bad=(abs(bound-raw)>1e-8)&~locked[7:]
           if not bad.any():break
           locked[7:]|=bad
           sol[7:][bad]=(bound-J)[bad]
        J=.2*J+.8*bound
        rot=Rotation.from_rotvec(sol[3:6]*.8/60).as_matrix().T*np.exp(np.clip(sol[6]*.8/60,-.035,.035))
        a=a@rot;b=(b-ctr)@rot+ctr+sol[:3]*.8
    params={e['k']:round(float(val+e['val']),5)for e,val in zip([r for r,x in zip(rules,sel)if x],J)}
    for k in params:
        if k.endswith('Bias'):
            z=max(0,1-abs(params.get(k[:-4],0)));params[k]=float(np.clip(params[k],-z,z))
    if field:
        c=np.zeros_like(centers,dtype=float)
        c[L]=J[m:].reshape(-1,3)
        # Band-limit displacement and slope with the same scale as the viewer.
        test=np.vstack([coords[::15],centers])
        g=gaussians(test)
        dis=np.linalg.norm(g@c,axis=1).max()
        jac=np.einsum('ij,ijk,jl->ikl',-g/std**2,test[:,None]-centers,c,optimize=True)
        slope=np.linalg.norm(jac,axis=(1,2)).max()
        factor=min(1,5.2/max(.001,dis),.31/max(.001,slope))
        params['character']={**W,'coeff':np.round(c*factor,5).tolist()}
    return params
if __name__=='__main__':
    job,jobs=int(os.getenv('JOB','0')),int(os.getenv('JOBS','1'))
    frames=count()
    if len(sys.argv)>1:frames=[i for i in frames if i<=int(sys.argv[1])]
    for i in frames[job::jobs]:
        f=outputs/f'scan-{i:03d}.json'
        if f.exists()and not os.getenv('REPLACE'):continue
        t=Target(i);init=solve_transform(seed,t)
        data={k:invert(t,k,init)for k in modes}
        f.write_text(json.dumps(data,allow_nan=False))
        print(i,tuple(map(len,data.values())),flush=True)
