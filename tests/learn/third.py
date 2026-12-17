"""Subject-isolated validation. Studio photographs of 10 Multiface participants
are paired with one mesh timestamp each. A held camera is not a held person.
Separate all observations from each source face together for group deletion.
"""
from alternate import *
from mf_reference import studio,v1
def camera_features():
    out=root/'studio/cache.npz'
    if out.exists():return dict(np.load(out))
    d=read(root/'studio/results.json')
    keys=[k for k in sorted(d) if d[k].get('obs')]
    p=np.array([d[k]['obs']['points'] for k in keys])
    t=np.array([d[k]['obs']['mat'] for k in keys]).reshape(-1,4,4)
    cam=matrices(dict(names=np.array(keys),points=p,mat=t,pid=np.array([201+int(k.split('-')[1])for k in keys])))
    with Pool(4)as pool:r=pool.map(eyes,[(str(root/'studio'/(k+'.png')),a,b)for k,a,b in zip(keys,p,t)])
    for k,v in zip(forms[2:],zip(*r)):cam[k]=np.stack(v)
    assert len(keys)==70 and len(np.unique(cam['pid']))==10
    np.savez(out,**cam)
    return cam
def trainset(primary=False):
    return combine(batch(primary),camera_features())
def dev(sub):
    z=np.char.endswith(sub['names'],'-0')
    return z & (np.char.startswith(sub['names'],'studio-')|np.char.startswith(sub['names'],'textured-'))
def include(t,kind):
    if kind=='clay':return t['pid']<100
    if kind=='rgb':return (t['pid']>=100)&(t['pid']<200)
    if kind=='studio':return t['pid']>=200
    raise KeyError(kind)
def targets(d):return matrixOf(d['pid'])
def impact():
    # Error proxy in the neutral tangent space. Project out similarity
    # transforms. Final reporting always uses nonlinear replay on triangles.
    m=inv.m;r=inv.seed-inv.seed.mean(0)
    delta=np.zeros((len(r),3,inv.count))
    delta[:,:,:m]=inv.D
    for i,ok in enumerate(np.flatnonzero(inv.inside)):
        delta[:,:,m+3*ok:m+3*ok+3]=inv.G[:,i,None,None]*np.eye(3)
    axes=np.stack([np.broadcast_to(v,r.shape)for v in np.eye(3)]+[np.cross(r,v)for v in np.eye(3)]+[r],-1)
    B=delta.reshape(-1,inv.count)
    Q=np.linalg.qr(axes.reshape(-1,7))[0]
    B=(B-Q@(Q.T@B)).reshape(delta.shape)
    R=mat(inv.d/'center.f32')[inv.tri]
    normal=inv.unit(np.cross(R[:,1]-R[:,0],R[:,2]-R[:,0]))
    A=(B*normal[:,:,None]).sum(1)
    side=(np.abs(inv.rest[:,0])>37)&(inv.rest[:,1]<25)
    depth=B[:,2,:]
    def g(v):
        x=v.reshape(-1,inv.count)
        return x.T@x/len(v)
    return [g(A),g(A[side]),g(depth[side]),g(B)]
def distances(Y,ref,metric):
    # Bound controls at application limits, then compare predictions per person.
    e=Y-ref
    e[:,:inv.m]=Y[:,:inv.m].clip(inv.lo,inv.hi)-ref[:,:inv.m]
    return np.stack([np.sqrt(np.maximum(0,(e@M*e).sum(1)))for M in metric],1)
