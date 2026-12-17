"""First session per BIWI participant. Select inputs by recorded pose alone.
Templates and depth are never read by the image-to-parameters process.
BIWI Kinect Head Pose, ETH Zurich, Fanelli et al. Research only.
"""
from pathlib import Path
from scipy.spatial.transform import Rotation
import numpy as np,json,hashlib,os
folder=Path('build/v76')
source=folder/'biwi'
people=[i for i in range(1,25)if i not in (15,18,21,22)]
qs=[0,-22,22]
def poses(i):
 out=[]
 for name in sorted((source/f'{i:02d}').glob('*pose.txt')):
    if not name.with_name(name.name.replace('pose.txt','rgb.jpg')).exists():continue
    val=np.loadtxt(name);R=val[:3]
    if np.linalg.det(R)<.97:continue
    v=Rotation.from_matrix(R).as_euler('yxz',degrees=True)
    out.append((name,v))
 return out
def choose(i,angles=qs):
 entries=poses(i);used=set()
 for target in angles:
    best=min((q for q in entries if q[0] not in used),key=lambda e:np.linalg.norm(e[1]-[-target,0,0]))
    used.add(best[0])
    yield target,best[0],np.round(best[1]*[-1,1,1],4)
def load():
 selection=[];jobs=[];depth={}
 for n in people:
    for t,path,ori in choose(n,[0,-22,22,-12,12,-33,33,-42,42,-6,6]):
        id=f'real-{n:02d}-{t}';img=path.with_name(path.name.replace('pose.txt','rgb.jpg'))
        depth[id]=str(path.relative_to(source)).replace('pose.txt','depth.bin')
        if t in qs:
            s=dict(id=id,frame=img.stem,pose=ori.tolist(),sha256=hashlib.sha256(img.read_bytes()).hexdigest())
            selection.append(s)
            jobs.append(dict(id=id,path=str(img),auto=True,keep=True,mask=True))
 assert len(set(q['sha256']for q in selection))==len(jobs)==60
 f=Path('qa/v76/real-inputs.json')
 data=dict(method='first sequence by ETH participant; no shared people across train/test; nearest 0, -22, +22 yaw by reference pose only',frames=selection)
 if f.exists():assert data==json.loads(f.read_bytes())
 else:f.write_text(json.dumps(data,indent=1)+'\n')
 (folder/'real-jobs.json').write_text(json.dumps(jobs))
 (folder/'depth-list.json').write_text(json.dumps(depth))
 print(len(jobs),len(depth),np.max(abs(np.array([q['pose']for q in selection[::3]])),axis=0),hashlib.sha256(f.read_bytes()).hexdigest())
if __name__=='__main__':load()

