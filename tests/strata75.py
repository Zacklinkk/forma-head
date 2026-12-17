"""Condition on visibility/pose, not recognition of a person's identity.
Keep denominators, skipped targets and original capture widths.
"""
from wild_error import root,labels,np,json,Path,matchpoints,load
from collections import Counter
base=Path('qa/v75')
read=lambda s:json.loads((base/(s+'.json')).read_text())
group=read('pixels')
n={k:len(a)for a in group for k in a}
measure=read('subject-300W')['items']
auto=read('auto-300W')['items']
raw=read('wild-main-300W')['items']
subset=read('sharedFinal')['errors']
def q(x):
    return np.percentile(x,[50,90]).round(4).tolist() if len(x)else None
info=[]
for k,t in measure.items():
    gt=np.array(labels[k]['marks'])
    span=float(np.linalg.norm(gt[36]-gt[45]))
    gap=float(np.linalg.norm(gt[62]-gt[66]))/span
    row=dict(span=span,multiple=n[k]>1,gap=gap,subject=t['state']=='aligned',auto=auto[k]['state']=='aligned',raw=raw[k]['state']=='aligned',present=k in subset)
    if row['subject']:row.update(yaw=abs(t['angle']),detect=t['errors'])
    if k in subset:row.update(fit=subset[k]['shared'])
    info.append(row)
def describe(xs):
    res={'n':len(xs),'auto':sum(t['auto']for t in xs),'raw':sum(t['raw']for t in xs),'subject':sum(t['subject']for t in xs),'fitN':sum(t['present']for t in xs)}
    for k in ['detect','fit']:
        ys=[t[k]for t in xs if k in t]
        if ys:res[k]={s:q([d[s]for d in ys])for s in ['eye','nose','mouth','jaw','brow','core']}
    return res
def groups(var,cuts):
    return {str(x)+'-'+str(y):describe([d for d in info if var in d and d[var]>=x and d[var]<y])for x,y in zip(cuts,cuts[1:])}
report={'byYaw':groups('yaw',[0,7.5,15.001,30,45,181]),'bySpan':groups('span',[0,48,85,135,301,10000]),'byScene':groups('multiple',[0,1,2])}
for k,v in report.items():
 print(k)
 for a,d in v.items():
    print(a,d['n'],d['auto'],d['subject'],d['fitN'],d.get('detect',{}).get('core'),d.get('fit',{}).get('core'))
# The MS evaluation includes recovered and missed rays. Count how many
# images are responsible for the wrong hair observations.
S=[json.loads(f.read_text())for f in (root/'synthFinal').glob('*.json')if int(f.stem)>=120]
cas=[s for s in S if 'bins'in s];assert len(cas)==332
mistakes=[(r['id'],v[1],v[2])for r in cas for v in r['bins']if v[3]and v[1]not in('ear','skin')]
hair=Counter(k for k,t,z in mistakes if t=='hair')
report['ms']={'imagesWithHairAsSkin':len(hair),'directions':sum(hair.values()),'worstImage':max(hair.values()),'zones':dict(Counter(z for _,t,z in mistakes if t=='hair'))}
print(report['ms'])
(base/'strata.json').write_text(json.dumps(report,indent=2))