def search():
    train=trainset();tests=full(data(['validation'],'base'))
    u,ix,count=ids(train)
    ref=subdata(train,train['pid']<100)
    all_data=combine(train,tests)
    H=np.eye(len(u))[ix];F=matrixOf(u)
    cov={}
    for k in forms:
        X=basis(all_data,k,features(ref,k))
        cov[k]=X@X[:len(ix)].T
    G=impact()
    weights=weighted(train,'balanced')
    record=[];answers={}
    fronts=dev(train);tv=targets(tests);rr=F[ix][fronts]
    photo=subdata(train,fronts)
    checks=0
    for name in ('diffuse','slope','mix','shape','field','patch','refine'):
        cfg=options[name]
        K=sum(cov[x]*r for x,r in cfg.items())
        for alpha in (.024,.055,.13,.29):
            for color,camera in [(3.4,0),(1.4,1.4),(3.4,3.4),(3.4,7.),(2.5,12.)]:
                w=weights.copy()
                w[include(train,'rgb')]*=color
                # A high ridge limit removes all real-camera-labelled rows,
                # while keeping normalization fixed to the source split.
                w[include(train,'studio')]*=max(camera,1e-8)
                V,B=loo(K,H,w,F,train,alpha,1.)
                d=distances(V,tv,G)
                e=distances(B[fronts],rr,G)
                m=np.vstack([d.mean(0),e[include(photo,'rgb')].mean(0),e[include(photo,'studio')].mean(0)])
                loss=m@np.array([.46,.29,.18,.07])
                score=loss@np.array([.43,.23,.34])
                tag=name+'_'+str(checks);checks+=1
                row=dict(name=name,id=tag,config=dict(features=cfg,alpha=alpha,color=color,camera=camera,mode='balanced'),loss=loss.tolist(),score=score,metrics=m.tolist())
                record.append(row)
                answers[tag]=(V,B[fronts])
    record.sort(key=lambda o:o['score'])
    (root/'fold-search.json').write_text(json.dumps(record,indent=1))
    pick={}
    for name in ('diffuse','slope','mix','shape','field','patch','refine','render','pilot'):
        if name=='render':item=next(q for q in record if q['config']['camera']==0)
        elif name=='pilot':item=next(q for q in record if q['config']['camera']==0 and q['name']=='diffuse' and q['config']['alpha']==.055)
        else:item=next(q for q in record if q['name']==name)
        c=item['config']
        print(name,item['id'],c['alpha'],c['color'],c['camera'],np.array(item['loss']).round(3),'score',round(item['score'],4),flush=True)
        pick[name]=item
    # Confirm that true refitting with a complete person's seven images
    # removed reproduces the leave-out predictions including the intercept.
    item=record[0]
    v,b=answers[item['id']]
    i=v1[0]+201
    q=train['pid']==i
    reg=linear(subdata(train,~q),item['config'],targets(subdata(train,~q)))
    err=np.max(np.abs(apply_model(subdata(photo,photo['pid']==i),reg)-b[photo['pid']==i]))
    assert err<.00001,err
    print('full person left-out vs rank update',err,flush=True)
    (root/'fold-picks.json').write_text(json.dumps(pick,indent=1))
    for j,subset0 in enumerate([tests,photo]):
        obs=include(subset0,'clay')if j==0 else np.ones(len(photo['names']),bool)
        pred={k:answers[item['id']][j]for k,item in pick.items()}
        pred['direct']=targets(subset0)
        avg=F.mean(0)
        pred['mean']=np.tile(avg,(len(subset0['pid']),1))if not j else (F.sum(0)-targets(subset0))/(len(u)-1)
        save_input(root/('fold-clay' if not j else 'fold-photo'),subset0,pred)
def save_input(directory,group,y):
    directory.mkdir(exist_ok=True)
    jobs=[]
    for variant,Y in y.items():
        for image,z in zip(group['names'],Y):
            overflow=np.linalg.norm((z[:inv.m]-np.clip(z[:inv.m],inv.lo,inv.hi))/(inv.hi-inv.lo))/np.sqrt(inv.m)
            jobs.append(dict(key=image+'_'+variant,pose=inv.parameters(z),overflow=overflow))
    (directory/'input.json').write_text(json.dumps(jobs,allow_nan=False))
def make(name,key,primary):
    cfg=read(root/'fold-picks.json')[key]['config']
    train=trainset(primary)
    if not cfg.get('camera'):train=subdata(train,train['pid']<200)
    pid=np.unique(train['pid']);average=matrixOf(pid).mean(0)
    y=targets(train)
    reg=linear(train,cfg,y)
    q=serialize(reg,name,len(pid),len(y),cfg,average)
    (root/(name+'-mean.json')).write_text(json.dumps(inv.parameters(average)))
    test=combine(full(data(['validation'],'base')),subdata(train,dev(train)))
    z=apply_model(test,q)
    print('compression mae',np.mean(np.abs(z-apply_model(test,reg))))
    (root/(name+'-verify.json')).write_text(json.dumps(dict(zip(test['names'],z.tolist()))))
def group(k):
 if k.startswith('studio-'):return 'studio',studio(int(k.split('-')[1]))
 if k.startswith('textured-'):return 'rgb',proxy(k[9:17])
 return 'clay',Target(int(k.split('-')[1]))
def score_one(pair):
 path,k=pair
 name,t=group(k)
 meshes={p.stem[len(k)+1:]:mat(p)for p in path.glob(k+'_*.f32')}
 return dict(name=name,scores=compare(t,meshes),key=k)
def evaluate():
    tasks=[]
    for d in [root/'fold-clay',root/'fold-photo']:
        todo=read(d/'input.json')
        tasks.extend((d,x)for x in sorted(set(q['key'].rsplit('_',1)[0]for q in todo)))
    with Pool(5)as pool:res=pool.map(score_one,tasks)
    (root/'fold-scores.json').write_text(json.dumps(res))
    for k in sorted(res[0]['scores']):
        table=[]
        for groupName in ['clay','rgb','studio']:
            q=[m['scores'][k]for m in res if m['name']==groupName]
            a=np.mean([[r['relative'],r['lateral'],r['sections']['retreat'],r['chin'],r['mouth']]for r in q],0)
            table.append(a)
        print(k,np.round(table,4).tolist(),flush=True)
if __name__=='__main__':
 if sys.argv[1]=='cv':search()
 elif sys.argv[1]=='evaluate':evaluate()
 else:make(sys.argv[1],sys.argv[2],'final'in sys.argv)
