"""Evaluate the SAME material samples in the eye / cheek band through
33 lift settings. Run engine/run tests/learn/volume-clearance.py after
volume-path.mjs and the Blender centrelines export. Optional --before
points to an earlier, separately generated folder of material samples.
No cut or frame gets to select the subset by its current position.
"""
import argparse
import json
from pathlib import Path
import igl
import numpy as np
from envelope import closed
base=Path('build/native')
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--before',type=Path)
parser.add_argument('--points',type=Path,default=Path('build/v76/path'))
parser.add_argument('--source',type=Path,default=Path('qa/v76/volume-path.json'))
parser.add_argument('--output',type=Path,default=Path('qa/v76/volume-clearance.json'))
args=parser.parse_args()
plan=json.loads(args.source.read_bytes())
assert len(plan['result'])==9 and len(plan['schedule'])==33
mesh=np.fromfile(base/'1.skin','f4').reshape(-1,3).astype('f8')
tri=np.fromfile(base/'skin.f','u4').reshape(-1,3).astype('i4')
ps,fs=closed(mesh,tri)
def evaluate(p):
    d,face,_,_=igl.signed_distance(np.ascontiguousarray(p.reshape(-1,3),dtype='f8'),ps,fs,
                                   igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
    assert np.isfinite(d).all()
    valid=d[(face>=0)&(face<len(tri))]
    speed=np.linalg.norm(np.diff(p,axis=0),axis=-1)
    return dict(samples=len(face),valid=len(valid),below=int(np.count_nonzero(valid<-.5)),
                minMM=float(np.min(valid)),stepMaxMM=float(speed.max()),
                step999MM=float(np.quantile(speed,.999)))
out=dict(schedule=plan['schedule'],metric='directed skin mm, excluding artificial cap hits',
         surface='1.skin',thresholdMM=-.5,rows=[])
for r in plan['result']:
    tag=str(r['id'])+'.points'
    def load(folder):
        return np.fromfile(folder/tag,'f4').reshape((33,r['affected'],3))
    p=load(args.points)
    row=dict(id=r['id'],name=r['name'],current=evaluate(p))
    if args.before:
        old=load(args.before)
        assert np.array_equal(p[16],old[16]),'neutral sample mismatch '+tag
        row.update(before=evaluate(old),sameNeutral=True)
    print(r['id'],row,flush=True)
    out['rows'].append(row)
for group in (['current','before'] if args.before else ['current']):
    a=[row[group] for row in out['rows']]
    total={k:sum(b[k] for b in a) for k in ('samples','valid','below')}
    total.update(stepMaxMM=max(b['stepMaxMM'] for b in a),minMM=min(b['minMM'] for b in a))
    print(group,total,flush=True)
    out[group]=total
args.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
