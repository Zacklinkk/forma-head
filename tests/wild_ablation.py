"""Separate changes to feature selection and to the available rig controls."""
from wild_error import errors,matchpoints,root,load,np,json,Path
import sys
names=sys.argv[1:]or['ablate']
subject=load('subject')
jobs={i['id']:i for i in json.loads((root/'subject-jobs.json').read_text())}
rows={}
for name in names:
 for f in sorted((root/name).glob('results-*.jsonl')):
  for line in f.read_text().splitlines():
   o=json.loads(line);k=o.pop('id')
   rows.setdefault(k,{}).update(o)
modes=list(rows[next(iter(rows))])
stats={};raw={}
def percentile(a,p):return float(round(np.percentile(a,p),4))
def quant(a):return [percentile(a,p)for p in [50,90]]
keys=['eye','nose','mouth','jaw','brow','core']
for k,o in sorted(rows.items()):
 d=subject[k]
 gt=matchpoints('subject',k,d,jobs)
 valid={'detect':errors(gt,d['obs']['points'])}
 for mode in modes:
  if 'xy'in o.get(mode,{}):valid[mode]=errors(gt,o[mode]['xy'])
 if len(valid)==1+len(modes):raw[k]=valid
print(len(raw),'complete pairs of',len(rows),'\nmode   controls   active   anchors',*keys)
for m in ['detect']+modes:
 summary={key:quant([o[m][key]for o in raw.values()]) for key in keys}
 if m!='detect':summary.update({k:quant([rows[id][m][k]for id in raw])for k in ['n','active','obs']})
 summary['paired-vs-default']={}
 if 'default'in modes:
  for key in keys:
   diff=np.array([o[m][key]-o['default'][key] for o in raw.values()])
   idx=np.random.default_rng(274).integers(0,len(diff),size=(3000,len(diff)))
   summary['paired-vs-default'][key]={'median':percentile(diff,50),'medianCI95':[percentile(np.median(diff[idx],axis=1),p)for p in [2.5,97.5]],'wins':int((diff<0).sum())}
 stats[m]=summary
 print(m,*[str(summary.get(k,['-'])[0]).rstrip('0').rstrip('.') for k in ['n','active','obs']+keys])
Path('qa/v75/'+'-'.join(names)+'.json').write_text(json.dumps({'pairs':len(raw),'n':len(rows),'summary':stats,'errors':raw},indent=1))
