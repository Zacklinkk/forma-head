"""Locked surface comparison on the delivered nonlinear mesh.
Raw geometry never enters the RGB inference process. All distances on a
participant share fixed surface draws and transverse rays. Secondary images
are aggregated by participant before statistics.
"""
from holdout import *
import numpy as np
from multiprocessing import Pool
from sections import base, check, solve_transform, samples, Target, zones, mat, score, relief, levels
import inverse as inv
from measured import geometry
from ast_metric import ids
from functools import lru_cache
from ast_depth import front
from collections import defaultdict
qa=Path('qa/v76')
run=bench/'run';reference=bench/'oracle'
points=base[check]
side=(abs(points[:,0])>36)&(points[:,1]<15)
raster=bench/'maps'
def parameters(k,v):
    # Non-identifiability is expected. Normalize scalar errors by the full
    # slider interval. Field errors include only active coordinates in mm.
    x=np.array([v[t] for t in inv.keys])
    d=x[:]-k[:inv.m]
    norm=100*abs(d)/(inv.hi-inv.lo)
    coeff=np.array(v['character']['coeff'])[inv.inside]
    truth=k[inv.m:].reshape(-1,3)[inv.inside]
    return dict(mae=float(norm.mean()),rmse=float(np.mean(norm*norm)**.5),
       field=float(np.mean(abs(coeff-truth))),deltas=norm.tolist())
def pose(o):
    ans={k:o['v'].get(k,0) for k in inv.keys}
    W=o.get('W')or{}
    c=W.get('coeff',[])
    assert len(c)<=len(inv.nodes)
    ans['character']={'coeff':c+[[0.,0.,0.]]*(len(inv.nodes)-len(c))}
    return ans
def analyze(z,target):
    X,R,t=solve_transform(samples(z),target)
    d2,_,_=target.closest(X[check])
    D=np.sqrt(np.maximum(d2,0))
    v={k:float(D[m[check]].mean())for k,m in zones.items()}
    v.update(mean=float(D.mean()),median=float(np.median(D)),p90=float(np.percentile(D,90)),
          scale=float(np.linalg.det(R)**(1/3)),span=float(target.span),
          relative=float(D.mean()*100/target.span),lateral=float(D[side].mean()*100/target.span),sideMM=float(D[side].mean()))
    # Midsagittal depth is a pointwise forward ray error, distinct from a
    # lateral slope or nearest triangle distance.
    probe=front(target.p,target.f,X[check])
    e=X[check,2]-probe
    return v,z@R+t,D,e
