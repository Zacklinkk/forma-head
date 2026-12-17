"""When manually pinning the four canthi and two commissures, score all
remaining eye, mouth and nose locations separately from the supplied labels.
The landmark detector estimates remain in use; only the six *labels* are given.
"""
from wild_error import root,np,json,Path,load,matchpoints,distpoly
qa=Path('qa/v75')
def read(k):return json.loads((qa/(k+'.json')).read_text())
def outputs(t):
 rows={}
 for f in (root/t).glob('results-*.jsonl'):
    for line in f.read_text().splitlines():
        d=json.loads(line);rows[d['id']]=d
 return rows
jobs={i['id']:i for i in json.loads((root/'subject-jobs.json').read_text())}
raw=load('subject')
keys=['annotated','aperture','opening','sharedFinal']
pred={t:outputs(t)for t in keys}
labels=['detect','initial','binding','production','pins6','pins14','shared']
rx={k:{}for k in labels}
groups={};source={k:i for i,z in enumerate(read('pixels'))for k in z}
for i,k in enumerate(sorted(pred['opening'])):
 G=matchpoints('subject',k,raw[k],jobs)
 span=np.linalg.norm(G[36]-G[45])*.01
 groups.setdefault(source[k],[]).append(i)
 for mode,a in zip(labels,[raw[k]['obs']['points'],pred['annotated'][k]['production']['xy'],pred['aperture'][k]['production']['xy'],pred['opening'][k]['production']['xy'],pred['opening'][k]['pins6']['xy'],pred['opening'][k]['pins14']['xy'],pred['sharedFinal'][k]['shared']['xy']]):
    P=np.array(a)[:,:2]
    def spot(g,p):return np.linalg.norm(G[g]-P[p],axis=1)
    corner=spot([36,39,42,45,48,54],[33,133,362,263,61,291])
    nose=spot([30,31,33,35],[4,98,2,327])
    lip=spot([51,57,62,66],[0,17,13,14])
    gap=abs(np.linalg.norm(G[62]-G[66])-np.linalg.norm(P[13]-P[14]))
    curves=[]
    for g,p in [
       ([37,38],[33,246,161,160,159,158,157,173,133]),
       ([40,41],[133,155,154,153,145,144,163,7,33]),
       ([43,44],[263,466,388,387,386,385,384,398,362]),
       ([46,47],[362,382,381,380,374,373,390,249,263]),
       ([49,50,52,53],[61,185,40,39,37,0,267,269,270,409,291]),
       ([55,56,58,59],[291,375,321,405,314,17,84,181,91,146,61]),
       ([61,63],[78,191,80,81,82,13,312,311,310,415,308]),
       ([65,67],[308,324,318,402,317,14,87,178,88,95,78])]:
        curves.append(distpoly(G[g],P[p]))
    values=dict(input6=corner,other8=np.r_[lip,nose],nose=nose,middleLip=lip,aperture=np.array([gap]),
       lidArc=np.concatenate(curves[:4]),lipArc=np.concatenate(curves[4:]))
    for key,w in values.items():rx[mode].setdefault(key,[]).append(float(w.mean()/span))
assert i+1==379 and len(groups)==300
med=lambda x:round(float(np.median(x)),4)
q=lambda x:[med(x),round(float(np.percentile(x,90)),4)]
summary={k:{s:q(a)for s,a in v.items()}for k,v in rx.items()}
rng=np.random.default_rng(5773)
members=list(groups.values());draws=[np.concatenate([members[i]for i in s])for s in rng.integers(0,len(members),(2000,len(members)))]
def pair(a,b,m):
 d=np.asarray(rx[b][m])-rx[a][m]
 return {'a':a,'b':b,'outcome':m,'change':med(d),'wins':int(np.sum(d<0)),
    'ci95':np.round(np.percentile([np.median(d[draw])for draw in draws],[2.5,97.5]),4).tolist()}
contrasts=[pair('production','pins6',k)for k in rx['pins6']]+[pair('initial','shared',x)for x in ['aperture','middleLip','lipArc','lidArc']]
data={'n':379,'images':len(groups),'metrics':summary,'effects':contrasts,'units':'Percent of distance between annotated outer eye corners, [p50, p90]. 6 supplied labels excluded from other8 and arc scores.'}
for k,d in summary.items():print(k,{s:v[0] for s,v in d.items()})
for z in contrasts:print(z['outcome'],z['wins'],z['change'],z['ci95'])
(qa/'untouched.json').write_text(json.dumps(data,indent=2))

