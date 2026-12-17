"""Finalize by person before model fitting, not by rendered frame."""
import hashlib,json
from pathlib import Path
def order(k):
 return hashlib.sha256(('forma-v76-split-v1:'+str(k)).encode()).hexdigest()
indices=sorted(range(9,99),key=order)
parts={'train':sorted([*range(1,9),*indices[:52]]),'validation':sorted(indices[52:66]),'test':sorted(indices[66:])}
assert [len(a)for a in parts.values()]==[60,14,24]
assert sorted(sum(parts.values(),[]))==list(range(1,99))
plan={'id':'forma.76.byPerson.v1','groups':parts,
'primary':'Single held-out AU0 face per person; frontal render. Compare 7.5 default, 7.5 middle-depth, mean training shape, predicted parameters replayed with real rig, and reference-driven full solve. Previous 7.5 used these scans for diagnostics and is not selected based on new model scores.',
'metric':'Identical 7DOF robust alignment; independent 11392 sampled points of central surface to triangles as % width, median and mean over held-out individuals. Report parameter and per-region results separately.',
'selection':'Choose feature family and regularization on train-only folds and validation. Final model may refit 74 development persons. Lock before scoring the 24 test persons. All views and augmentations from one scan stay together.',
'stress':'Single-image exposures with new lighting, projection and pose. Never pool frames for prediction. Score per person, counting detection failures. External checks on real photos separate.',
'external':'BIWI or other independent paired real photographs if accessible. Datasets without independent depth can test only 2D consistency, never 3D accuracy.',
'provenance':'Prior implementation group 1..8 fixed in train. IDs 9..98 sorted by SHA-256 of forma-v76-split-v1:<number>. No identity recognition or original subject names.'}
def save():
 p=Path('qa/v76');p.mkdir(exist_ok=True,parents=True)
 f=p/'design.json'
 if f.exists():assert json.loads(f.read_bytes())==plan
 else:f.write_text(json.dumps(plan,indent=2)+'\n')
 print([(k,len(v))for k,v in parts.items()],hashlib.sha256(f.read_bytes()).hexdigest())
if __name__=='__main__': save()
