"""This counterfactual locks all expression to zero. Do not infer a
static expression from a small mouth gap. The 300-W subset is not known AU0."""
from pathlib import Path
import json,numpy as np
Q=Path('qa/v75');raw=Path('build/v75')
read=lambda f:json.loads((Q/(f+'.json')).read_text())
a=read('sharedFinal')['errors'];b=read('assumeRest')['errors']
assert len(a)==379 and a.keys()==b.keys()
labels=json.loads((raw/'wild-labels.json').read_text())
images={k:i for i,g in enumerate(read('pixels'))for k in g}
def aperture(k):
 p=np.array(labels[k]['marks'])
 return np.linalg.norm(p[62]-p[66])/np.linalg.norm(p[36]-p[45])
full=sorted(a,key=aperture)
def measure(ids):
    rng=np.random.default_rng(9019);d={}
    for i,k in enumerate(ids):d.setdefault(images[k],[]).append(i)
    groups=list(d.values())
    idx=[np.concatenate([groups[i]for i in v])for v in rng.integers(len(groups),size=(2000,len(groups)))]
    result={'n':len(ids),'images':len(groups),'gap':[round(float(aperture(k)),5)for k in [ids[0],ids[-1]]]}
    def med(x):return round(float(np.median(x)),5)
    for name in ['mouth','core','eye','nose','brow','jaw']:
        xy=np.array([[a[k]['shared'][name],b[k]['neutral'][name]]for k in ids])
        diff=xy[:,1]-xy[:,0]
        ci=np.percentile([np.median(diff[j])for j in idx],[2.5,97.5]).round(5)
        result[name]={'free':med(xy[:,0]),'zero':med(xy[:,1]),'wins':int((diff<0).sum()),'paired':med(diff),'ci':ci.tolist()}
    return result
out={k:measure(x)for k,x in [('all',full),('closed',full[:94]),('open',full[-94:])]}
(Q/'pose-effects.json').write_text(json.dumps(out,indent=2))
for k,v in out.items():print(k,v['n'],v['mouth'])