def one_case(job):
    group,i,frames,mode=job
    real=group=='real'
    if real:
        target=geometry(i,mode);key=f'real-{i:02d}_{mode}'
    else:
        target=Target(i);key=f'scan-{i:03d}_direct'
    mesh={'mean':mat(reference/'mean.f32'),'direct':mat(reference/(key+'.f32'))}
    hints={};detection={}
    paths=run/group
    for name,v in frames:
        if group=='plain':
            mesh['legacy']=mat(old/f'ast-outputs/scan-{i:03d}-frontal.f32')
        for arm in (['legacy']if group!='plain'and mode!='template'else[])+['pred','joint']+(['three']if not v and mode!='template'else[]):
            if mode=='template'and v:continue
            a=arm if v==0 else arm+'@'+str(v)
            rec=read(paths/f'{name}_{arm}.json')
            ok=not rec.get('failed')
            detection[a]=dict(detected=ok,learned=rec.get('learned')is not None,ms=rec.get('ms'),images=len(rec.get('images',[])))
            if not ok:continue
            hints[a]=rec
            mesh[a]=mat(paths/f'{name}_{arm}.f32')
        if mode=='template'and v==0:
            mesh['legacy']=mat(paths/f'{name}_legacy.f32')
    y=inv.as_vector(oracle_params()[key])
    output={};fits={};maps={};deltas={}
    for a,V in mesh.items():
       s,Q,D,e=analyze(V,target)
       fits[a]=Q;output[a]=s;maps[a]=D;deltas[a]=e
       if a.startswith(('pred','joint','three')):s['parameters']=parameters(y,pose(hints[a]))
       elif a=='mean':s['parameters']=parameters(y,oracle_params()['mean'])
    if group=='plain':
       # Frozen previous 50% depth test stored the exact same surface samples
       # but no complete geometry. No transverse metric is imputed for it.
       half=np.fromfile(old/f'ast-relief/scan-{i:03d}.samples','f').reshape(6,len(ids),3)[3].astype('d')
       output['half']=score(half,target)
       old_metrics=read(old/f'ast-relief/scan-{i:03d}.metrics')
       for prior,label in [('legacy','frontal'),('half','half')]:
           assert abs(output[prior]['relative']-old_metrics[label]['surface'])<.00008
    # Same rays and areas for all conditions including direct.
    section=relief(target,fits)
    ok=np.logical_and.reduce([np.isfinite(e)&(abs(e)<target.span*.42) for e in deltas.values()])
    assert ok.sum()>len(ok)*.65
    for a,e in deltas.items():
       out=output[a]
       out.update(sections=section[a],rays=int(ok.sum()),depthMAE=float(np.abs(e[ok]).mean()),signedDepth=float(e[ok].mean()))
       s=section[a];out['retreat']=s['retreat'];out['inclination']=s['inclination']
       if s['retreat'] is not None:out['depthStepMM']=float(s['retreat']*.01*target.span)
       out['depthZones']={k:dict(absolute=float(abs(e[ok&m[check]]).mean()),bias=float(e[ok&m[check]].mean()))for k,m in zones.items()if(ok&m[check]).any()}
    if group!='stress' and mode!='template' and all(q in maps for q in ['joint','legacy','direct']):
        np.savez(raster/f'{group}-{i:03d}.npz',**{k:v for k,v in maps.items()if '@'not in k})
    unit='mean' if real else 'relative'
    print(group,mode,i,len(output),'valid rays',int(ok.sum()),flush=True)
    return dict(group=group,target=mode,i=i,frames=frames,arms=output,success=detection)
@lru_cache()
def oracle_params():return {k['key']:k['pose']for k in read(reference/'input.json')}
def jobs():
    for g,records in captures().items():
        bundle=defaultdict(list)
        for i,name,v in records:bundle[i].append([name,v])
        for i,views in bundle.items():
           yield g,i,views,'fused'if g=='real'else 'surface'
           if g=='real':yield g,i,views,'template'
def rows_for(records,condition):
    out=[]
    for v in records:
        if condition=='plain'and v['group']=='plain':out.append((v,False))
        if condition=='stress'and v['group']=='stress':out.append((v,True))
        if condition=='sensor'and v['target']=='fused':out.append((v,False))
        if condition=='other'and v['target']=='fused':out.append((v,True))
        if condition=='template'and v['target']=='template':out.append((v,False))
    return out
def metric(s,k):
    obj=s
    for part in k.split('.'):
       if not isinstance(obj,dict):return None
       obj=obj.get(part)
    return obj
