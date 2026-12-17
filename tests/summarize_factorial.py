import numpy as np,json,sys
from pathlib import Path
from collections import Counter
base=Path('qa/v75')
tag=sys.argv[1]if len(sys.argv)>1 else 'studyA'
def read(x):return json.loads(x.read_text())
def stats(D):
 modes=['mean','v74','visible','proposed']+(['default']if D and 'default'in D[0]['result']else [])
 def r(x):return round(float(x),3)
 def avg(x):return r(np.mean(abs(np.array(x))))
 def metrics(k):
  rs=[d['result'][k]for d in D]
  return {'n':len(rs),**{name:avg([it['errors'][name]['mean']for it in rs])for name in ['upper','behind','cap','face','ear','overall']},
          **{name:avg([it['diff'][name]for it in rs])for name in ['top','breadth','back']},
          **{name+'Control':avg([it['solution'][name]-d['truth'].get(name,0)for it,d in zip(rs,D)])for name in ['crown','skullWidth','occiput']},
          **{name+'Sign':sum(it['solution'][name]*d['truth'].get(name,0)>0 for it,d in zip(rs,D))for name in ['crown','skullWidth','occiput']},
          'p90':r(np.percentile([it['errors']['upper']['mean']for it in rs],90))}
 if not D:return {}
 R={k:metrics(k)for k in modes}
 return {'n':len(D),'styleCorrect':sum(d.get('match',{}).get('id')==d.get('style')for d in D if d['hair']),'scalp':dict(Counter(d.get('sc')for d in D)),'modes':R}
def report(name):
 root=base/(tag+'-'+name)
 A=sorted(root.glob('*.json'))
 if not A:return {}
 rows=[read(a)for a in A]
 valid=[d for d in rows if 'result'in d]
 D=[d for d in valid if d['hair']]
 def group(k):return {str(id):stats([d for d in D if k(d)==id])for id in sorted({k(d)for d in D})}
 out={'expected':len(read(base/name/'plan.json')['plan']),'n':len(rows),'valid':len(valid),'hair':stats(D),'bare':stats([d for d in valid if not d['hair']]),'byShape':group(lambda d:d['id'].split('g')[0]),'byStyle':group(lambda d:d['style'])}
 for key in ['hair','bare']:
  st=out[key]
  if not st:continue
  print(name,key,st['n'],'style',st['styleCorrect'],st['scalp'])
  for mode,z in st['modes'].items():print('  ',mode,*[z[k]for k in ['upper','cap','behind','face','ear','top','breadth','back','crownSign','skullWidthSign']])
 return out
print('   model','upper cap back face ear  top width depth  sign.height sign.width')
out={k:report(k)for k in ['neutral','hold','unseen','eyes']}
(base/(tag+'-scores.json')).write_text(json.dumps(out,indent=1))

