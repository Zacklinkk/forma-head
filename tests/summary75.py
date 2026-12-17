"""Build the numerical supplement. No input photographs, per-person scans,
model coefficients, annotation coordinates or detector outputs are included.
Never silently omit a failed observation.
"""
import json,os,sys
from pathlib import Path
from hashlib import sha256
root=Path('qa/v75')
def read(name):return json.loads((root/(name+'.json')).read_text())
def has(name):return(root/(name+'.json')).is_file()
dest=root/'summary';dest.mkdir(exist_ok=True)
def save(name,d):
    (dest/(name+'.json')).write_text(json.dumps(d,indent=2,ensure_ascii=False,allow_nan=False)+'\n')
def check(x):assert x
out={'schema':'forma/validation/7.5.0','units':{'realABC':'working raster pixels on fitted input points only, no independent depth ground truth',
  'knownShapes':'model mm on a fixed reference mesh with area-weighted vertex distance',
  'shapes':'model mm for coordinate support, direction of input control for Sign',
  'realLabels':'percentage of ground-truth outer-canthal distance for 14 selected eye, lip and nose points [p50,p90] across targets. Not 68-point challenge scores.',
  'externalForms':'absolute percentage-point error of ratio to outer ear span for height,width,depth. Height from nose tip to crown. arc = 29 upper radial support functions.',
  'ast':'% of standardized cropped surface width. Per-subject mean closest triangle distance and independently sampled front-to-back difference after 7 DOF alignment. No scalp in this group.',
  'caseSection':'R2 final editor exposure. Anchors at neutral pose, z in model mm. Projection px are rounded in the browser.',
  'synthetics':'detector errors as percentage of outer-canthal spacing. Edges in raw 512px images. Rays are correlated within images.'}}
# Original pixels only. Do not insert the display-adjusted heads here.
timing=read('fuseK/report')
aut=read('webMeasured/results')
dif=read('model-difference')
for key in ['R1','R2','R3']:
    for inputTag,measured in [('single','single'),('fused','grid')]:
        v=aut[key][measured]
        marks=v['views'][0]
        obs=timing[key+'-'+inputTag]['stats']
        assert f"{marks['n']} 个" in obs and f"{v['w']} × {v['h']}" in obs
        assert f"{marks['px'][-1]:.2f} px" in obs
        stored=read('fuseK/'+key+'-'+inputTag)['settings']
        assert stored['character']==v['warp']
out['realABC']={k:{
   'size':[d['single']['w'],d['single']['h']], 'single':d['single']['views'][0],'grid':d['grid']['views'],
   'meanDisplacement':{z:s['mean']for z,s in dif[k]['rest'].items()}if k in dif else None,
   'observedSeconds':[float(timing[k+'-'+m]['solve'].split()[1]) for m in ('single','fused')]}
   for k,d in aut.items()if k in dif}
out['models']={k:{x:v[x]for x in ('sha256','meshes','bytes','textures','triangles')}for k,v in {**read('auto-glb'),**read('mvD-reload')}.items()}
assert len(out['models'])==9
a=read('reverse75Final/results')
def reverse(source):return {item['mode']:item for item in source['agg']}
out['knownShapes']={'v74':reverse(read('reverse74/results')),'v75':reverse(a),'perHead':{k:{'truth':m['single']['targetDimensions'],
   'single':m['single']['dimensions'],'discrepancy':{w:y['error']['upper']['mean']for w,y in m.items()}}
       for k,m in a['all'].items()}}
b=read('studyFinal-scores')
out['shapes']={k:{x:v[x]for x in ('expected','valid','hair','bare')} for k,v in b.items()}
out['styleDetails']={k:b[k]['byStyle']for k in ('hold','unseen')}
out['priors']={k:v for k,v in read('prior').items()if k not in ('slope','xmean','deviation','ymean')}
out['externalForms']={name:{k:v['maePoints']for k,v in read('isoFit'+name)['fits'].items()}
   for name in ('74','Final','OrthoFinal','Zoom','OrthoZoom','Rim','OrthoRim','Pair','OrthoPair')if has('isoFit'+name)}
