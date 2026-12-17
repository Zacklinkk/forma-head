"""Distance from the lower short curls to the entire shirt, including the ribbing.
Run on full-stride 15-*.drape frames. The directed yoke check has a separate
filter and can have no applicable hits for a properly cropped cut.
"""
import numpy as np
import json,os
import igl
from pathlib import Path
base=Path(__file__).resolve().parents[2]
root=base/'build'/os.getenv('SERIES','v76/finalShort')
qa=base/'qa/v76'
names=json.loads((root/'poses.json').read_text())
f=np.fromfile(root/'shirt.F','u4').reshape(-1,3).astype('i4')
res=[]
for row in names:
    if row['id']!=15:continue
    tag=row['tag']
    data=np.fromfile(root/(tag+'.drape'),'f4').reshape(-1,6).astype('f8')
    shirt=np.fromfile(root/(tag+'.shirt'),'f4').reshape(-1,3).astype('f8')
    tips=data[(data[:,5]%1)==0]
    ends=(tips[1:,3]==tips[:-1,3])&(tips[1:,5]==tips[:-1,5]+1)
    a=tips[:-1,:3][ends];b=tips[1:,:3][ends]
    pts=np.ascontiguousarray(np.concatenate([data[:,:3],*(a+(b-a)*t/8 for t in (1,2,3,5,6,7))]))
    d,fid,near=igl.point_mesh_squared_distance(pts,shirt,f)
    assert len(d)==len(pts) and np.all(np.isfinite(d))
    clearance=float(np.sqrt(np.min(d)))
    gap=dict(key=tag,points=len(pts),guides=len(np.unique(data[:,3])),minMM=clearance,
             within1=int((d<1.).sum()),position=pts[np.argmin(d)].round(1).tolist())
    print(gap,flush=True)
    res.append(gap)
assert len(res)==6
record=dict(count=sum(r['points']for r in res),nearest=min(r['minMM']for r in res),
   within1=sum(r['within1']for r in res),frames=res)
(qa/os.getenv('COLLAR_FILE','short-gap.json')).write_text(json.dumps(record,indent=1)+'\n')
print('Minimum unsigned distance',record['nearest'],'mm over',record['count'],'query positions')

