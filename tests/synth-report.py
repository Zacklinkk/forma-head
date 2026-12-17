"""No rendered images are distributed. Scores include the failures."""
import json,sys
from pathlib import Path
import numpy as np
from collections import Counter
name=sys.argv[1]
rows=[json.loads(f.read_bytes())for f in sorted((Path('build/v75')/name).glob('*.json'))]
def pct(x,y):return round(100*x/y,2)if y else None
def q(v):
 if not len(v):return None
 return [round(float(x),3)for x in np.percentile(v,[50,90])]
def details(R):
 D=[d for d in R if d['detected']]
 out={'n':len(R),'detected':len(D),'ratio':pct(len(D),len(R))}
 for k in ('pupil','canthi','nose'):out[k]=q([d[k]for d in D])
 for k,j in [('overlap','total'),('wrong','hair'),('coveredEar','ear'),('shadow','ear')]:
  out[k+'_per_'+j]=pct(sum(d[k]for d in R),sum(d[j]for d in R))
 return out
def edges(R):
 rows=[v for d in R for v in d['bins']]
 acc=[v for v in rows if v[3]]
 valid=[v for v in rows if v[1]in ('skin','ear')]
 E=[v for v in valid if v[3]and v[5]<=3]
 results=dict(rays=len(rows),edges=dict(Counter(v[1]for v in rows)),accepted=dict(Counter(v[1]for v in acc)),
    acceptedCount=len(acc),correct3=len(E),correct5=sum(v[3]and v[5]<=5 for v in valid),
    correctSkin=sum(v[3]for v in valid),surface=len(valid),precision3=pct(len(E),len(acc)),recall3=pct(len(E),len(valid)))
 areas={'visible':lambda a:True,'ear':lambda a:a[1]=='ear',
    'top':lambda a:min(a[0],180-a[0])<15,'temple':lambda a:15<=min(a[0],180-a[0])<=33}
 for key,fn in areas.items():
  before=[];after=[];n=ok=pred=0
  for d in R:
   v=[t for t in d['bins']if t[1]in ('skin','ear')and fn(t)]
   n+=len(v);ok+=sum(t[3]and t[5]<=3 for t in v)
   pred+=sum(t[3]for t in v)
   if len(v)<3:continue
   before.append(np.mean([t[6]for t in v]))
   after.append(np.mean([t[7]for t in v]))
  results[key]=dict(n=n,n3=ok,found=pred,images=len(before),before=q(before),after=q(after),improved=int(sum(x<y for x,y in zip(after,before))))
 return results
nTotal=len(rows)
if len(sys.argv)>2:
 threshold=int(sys.argv[2])
 rows=[d for d in rows if int(d['id'])>=threshold]
 name+='-holdout'
F=[d for d in rows if d['front']]
E=[d for d in rows if 'bins'in d]
out={'all':details(rows),'frontProxy':details(F),'other':details([d for d in rows if not d['front']]),'tested':len(E),
  'state':dict(Counter(d.get('state','unknown')for d in E)),'actual':edges(E)}
for k in ['all','frontProxy','other','tested','state']:print(k,out[k])
print(out['actual'])
Path('qa/v75/'+name+'.json').write_text(json.dumps(out,indent=2))