out['ears']={}
for k in ['C','E']:
    s=read('ear-stress'+k);R=s['results']
    out['ears'][k]=dict(triangles=s['faces'],poses=len(R),opposite=sum(t['opposite']>0 for t in R),
          worst24=sum(t['opposite']>0 for t in R[-24:]),nonfinite=sum(t['nan']for t in R))
out['coverage']=read('coverage')
out['strata']=read('strata')
out['heldOutMarks']=read('untouched')
out['solverTiming']=read('sparse')
out['staticAndPosed']=dif
if has('recapture-summary'):out['redetected']=read('recapture-summary')
if has('postDensity'):out['updatedSampling']=read('postDensity')
out['realLabels']=read('pairs')
assert 'sharedFinal'in out['realLabels']['summary']and out['realLabels']['n']==379
out['lipKinematics']=read('aperture-kinematics')
out['lipRegions']={}
for t,f,c in [('initial','region-report','production'),('binding','aperture-regions','production'),
             ('range','opening-regions','production'),('field','sharedFinal-regions','shared')]:
    out['lipRegions'][t]={k:dict(n=v['count'],metrics=v['measures'][c])for k,v in read(f).items()}
out['tessellation']=read('density')
out['synthetics']={k:read(k)for k in ['synthPilot','synthG','synthFinal','synthFinal-holdout'] if has(k)}
if has('ast-report'):out['independentGeometry']=read('ast-report')
if has('depth-report'):out['depth']=read('depth-report')
if has('relief-report'):out['relief']=read('relief-report')
if has('pose-effects'):out['poseEffects']=read('pose-effects')
if has('depthRelease/summary'):out['startingPointUI']=read('depthRelease/summary')
if has('depthProbe/summary'):out['startingPointProbe']=read('depthProbe/summary')
if has('profile-start'):out['caseSection']=read('profile-start')
if has('depthReleaseTrack/summary'):out['startingPointUI']=read('depthReleaseTrack/summary')
logs=[json.loads(f.read_bytes())for f in sorted(Path('build/v75/finalDensity').glob('check-*.json'))]
if logs:
    assert len(logs)==logs[0]['jobs'] and set(t['task']for t in logs)==set(range(len(logs)))
    out['verifiedSolutions']=sum(t['checked']for t in logs)
if has('pointRelease/success'):
    a=read('pointRelease/success')
    assert a['prod'] and not a['errors'] and len(a['coords'])==4
    out['touch']={'image':'R2','modes':[a['full'],a['thin']],'tests':list(a['coords'])}
if has('profile-consistency'):out['profileMeasurements']=read('profile-consistency')
if has('paired-depth'):out['pairedDepth']=read('paired-depth')
out['sources']={
  '300-W':'https://ibug.doc.ic.ac.uk/resources/300-W/',
  '300-W mirror':'https://huggingface.co/datasets/quoctai219/300W',
  'NIOSH':'https://stacks.cdc.gov/view/cdc/223510',
  'Synthetic examples':'https://github.com/microsoft/FaceSynthetics',
  'AST article':'https://www.nature.com/articles/s41597-026-07098-2',
  'AST public tier':'https://osf.io/xk4f6/',
  'AST processing':'https://github.com/zhaopu99/AST-face',
  'MediaPipe':'https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker'}
if '--require-complete'in sys.argv:
    assert out['synthetics']['synthFinal']['all']['n']==1000
    assert out['synthetics']['synthFinal-holdout']['all']['n']==880
    assert out['redetected']['n']==24 and out['updatedSampling']['n']==379
    assert 'independentGeometry'in out
    assert out['depth']['n']==out['independentGeometry']['validation']['paired']
    assert out['relief']['n']==out['depth']['n'] and out['poseEffects']['all']['n']==379
    assert out['startingPointUI']['restored'] and out['startingPointUI']['prod']
    assert out['verifiedSolutions']==758 and out['touch']['modes']==[477,139]
save('study',out)
print('wrote',len(out),'tables',list(out['synthetics']),list(out['externalForms']))

