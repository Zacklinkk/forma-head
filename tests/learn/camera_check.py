"""Exploratory recheck, after opening the originally locked results.
The original input, reference, metrics, and results are read-only. This
recheck cannot be labelled as another prospective or independent test."""
import json,sys,os
from pathlib import Path
from multiprocessing import Pool
from holdout import verify,bench,parts,people,qa,save,sha,read,root
from sections import mat,relief,Target
from measured import geometry
from score_blind import analyze
import numpy as np
def plan():
    required=['src/lib/view-consensus.js','tests/learn/cameras.mjs','tests/learn/camera_check.py',
    'qa/v76/scores.json','qa/v76/lock.json','tests/learn/cameras_dev.py','build/v76/devViews-scores.json']
    return {k:sha(Path(k))for k in required}
def run(job):
    mode,tag,index=job
    c=tag=='plain'
    code=f'scan-{index:03d}'if c else f'real-{index:02d}'
    target=Target(index)if c else geometry(index,'fused')
    arms=dict(single=bench/f'run/{tag}/{code}-0_joint.f32',original=bench/f'run/{tag}/{code}-0_three.f32',
        adjusted=root/f'{mode}Views-{tag}/{code}-0_chosen.f32',
        reference=bench/'oracle'/(code+('_direct' if c else '_fused')+'.f32'))
    views={};data={}
    for k,f in arms.items():
        s,v,_,_=analyze(mat(f),target)
        data[k]=s;views[k]=v
    # Match rays again over these four fits specifically.
    sections=relief(target,views)
    props={'method':tag,'i':index}
    for k,s in data.items():
        props[k]={m:s[m]for m in ('relative','mean','lateral','nose','mouth','chin','sideMM')}
        props[k].update({m:sections[k][m]for m in ('retreat','inclination','n')})
    print(tag,index,round(data['adjusted']['relative'if c else'mean'],4),flush=True)
    return props
def report(mode,records):
    original=read(qa/'scores.json')
    ans={}
    for key,group in [('plain','plain'),('sensor','real')]:
        r=[z for z in records if z['method']==group]
        metric=original[key]['metric']
        a={}
        for k in ('single','original','adjusted','reference'):
            a[k]={v:float(np.mean([q[k][v]for q in r if q[k][v] is not None]))for v in r[0][k]}
        for k,l in [('single','joint'),('original','three'),('reference','direct')]:
            assert abs(a[k][metric]-original[key]['values'][l][metric]['mean'])<.00005
        gains={}
        for k in ['single','original']:
            x=np.array([q[k][metric]-q['adjusted'][metric]for q in r])
            j=np.random.default_rng(76023).integers(len(x),size=(20000,len(x)))
            gains[k]=dict(better=int((x>1.e-6).sum()),average=float(x.mean()),ci=np.percentile(np.mean(x[j],1),[2.5,97.5]).tolist())
        ans[key]=dict(people=len(r),metric=metric,values=a,gains=gains)
        print(key,[(k,round(v[metric],4),round(v['retreat'],4)) for k,v in a.items()],flush=True)
    save(qa/'cameras-followup.json',dict(title='Exploratory recheck of the same 24 and 20 people after the primary study',files=plan(),results=ans,rows=records))
if __name__=='__main__':
 verify()
 mode=sys.argv[1]
 dst=qa/'followup-inputs.json'
 if mode=='seal':
    assert not list(root.glob('recheckViews-*/*.f32'))
    if dst.exists():assert read(dst)==plan()
    else:save(dst,plan())
 else:
    assert read(dst)==plan()
    tasks=[(mode,tag,i)for tag,persons in [('plain',parts['test']),('real',people)]for i in persons]
    with Pool(int(os.getenv('WORKERS','3')))as pool:
        results=pool.map(run,tasks,chunksize=1)
    report(mode,results)
