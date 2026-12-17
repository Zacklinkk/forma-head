"""Re-create the crops used for the specified-target 300-W test.
Ground truth boxes occur ONLY in the subject/reduced jobs. Never pass these
to the automatic search. The dimensions match the editor's 1800px ceiling.
"""
import numpy as np,json,sys
from pathlib import Path
base=Path('build/v75')
rows=json.loads((base/'wild-labels.json').read_text())
targets={k:[]for k in ['subject','reduced','auto']}
for key,t in rows.items():
    scale=min(1,1800/max(t['dims']))
    pts=np.asarray(t['marks'])*scale
    size=int(np.ceil(np.ptp(pts,axis=0).max()*1.72))
    left,top=np.rint((pts.min(0)+pts.max(0))*.5-size*np.array([.5,.58])).astype(int)
    area=[int(left),int(top),size,size]
    item=dict(id=key,path=t['path'])
    for name,s in [('subject',480),('reduced',128)]:
        targets[name].append(dict(**item,box=area,mask=s==480,large=s/size))
    targets['auto'].append(dict(**item,auto=True,keep=False,mask=False))
for name,actions in targets.items():
    f=base/(name+'-jobs.json')
    assert len(actions)==600
    if '--check'in sys.argv:
        orig={d['id']:d for d in json.loads(f.read_text())}
        assert all(orig[d['id']]==d for d in actions),next((d,orig[d['id']])for d in actions if orig[d['id']]!=d)
    else:f.write_text(json.dumps(actions))
    print(name,len(actions))
