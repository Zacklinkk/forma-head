"""Report differences in comb direction between styles sharing a guide set."""
from pathlib import Path
import numpy as np
import json,sys
root=Path('build/gcheck')
ref={}
for i in (0,2,3,4,5):
 start,n,_=np.fromfile(root/f'{i}.meta','u4').reshape(-1,3).astype('i8').T
 pos=np.fromfile(root/f'{i}.lines','f4').reshape(-1,3).astype('f8')
 A=pos[start]
 a=pos[start+np.round(.2*(n-1)).astype('i8')]
 b=pos[start+np.round(.73*(n-1)).astype('i8')]
 N=(A-[0.,10.,-70.])/np.square([75.,97.,98.])
 N/=np.maximum(1e-6,np.linalg.norm(N,axis=1,keepdims=True))
 V=b-a
 V-=N*np.sum(V*N,axis=1,keepdims=True)
 length=np.linalg.norm(V,axis=1)
 D=V/np.maximum(1.e-6,length[:,None])
 visible=(A[:,1]>62)&(np.abs(A[:,0])<51)&(A[:,2]>-125)&(n>=18)&(length>10.)
 assert np.isfinite(D).all()
 ref[i]=(A,D,visible)
out=[]
for idx,(A,D,visible) in ref.items():
 for other,(A0,D0,vis0) in ref.items():
  if idx>=other:continue
  m=visible&vis0
  assert m.sum()>1000
  dots=(D[m]*D0[m]).sum(axis=1).clip(-1.,1.)
  degrees=np.degrees(np.arccos(dots))
  drift=np.linalg.norm(A-A0,axis=1)
  out.append(dict(styles=[idx,other],guides=int(m.sum()),median=round(float(np.median(degrees)),2),
   mean=round(float(np.mean(degrees)),2),over25=round(float((degrees>25).mean()),3),drift=round(float(drift.max()),6)))
print('groom pairs',len(out),'maximum follicle shift',max(row['drift']for row in out))
prior='--baseline' in sys.argv
if not prior:
 assert max(row['drift']for row in out)<.001
Path('build/oldComb.json' if prior else 'qa/guide-changes.json').write_text(json.dumps(out,indent=2)+'\n')
