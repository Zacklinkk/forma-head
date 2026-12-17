"""Repeat the input sampling test on the released mouth correspondence and
shared field. All modes retain the common detector, scale and pose initialisation.
Resample source images, preserving groups of faces in each scene."""
import json,numpy as np
from pathlib import Path
Q=Path('qa/v75')
def read(k):return json.loads((Q/(k+'.json')).read_text())
def load(group):
    out={}
    for f in (Path('build/v75')/group).glob('results-*.jsonl'):
        for row in f.read_text().splitlines():
            r=json.loads(row)
            assert r['id'] not in out
            out[r['id']]=r
    return out
A=load('sharedFinal');B=load('finalDensity')
old=read('sharedFinal')
data=read('finalDensity')
images=read('pixels')
keys=sorted(A)
assert set(A)==set(B)==set(old['errors'])==set(data['errors'])
assert len(keys)==data['pairs']==data['n']==379
for k in keys:
    assert A[k]['shared']==B[k]['default'] and old['errors'][k]['shared']==data['errors'][k]['default']
g={k:i for i,b in enumerate(images) for k in b}
cluster={}
for i,k in enumerate(keys):cluster.setdefault(g[k],[]).append(i)
obs=list(cluster.values())
rng=np.random.default_rng(97714)
index=[np.concatenate([obs[j]for j in s])for s in rng.integers(0,len(obs),(2000,len(obs)))]
out={'n':len(keys),'images':len(cluster),'paired':[],'summary':{}}
def quant(a):return round(float(np.median(a)),4)
for m,row in data['summary'].items():
    out['summary'][m]={k:v for k,v in row.items()if k!='paired-vs-default'}
    print(m,row.get('obs',['—'])[0],row['core'][0],row['mouth'][0],row['jaw'][0])
for a,b in [('pins','inner'),('inner','rim'),('pins','rim'),('rim','groups'),('groups','default'),('rim','default'),('default','boost')]:
    for area in ['core','eye','nose','mouth','brow','jaw']:
        d=np.array([data['errors'][k][b][area]-data['errors'][k][a][area]for k in keys])
        ci=np.percentile([np.median(d[i])for i in index],[2.5,97.5]).round(4).tolist()
        t=dict(a=a,b=b,area=area,wins=int(np.sum(d<0)),ties=int(np.sum(d==0)),median=quant(d),ci=ci)
        out['paired'].append(t)
        if area in ('core','mouth','jaw'):print(a,b,area,t['wins'],t['median'],ci)
out['note']='Sampling only inside the final geometric optimization. Detector pose initialisation, expression hints and occlusion mask kept. All 379 default predictions match sharedFinal point by point at 0.001 px precision. Groups adds 20 under-eye, cheek, jaw and perioral positions to the rim. Boost multiplies observation weights for non-rim points by five.'
(Q/'postDensity.json').write_text(json.dumps(out,indent=2,allow_nan=False))
