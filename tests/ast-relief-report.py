"""Post-hoc sensitivity to five initial values. Reuse existing anchors,
weights, camera estimation, regularizer and controls in each condition.
This is not independent validation of a learned transform.
"""
import json,numpy as np,sys
from pathlib import Path
base=Path('build/v75/ast-relief');q=Path('qa/v75')
def read(file):return json.loads(file.read_bytes())
files=[base/f'scan-{i:03d}.metrics'for i in range(9,99)]
records=[read(f)for f in files if f.exists()]
if '--complete'in sys.argv:assert len(records)==read(q/'ast-report.json')['validation']['paired']
if not records:print('No paired results yet');exit()
keys=list(records[0])
def value(x):return round(float(x),5)
def med(a):return value(np.median(a))
def setStats(rec):
 n=len(rec)
 X=lambda mode,what:np.array([x[mode][what]for x in rec])
 rng=np.random.default_rng(44717)
 draws=rng.integers(0,n,size=(3000,n))
 def comp(before,after,what):
    delta=X(after,what)-X(before,what)
    return dict(wins=int((delta<0).sum()),median=med(delta),ci=np.percentile(np.median(delta[draws],1),[2.5,97.5]).round(5).tolist())
 tab={m:{k:med(X(m,k))for k in rec[0][m]}for m in keys}
 pairs={m:{k:comp('three'if m=='threeHalf'else'frontal',m,k)for k in ['surface','all','nose','mouth','chin','malar']}for m in keys[2:]}
 return dict(n=n,medians=tab,paired=pairs)
out=setStats(records)
out['note']='Exploratory reanalysis of the same validation cohort. Start from the edited basis. For each single-group intervention, reset only that group to zero before a full re-fit. The five controls are bridge and tip, maxilla, mentalPad and chinOut. Half/flat shrink these five by 50%/100%. ThreeHalf shrinks the same five by 50% at the three-view start. No new surface constraints or manual input. Surface is mean one-way closest-triangle distance. All group errors and group bias columns use common vertical z rays across these eight methods. Units are % of reference span. Mean per subject then median across subjects. Ranges from paired bootstrap resampling of faces.'
for k,a in out['medians'].items():print(k,*[round(a[name],3)for name in ['surface','all','noseBias','mouthBias','chinBias']],out['paired'].get(k,{}).get('surface',{}).get('wins'))
name='relief-report.json'if '--complete'in sys.argv else 'relief-preview.json'
(q/name).write_text(json.dumps(out,indent=2,allow_nan=False))
