from joint import *
from sections import mat,compare,Target
from scene import proxy
def config():
    return read(root/'joint-balanced.json')[0]['config']
def preview():
    train=batch();tests=full(data(['validation'],'base'))
    v,p={},{}
    origin=np.char.startswith(train['names'],'textured-')&np.char.endswith(train['names'],'-0')
    qd=subdata(train,origin)
    cv=read(root/'joint-balanced.json')
    cov,H,weights,L=cv_inputs(train,tests,'balanced')
    target=design(train)
    for i,pose in enumerate(qd['pid']):
        assert qd['names'][i]=='textured-'+poses[pose-101]+'-0'
    q=target[origin]
    p['calibration']=(q.sum(0)-q)/(len(q)-1)
    v['calibration']=np.tile(q.mean(0),(len(tests['pid']),1))
    for k in ('diffuse','slope','shape','mix','patch'):
        cfg=next(e['config']for e in cv if e['name']==k)
        K=sum(cov[x]*r for x,r in cfg['features'].items())
        Y,Z=loo(K,H,weights,L,train,cfg['alpha'],cfg['color'])
        v[k]=Y;p[k]=Z[origin]
        if k=='diffuse':
            # Verify complement formula on a complete refit excluding one
            # full person. Scale and nuisance fit use source-only data.
            a=linear(subdata(train,train['pid']!=101),cfg)
            error=abs(apply_model(subdata(qd,qd['pid']==101),a)-p[k][:1]).max()
            print('delete block error',error,flush=True);assert error<1e-6
            direct=linear(train,cfg)
            error=abs(apply_model(tests,direct)-Y).max()
            assert error<1e-6
            for bits in [8,12,16]:
                z=compress(direct,bits=bits)
                approx=apply_model(tests,z)
                print(bits,'quantization',np.mean(abs(approx-Y)),np.max(abs(approx-Y)),flush=True)
    for t in (p,v):t['ensemble']=np.mean([t[k]for k in ('diffuse','slope','shape','mix')],0)
    save(root/'select-photo',qd,p);save(root/'select-clay',tests,v)
def assess(a):
    tag,i=a
    X=root/f'select-{tag}'
    if tag=='clay':
        t=Target(i);prefix=f'scan-{i:03d}-0'
        teacher=root/f'validate/{prefix}_direct.f32'
    else:
        t=proxy(i);prefix=f'textured-{i}-0'
        teacher=root/f'dev-photo/{prefix}_direct.f32'
    meshes={p.stem[len(prefix)+1:]:mat(p)for p in X.glob(prefix+'_*.f32')}
    meshes.update(mean=mat(root/f'dev-{tag}/{prefix}_mean.f32'),direct=mat(teacher))
    if tag=='clay':
        meshes.update(old=mat(old/f'ast-outputs/scan-{i:03d}-frontal.f32'))
    return compare(t,meshes)
def evaluate():
    for tag,sub in [('clay',parts['validation']),('photo',poses)]:
        with Pool(4)as pool:rows=pool.map(assess,[(tag,i)for i in sub])
        (root/f'select-{tag}/scores.json').write_text(json.dumps(rows))
        for k in sorted(rows[0]):
            s=[r[k]for r in rows]
            dev=np.array([[q['relative'],q['lateral'],q['sections']['retreat'],q['sections']['inclination']]for q in s])
            print('selected',tag,k,dev.mean(0).round(4),sum(r[k]['relative']<r['mean']['relative']for r in rows),sum(r[k]['relative']<r['calibration']['relative']for r in rows),flush=True)
if __name__=='__main__':
    if 'score'in sys.argv:evaluate()
    else:preview()
