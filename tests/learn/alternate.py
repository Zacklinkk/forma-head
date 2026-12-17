"""Extended geometry teacher with a normal camera-space learning objective.
Comparison uses the old rig controls and the new lateral controls at identical
surface and depth locations. No per-subject information in a delivered model.
"""
from joint import *
from selection import config
import inverse as inv
from multiprocessing import Pool
from scene import proxy
from sections import mat,compare,Target
import base64,json,hashlib
from pixels import indices
baseDir=inv.d
@lru_cache(None)
def target(i):
 return inv.as_vector(read(baseDir/'teachers'/f'{i:03d}.json'))
def matrixOf(k):
 return np.vstack([target(i)for i in k])
def serialize(reg,name,people,sampleCount,cfg,average,rank=100):
    q=compress(reg,bits=16,rank=rank)
    word=lambda m:base64.b64encode(m.astype('<i2').tobytes()).decode('ascii')
    m=dict(code='forma.input.v1',rank=q['U'].shape[1],forms=q['features'],U=word(q['U']),V=word(q['V']),scale=q['scale'].tolist(),bias=reg['bias'].tolist(),center=reg['avg'].tolist(),keys=inv.keys,lo=inv.lo.tolist(),hi=inv.hi.tolist(),nodes=inv.nodes.tolist(),radius=inv.radii.tolist(),indices=indices,cohort=dict(people=people,frames=sampleCount),source=cfg,average=average.tolist())
    out=root/f'{name}.json'
    out.write_text(json.dumps(m,separators=(',',':'),allow_nan=False))
    print(name,q['U'].shape,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest(),flush=True)
    return q
def make(primary=False):
    train=batch(primary);cfg=config()
    pid=np.unique(train['pid']);average=matrixOf(pid).mean(0)
    y=matrixOf(train['pid'])
    reg=linear(train,cfg,y)
    name='full' if primary else 'second'
    q=serialize(reg,name,len(pid),len(y),cfg,average)
    (root/(name+'-mean.json')).write_text(json.dumps(inv.parameters(average)))
    dev=full(data(['validation'],'base'))
    origin=np.char.startswith(train['names'],'textured-')&np.char.endswith(train['names'],'-0')
    sd=subdata(train,origin)
    check=combine(dev,sd)
    r=apply_model(check,q)
    (root/(name+'-verify.json')).write_text(json.dumps(dict(zip(check['names'],r.tolist()))))
    if primary:return
    cov,H,weights,_=cv_inputs(train,dev,'balanced')
    cv=read(root/'joint-balanced.json')
    y=matrixOf(sd['pid'])
    photos={'direct2':y,'prior':(y.sum(0)-y)/(len(y)-1)}
    scans={'direct2':matrixOf(dev['pid']),'prior':np.tile(matrixOf(np.unique(train['pid'][train['pid']<100])).mean(0),(len(dev['pid']),1))}
    for k in ('diffuse','mix','slope','shape'):
        cfg=next(q['config']for q in cv if q['name']==k)
        K=sum(cov[x]*r for x,r in cfg['features'].items())
        V,B=loo(K,H,weights,matrixOf(pid),train,cfg['alpha'],cfg['color'])
        scans[k]=V;photos[k]=B[origin]
    for tag,dataSet,out in [('photo',sd,photos),('clay',dev,scans)]:
        path=root/f'alt-{tag}';path.mkdir(exist_ok=True)
        jobs=[]
        for method,Y in out.items():
            for image,z in zip(dataSet['names'],Y):
                overflow=np.linalg.norm((z[:inv.m]-np.clip(z[:inv.m],inv.lo,inv.hi))/(inv.hi-inv.lo))/np.sqrt(inv.m)
                jobs.append(dict(key=image+'_'+method,pose=inv.parameters(z),overflow=overflow))
        (path/'input.json').write_text(json.dumps(jobs,allow_nan=False))
def assess(a):
    tag,i=a
    pred=root/f'alt-{tag}'
    if tag=='clay':
        t=Target(i);prefix=f'scan-{i:03d}-0'
        teacher=root/f'validate/{prefix}_direct.f32'
    else:
        t=proxy(i);prefix=f'textured-{i}-0'
        teacher=root/f'dev-photo/{prefix}_direct.f32'
    meshes={p.stem[len(prefix)+1:]:mat(p)for p in pred.glob(prefix+'_*.f32')}
    meshes.update(first=mat(root/f'select-{tag}/{prefix}_diffuse.f32'),direct=mat(teacher))
    return compare(t,meshes)
def evaluate():
    for tag,sub in [('clay',parts['validation']),('photo',poses)]:
        with Pool(4)as pool:rows=pool.map(assess,[(tag,i)for i in sub])
        (root/f'alt-{tag}/scores.json').write_text(json.dumps(rows))
        for k in sorted(rows[0]):
            s=[r[k]for r in rows]
            dev=np.array([[q['relative'],q['lateral'],q['sections']['retreat'],q['sections']['inclination'],q['chin'],q['nose']]for q in s])
            print('alt',tag,k,dev.mean(0).round(4),sum(r[k]['relative']<r['first']['relative']for r in rows),sum(r[k]['relative']<r['prior']['relative']for r in rows),flush=True)
if __name__=='__main__':
    if 'score'in sys.argv:evaluate()
    else:make('final'in sys.argv)
