"""Reproducible export and dev-only whole subject deletion replay.
Two calibrated channels share the same 410 editable output coordinates.
The confidence calculation has no class label, metadata or second photograph.
"""
from reliability import *
import hashlib
qa=Path('qa/v76')
def configs():
    default=read(root/'profile-picks.json')['tangent']['config']
    paired=read(root/'sym-picks.json')['pose']['config']
    light=read(root/'controlled-search.json')[0]['params']
    return dict(default=default,reflection=paired,light=light,coefficient=.5,rank=23)
def combine_maps(regs,weights):
    bias=np.zeros(inv.count);center=np.zeros(inv.count);matrices={}
    for fit,mass in zip(regs,weights):
        bias+=mass*fit['bias'];center+=mass*fit['avg']
        for k,m in fit['matrix'].items():
            keys=[(k,m)]if k!='both'else [('xyz',m[:1404]),('xy',m[1404:])]
            for a,t in keys:
                if a not in matrices:matrices[a]=np.zeros_like(t)
                matrices[a]+=mass*t
    return dict(matrix=matrices,bias=bias,avg=center)
def make(data,cfg):
    k=cfg['coefficient']
    general=linear(data,cfg['default'],targets(data))
    reflected_reg=reg(data,cfg['reflection'])
    robust=combine_maps([general,reflected_reg],[1-k,k])
    plain=controlled(data)
    detail=linear(plain,cfg['light'],targets(plain))
    _,gate,table=support(data,cfg['rank'])
    return robust,detail,gate,table
def quantize(m,data):
    z=compress(m,bits=16,rank=192)
    # Preserve the floating-point prediction at the training feature
    # centroid. Rounding the basis otherwise leaves a small constant bias,
    # especially on shape coordinates with a large common offset.
    avg=np.concatenate([matrix(data,k).mean(0)for k in z['features']])
    expected=avg@np.vstack(list(m['matrix'].values()))
    approx=((avg@z['U'])*z['scale'])@z['V'].T
    calibrated=m['bias']+(expected-approx)
    z['model']={**m,'bias':calibrated}
    encode=lambda t:base64.b64encode(t.astype('<i2').tobytes()).decode()
    doc=dict(code='forma.input.v1',forms=z['features'],rank=z['U'].shape[1],U=encode(z['U']),V=encode(z['V']),scale=z['scale'].tolist(),bias=calibrated.tolist())
    return z,doc
def make_operator(tag,primary):
    train=training(primary)
    u=np.unique(train['pid'])
    assert len(u)==(94 if primary else 80) and not set(u)&set(parts['test'])
    assert len(set(train['names']))==len(train['names'])
    cfg=configs()
    robust,detail,gate,table=make(train,cfg)
    zr,doc=quantize(robust,train);zd,coarse=quantize(detail,controlled(train))
    average=matrixOf(u).mean(0)
    cohort={'people':len(u),'frames':len(train['pid'])}
    doc.update(center=robust['avg'].tolist(),keys=inv.keys,lo=inv.lo.tolist(),hi=inv.hi.tolist(),nodes=inv.nodes.tolist(),radius=inv.radii.tolist(),indices=indices,cohort=cohort,source=cfg,average=average.tolist(),support=table,detail=coarse)
    dest=root/(tag+'.json')
    dest.write_text(json.dumps(doc,separators=(',',':'),allow_nan=False))
    print('weights',tag,cohort,doc['rank'],coarse['rank'],dest.stat().st_size,hashlib.sha256(dest.read_bytes()).hexdigest(),flush=True)
    (root/(tag+'-mean.json')).write_text(json.dumps(inv.parameters(average)))
    check=combine(full(data(['validation'],'base')),subdata(train,dev(train)))
    w=gate(check)[:,None]
    Y=(1-w)*apply_model(check,zr)+w*apply_model(check,zd)
    e=abs(Y-((1-w)*apply_model(check,robust)+w*apply_model(check,detail)))
    print('compression mean/maximum',e.mean(),e.max(),flush=True)
    assert e.max()<.003
    (root/(tag+'-verify.json')).write_text(json.dumps(dict(zip(check['names'],Y.tolist()))))
    if primary:
        stats={**cohort,'conditional':cfg,'rank':[doc['rank'],coarse['rank']],'digest':hashlib.sha256(dest.read_bytes()).hexdigest(),'controls':inv.m,'triples':len(inv.nodes),'supported':len(inv.L0),'fixedZero':[int(i)for i in np.where(~inv.inside)[0]],
        'data':[dict(source=k,identities=len(np.unique(train['pid'][q])),images=int(q.sum()),labels=[int(a)for a in np.unique(train['pid'][q])])for k in ['clay','rgb','studio']for q in [include(train,k)]],
        'compression':dict(mean=float(e.mean()),maximum=float(e.max()))}
        (qa/'model.json').write_text(json.dumps(stats,indent=2)+'\n')
    else:save_input(root/'channel-clay',subdata(check,np.arange(len(check['names']))<14),dict(mixed=Y[:14],general=apply_model(check,robust)[:14]))
def out_of_fold():
    # Reuse leave-one-person-out arrays from the independent calibration
    # studies. They were verified against full deletion in the training code.
    d=training(False)
    query=subdata(d,dev(d))
    def matrix(group,key):
        jobs=read(root/(group+'-photo')/'input.json')
        idx={o['key']:o['pose']for o in jobs}
        return np.vstack([inv.as_vector(idx[str(k)+'_'+key])for k in query['names']])
    cf=configs()
    k=cf['coefficient']
    general=(1-k)*matrix('profile','tangent')+k*matrix('sym','pose')
    Y=controlled(d);detail=linear(Y,cf['light'],targets(Y))
    _,gate,t=support(d,cf['rank']);w=gate(query)[:,None]
    mix=general*(1-w)+apply_model(query,detail)*w
    save_input(root/'channel-photo',query,dict(mixed=mix,general=general))
    print('RGB front local lighting support mass',w.ravel().round(3).tolist(),flush=True)
if __name__=='__main__':
    make_operator(sys.argv[1],'final'in sys.argv)
    if 'final'not in sys.argv:out_of_fold()
