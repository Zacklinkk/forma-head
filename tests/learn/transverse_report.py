"""Average transverse geometry for display after scoring.
The same locations and the same participant masks as the registered
comparison. No individual depth trace is written into the distribution.
"""
from pathlib import Path
from multiprocessing import Pool
import json,os
import numpy as np
from score_blind import jobs, reference, run, old, geometry, qa, verify
from sections import mat, Target, aligned, T, cartesian, traces, levels, stations
def sample(job):
    g,i,frames,mode=job
    real=g=='real'
    target=geometry(i,mode) if real else Target(i)
    ref=(f'real-{i:02d}_{mode}' if real else f'scan-{i:03d}_direct')
    files={'mean':reference/'mean.f32','direct':reference/(ref+'.f32')}
    if not real:files['legacy']=old/f'ast-outputs/scan-{i:03d}-frontal.f32'
    for frame,v in frames:
        for a in (['legacy']if real else[])+['pred','joint']+([] if v else ['three']):
            label=a+('@'+str(v) if v else '')
            files[label]=run/g/f'{frame}_{a}.f32'
    xyz=cartesian(target)
    profile={'reference':traces(target.p,target.f,xyz)}
    for label,f in files.items():
        profile[label]=traces(aligned(target,mat(f)),T,xyz)
    good=np.ones_like(profile['reference'],dtype=bool)
    for z in profile.values():
        hit=np.isfinite(z)&(z>=target.tip[2]-.59*target.span)
        jump=np.abs(np.diff(np.where(hit,z,target.tip[2]),axis=-1))
        good &= hit & (jump.max(-1,keepdims=True)<target.span*.148)
    valid=good.all(-1)
    cue=100/target.span
    f={}
    for k,key in enumerate(levels):
        mask=valid[k]
        if not mask.any():continue
        section={j:q[k][mask]for j,q in profile.items()if j in ('reference','legacy','pred','joint','direct')}
        f[key]={j:(cue*(v[:,:1]-v)).mean(0) for j,v in section.items()}
    print(g,i,valid.sum(),flush=True)
    return ('sensor' if real else 'plain'),f
if __name__=='__main__':
    verify()
    cohort=[j for j in jobs()if j[0]!='stress'and j[3]!='template']
    with Pool(int(os.environ.get('WORKERS',2)))as pool:
        data=pool.map(sample,cohort,chunksize=1)
    summary=json.loads((qa/'scores.json').read_text())
    out={}
    for g in ('plain','sensor'):
        out[g]={}
        assert sum(a==g for a,_ in data)==summary[g]['people']
        for k,region in enumerate(levels):
            rows=[r[region]for a,r in data if a==g and region in r]
            raw={arm:np.mean([r[arm]for r in rows],0)for arm in rows[0]}
            err={}
            for arm,v in raw.items():
                if arm=='reference':continue
                d=summary[g]['values'][arm]['sections.profile.'+region+'.bias']
                assert len(rows)==d['n']
                err[arm]=float(v[-1]-raw['reference'][-1])
                assert abs(err[arm]-d['mean'])<.000002,(g,arm,k,err[arm],d)
            curve={k:v.round(5).tolist()for k,v in raw.items()}
            x=np.linspace(*stations[k,1:3],9)*100
            out[g][region]=dict(n=len(rows),x=x.round(5).tolist(),data=curve,signed=err)
    (qa/'sections.json').write_text(json.dumps(out,indent=2,allow_nan=False)+'\n')
    print('Reproduced signed means for all 40 arm/region/cohort combinations')
