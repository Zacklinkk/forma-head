"""Summarize derived meshes without exporting subject identifiers or geometry."""
from pathlib import Path
import json,numpy as np,sys,os
path=Path('build/v75')
read=lambda f:json.loads(f.read_text())
condition=os.getenv('SCORES','ast-score')
def table(name,pattern):
 return {int(f.stem.split('-')[-1]):read(f)for f in (path/name).glob(pattern)}
scores=table(condition,'scan-???.json')
direct=table('ast-direct','scan-???.scores')
extra=table('ast-extra','scan-???.scores')
unmodified=table('ast-start-score','scan-???.json')
raw=table('ast-outputs','scan-???.json')
inputs={k for k in scores if k in direct}
additional='--extra'in sys.argv or '--complete'in sys.argv
if additional:inputs={k for k in inputs if k in unmodified and ('three'not in scores[k]['methods']or k in extra)}
cohorts={'pilot':range(1,9),'validation':range(9,99),'full':range(1,99)}
modes=['seed','rig','frontal','three','frontalPose','threePose','small','front','depth','volume']
if additional:modes+=['known','rim','rimThree','neutral','rawBasis','rawFront','rawThree']
if '--preview'in sys.argv and additional:
 inputs={i for i in inputs if (path/f'ast-depth/scan-{i:03d}.npz').exists()}
def summary(group):
 got=[i for i in group if i in inputs]
 n=len(got)
 paired=[i for i in got if 'three'in scores[i]['methods']]
 def means(k):
    return np.array([list(data[k].values())for data in records])
 value=lambda x:round(float(x),5)
 med=lambda a:value(np.median(a))
 records=[{**direct[i],**scores[i]['methods']}for i in paired]
 if additional:
    for d,i in zip(records,paired):
        assert extra[i]['seed']==d['seed']
        for k in ['known','rim','rimThree','neutral']:d[k]=extra[i][k]
        for tag,method in zip(['rawBasis','rawFront','rawThree'],['seed','frontal','three']):
            d[tag]=unmodified[i]['methods'][method]
    angles=np.array([raw[i]['modes']['three']['angles']for i in paired])
 out={'attempted':n,'expected':len(group),'paired':len(paired),'detected':int(sum(sum(scores[i]['input'])for i in got)),
    'anyFrontal':int(sum(scores[i]['input'][0]for i in got))}
 if not paired:return out
 def measure(k):
    A=means(k);keys=list(records[0][k])
    assert all(list(d[k])==keys for d in records)
    span=A[:,keys.index('span')]
    assert (span>75).all()and(span<220).all()and np.isfinite(A).all()
    return {'n':len(A),'geometry':{name:med(v) for name,v in zip(keys,A.T)},
       'pctWidth':{name:[med(t*100/span),value(np.percentile(t*100/span,90))]for name,t in zip(keys,A.T)if name not in ('scale','span','roll','relative')}}
 out['measures']={k:measure(k)for k in modes}
 rng=np.random.default_rng(1265)
 draws=rng.integers(0,len(records),size=(4000,len(records)))
 def pair(a,b):
    dif=np.array([d[b]['relative']-d[a]['relative']for d in records])
    return dict(before=a,after=b,wins=int((dif<0).sum()),median=med(dif),ci=np.round(np.percentile(np.median(dif[draws],axis=1),[2.5,97.5]),5).tolist())
 out['pairedTests']=[pair(a,b)for a,b in [('seed','frontal'),('seed','three'),('rig','frontal'),('frontal','three'),('frontalPose','threePose'),('small','front'),('front','depth'),('depth','volume')]]
 if additional:
    out['camera']={'medianAbsYawDegrees':[med(t)for t in np.abs(angles-[0,-34,34]).T]}
    out['pairedTests'].extend([pair(a,b)for a,b in [('three','known'),('frontal','rim'),('three','rimThree'),('three','neutral'),('rawBasis','rawFront'),('frontal','rawFront'),('three','rawThree')]])
 return out
data={k:summary(v)for k,v in cohorts.items()}
data['method']={'edition':'AST-Face public-tier untextured au0',
'angles':[0,-34,34],'camera':'pinhole 1525.487, 512x512 synthetic shading. No scalp / portrait parsing applied on cropped facial mesh.',
'fit':'2048 surface samples, independent robust 7 DOF similarity ICP per prediction, then one-way distance from predicted area samples to reference triangles.',
'score':'11392 test draws over same central-face region with replacement. Exclude eye sockets, seam and boundaries. Median of mean distances / standardized reference mesh width x100. No absolute human scale.',
'faces':'front = 81 static controls visible from frontal solve, depth = 98 static controls, small = 18 static controls. These and volume receive privileged ground truth; photo modes only use rendered images. No training.',
'pilot':'First eight reserved for implementation. Report the other 90 separately.'}
data['method']['controls']='known fixes yaw to the three exact rendering angles while estimating the remaining five extrinsic/image parameters. neutral disables the dynamic expression fit with AU0 inputs. rim/rimThree fit only the main 139 anchors. rawBasis, rawFront and rawThree use the unedited basis with the same triangle samples.'
for k in cohorts:
 d=data[k];print(k,d['attempted'],d['paired'],d['detected'],'/',d['expected']*3)
 if d['paired']:print(' '.join(m+'=%.4f'%v['pctWidth']['mean'][0]for m,v in d['measures'].items()))
if '--complete'in sys.argv:
 assert len(inputs)==98
 assert all(set(data[g]['measures'])==set(modes)for g in cohorts)
 assert len(unmodified)==98 and len(extra)==data['full']['paired']
 assert len(json.loads((path/'ast/hashes-98.json').read_bytes()))==98
 assert len(scores)==98 and len(direct)==98
 assert all(abs(direct[i]['seed']['mean']-scores[i]['methods']['seed']['mean'])<1e-5 for i in inputs if scores[i]['input'][0])
if '--complete'in sys.argv or '--preview'in sys.argv:
 Path('qa/v75/'+('ast-report'if '--complete'in sys.argv else 'ast-preview')+'.json').write_text(json.dumps(data,indent=2))