def stats(records,condition):
    bunch=rows_for(records,condition)
    primary='relative' if condition in ['plain','stress'] else 'mean'
    metrics=[primary,'mean','relative','median','p90','lateral','sideMM','nose','mouth','malar','forehead','chin','retreat','inclination','depthStepMM','depthMAE','signedDepth','rays','sections.n','parameters.mae','parameters.rmse','parameters.field']
    metrics+=['sections.profile.'+k+'.'+m for k in levels for m in ('retreat','inclination','bias','n')]
    metrics+=['depthZones.'+k+'.'+m for k in zones for m in ('absolute','bias')]
    rows=[];arms=[];eligible=0;detected=0;used=0;timing=[]
    for v,secondary in bunch:
        groups={}
        for key,s in v['arms'].items():
            arm=key.split('@')[0]
            if arm not in ['mean','direct'] and ('@'in key)!=secondary:continue
            groups.setdefault(arm,[]).append(s)
            if arm=='joint':
                used+=int(v['success'][key]['learned'])
                detected+=1
                timing.append(v['success'][key]['ms'][-1])
        eligible+=sum(int(bool(a)==secondary)for _,a in v['frames'])
        summary={}
        for arm,L in groups.items():
            summary[arm]={}
            if arm not in arms:arms.append(arm)
            for k in metrics:
                t=[val for s in L if(val:=metric(s,k))is not None]
                if t:summary[arm][k]=float(np.mean(t))
        rows.append(dict(person=v['i'],arms=summary))
    report={}
    for name in arms:
        vals={}
        for m in metrics:
            t=[q['arms'][name][m]for q in rows if m in q['arms'].get(name,{})]
            if t:vals[m]=dict(n=len(t),mean=float(np.mean(t)),median=float(np.median(t)),p90=float(np.percentile(t,90)))
        report[name]=vals
    for_video={}
    # Each comparison uses the intersection of scored identities.
    for method in ('pred','joint','three'):
        for other in ('legacy','mean','pred','half'):
           if method==other or other not in arms or method not in arms:continue
           comparisons={}
           for m in dict.fromkeys([primary,'sideMM','depthMAE','retreat','inclination','nose','chin']):
             Y=np.array([[q['arms'][k][m]for k in [other,method,'direct']]for q in rows if all(m in q['arms'].get(k,{})for k in [other,method,'direct'])],dtype='d')
             if not len(Y):continue
             x,y,teacher=Y.T
             pair=x-y
             rng=np.random.default_rng(76017)
             boot=rng.integers(len(Y),size=(20000,len(Y)))
             space=(x-teacher).mean()
             gain=float(pair.mean())
             gap=float(gain/space)if space>1e-6 else None
             comparisons[m]=dict(n=len(Y),gain=gain,ci=np.percentile(np.mean(pair[boot],1),[2.5,97.5]).tolist(),wins=int((pair>1e-6).sum()),ties=int((abs(pair)<=1e-6).sum()),closed=gap,remaining=float((y-teacher).mean()))
           for_video[method+'-'+other]=comparisons
    return dict(people=len(rows),detected=detected,eligible=eligible,supervised=used,medianMs=float(np.median(timing)) if timing else None,
                metric=primary,values=report,paired=for_video,peopleScores=rows)
def param_stats(records,c):
    params={}
    for label in ('pred','joint','mean','three'):
        a=[]
        for v,width in rows_for(records,c):
            devs=[s['parameters']['deltas']for k,s in v['arms'].items()if k==label and 'parameters'in s]
            if devs:a.append(np.mean(devs,axis=0))
        if a:params[label]=dict(zip(inv.keys,np.mean(a,axis=0).tolist()))
    return params
def heat():
    q={}
    # Pool over all people BEFORE visualisation. No per-person
    # reconstructed surface, sensor image or RGB image is exported.
    for g in ['plain','real']:
       archives=sorted(raster.glob(g+'-*.npz'))
       groups=defaultdict(list)
       for file in archives:
           with np.load(file)as f:
               for k in f.files:groups[k].append(f[k])
       use=np.arange(len(points))
       q[g]=dict(n=len(archives),distance={k:np.mean(v,0)[use].round(3).tolist()for k,v in groups.items()})
    q['xyz']=points.round(2).tolist()
    save(qa/'average-field.json',q)
def run_score():
    verify()
    raster.mkdir(exist_ok=True)
    tasks=list(jobs())
    result=bench/'measures';result.mkdir(exist_ok=True)
    allrows=[]
    with Pool(int(os.getenv('WORKERS','3')))as pool:
        for item in pool.imap_unordered(scored,tasks,chunksize=1):allrows.append(item)
    records=sorted(allrows,key=lambda o:(o['group'],o['target'],o['i']))
    save(qa/'individual.json',records)
    present(records)
def scored(job):
    group,i,frames,mode=job
    f=bench/'measures'/f'{group}-{i}-{mode}.json'
    if f.exists()and not os.getenv('RESCORE'):return read(f)
    v=one_case(job)
    save(f,v)
    return v
def present(records):
    result={}
    for cond in ['plain','stress','sensor','other','template']:
        scores=stats(records,cond)
        result[cond]=scores
        m=scores['metric']
        print(cond,scores['detected'],scores['eligible'],scores['supervised'],
              {k:round(v[m]['mean'],4)for k,v in scores['values'].items()if m in v},flush=True)
    save(qa/'scores.json',result)
    save(qa/'closeness.json',{cond:param_stats(records,cond)for cond in ['plain','sensor']})
    heat()
if __name__=='__main__':
    if 'report'in sys.argv:present(read(qa/'individual.json'))
    else:run_score()

