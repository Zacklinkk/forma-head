"""Aggregate-only release. Resample by unique decoded image for paired
diagnostics so that more than one target on an image stays together."""
import json,numpy as np,sys
from pathlib import Path
P=Path('qa/v75')
def read(k):return json.loads((P/(k+'.json')).read_text())
images=read('pixels')
clusters={key:j for j,b in enumerate(images) for key in b}
def write(k,x):(P/(k+'.json')).write_text(json.dumps(x,indent=2,ensure_ascii=False))
def med(x):return round(float(np.median(x)),4)
def pct(x,q):return round(float(np.percentile(x,q)),4)
def summary(v):return {'p50':med(v),'p90':pct(v,90)}
scenes={'unique':len(images),'single':sum(len(b)==1 for b in images),'multiple':sum(len(b)>1 for b in images),'targets':len(clusters)}
sets=['wild-main','auto','subject','reduced']
source={s:read(s+'-300W')for s in sets}
for s,t in source.items():
 r=t['items']
 hit=lambda k:r[k]['state']=='aligned'
 scenes[s]={'atLeastOne':sum(any(map(hit,b)) for b in images),'singleHits':sum(len(b)==1 and hit(b[0])for b in images),
  'severalHits':sum(len(b)>1 and any(map(hit,b))for b in images),'targets':t['stats']}
scenes['common']={}
for cohort,keys in [('same3',sets[:3]),('reducedPair',sets[2:])]:
 same=[k for k in clusters if all(source[t]['items'][k]['state']=='aligned'for t in keys)]
 scenes['common'][cohort]={'n':len(same),**{s:{part:summary([source[s]['items'][k]['errors'][part]for k in same])for part in ['core','eye','mouth','brow','jaw']}for s in keys}}
print('scenes',scenes['unique'],[(s,scenes[s]['atLeastOne'])for s in sets])
write('coverage',scenes)
R=['ablate-calibrated','annotated','aperture','opening']
if (P/'sharedFinal.json').exists():R.append('sharedFinal')
data={k:read(k)for k in R}
sets=[set(t['errors'])for t in data.values()]
assert len(set.intersection(*sets))==379 and len(set.union(*sets))==379
keys=sorted(sets[0])
groups={}
for i,k in enumerate(keys):groups.setdefault(clusters[k],[]).append(i)
print('aligned',len(keys),'images',len(groups))
rng=np.random.default_rng(97714)
members=list(groups.values())
samples=[np.concatenate([members[i]for i in s])for s in rng.integers(0,len(members),(2000,len(members)))]
def pair(z1,v1,z2,v2,area):
  first=np.array([data[z1]['errors'][k][v1][area]for k in keys])
  last=np.array([data[z2]['errors'][k][v2][area]for k in keys])
  diff=last-first
  ci=np.percentile([np.median(diff[s])for s in samples],[2.5,97.5]).round(4).tolist()
  return dict(a=z1+'.'+v1,b=z2+'.'+v2,area=area,before=summary(first),after=summary(last),wins=int(np.sum(diff<0)),ties=int(np.sum(diff==0)),medianPaired=med(diff),CI95=ci)
out={'n':len(keys),'images':len(groups),'summary':{},'paired':[]}
for t in R:out['summary'][t]={m:{k:v for k,v in metrics.items()if k!='paired-vs-default'}for m,metrics in data[t]['summary'].items()}
def contrast(a,b,k='core',s='ablate-calibrated',t=None):
 r=pair(s,a,t or s,b,k);out['paired'].append(r)
 print(r['a'],r['b'],k,r['wins'],r['medianPaired'],r['CI95'])
for a,b in [('family','default'),('sparse','contours'),('contours','default'),('default','dense'),('default','limits'),('default','asym')]:contrast(a,b)
for k in ['mouth','core']:
 contrast('production','production',k,'annotated','aperture')
 contrast('production','production',k,'aperture','opening')
 contrast('production','production',k,'annotated','opening')
 contrast('production','correct14',k,'opening')
 contrast('production','pins6',k,'opening')
 contrast('symmetric14','pins14',k,'opening')
 if 'sharedFinal'in R:contrast('base','shared',k,'sharedFinal')
write('pairs',out)

