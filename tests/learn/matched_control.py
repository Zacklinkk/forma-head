"""Post-hoc sanity check using only the frozen, neutral, frontal reconstructions.
Does a reconstruction recover more than an average shape from the same cohort?
For every target score (i) the intended prediction, (ii) the average of all
*other* predictions, (iii) a uniform draw from the other predictions, integrated
over every choice. No person rankings or individual pair matrices are exported.
"""
import numpy as np, json, os, statistics, hashlib
from pathlib import Path
from multiprocessing import Pool
from score_blind import qa,run,reference,read,geometry,Target,check,samples,solve_transform,verify
from sections import mat
source=read(qa/'scores.json')
def dist(p,t):
    x,_,_=solve_transform(p,t)
    ds=t.closest(x[check])[0]
    d=np.sqrt(np.maximum(ds,0)).mean()
    if not np.isfinite(d):raise ValueError('invalid surface result')
    return float(d)
def load(k,people):
    for i in people:
        name=f'scan-{i:03d}-0' if k=='plain' else f'real-{i:02d}-0'
        f=run/('plain' if k=='plain' else 'real')/(name+'_joint.f32')
        assert hashlib.sha256(f.read_bytes()).hexdigest()==hashes[str(f)]
        yield samples(mat(f))
def case(j):
    real=group=='sensor'
    who=people[j]
    ref=Target(who) if not real else geometry(who,'fused')
    unit=1.0 if real else 100./ref.span
    x=positions[j]
    avg=(total-x)/(len(positions)-1)
    self_error=dist(x,ref)*unit
    value=source[group]['peopleScores'][j]['arms']['joint'][source[group]['metric']]
    assert abs(value-self_error)<.000002,(who,value,self_error)
    mean=dist(avg,ref)*unit
    swap=statistics.mean(dist(v,ref)*unit for i,v in enumerate(positions)if j!=i)
    print(group,j+1,'/',len(people),flush=True)
    return self_error,mean,swap
if __name__=='__main__':
    verify()
    hashes=read(qa/'prediction-checksums.json')
    out={}
    for group in ['plain','sensor']:
        people=[q['person']for q in source[group]['peopleScores']]
        assert len(set(people))==len(people)
        positions=list(load(group,people));total=np.sum(positions,0)
        with Pool(int(os.getenv('WORKERS',2)))as pool:
            rows=pool.map(case,range(len(people)),chunksize=1)
        a,b,c=np.asarray(rows).T
        out[group]=dict(count=len(rows),metric=source[group]['metric'],pairings=len(rows)*(len(rows)-1),
          own=float(a.mean()),otherAverage=float(b.mean()),otherDraw=float(c.mean()),
          betterThanAverage=int((a<b).sum()),betterThanDrawMean=int((a<c).sum()),
          gainVsAverage=float((b-a).mean()),gainVsOther=float((c-a).mean()))
        print(json.dumps(out[group]),flush=True)
    result=dict(description="Exploratory same-cohort control, same evaluation surfaces. All non-matching predictions have equal probability. No individual pairs retained.",results=out)
    (qa/'matched-control.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')

