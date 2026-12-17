from strata import *
from envelope import closed
import os
base=Path('build')/os.getenv('SERIES','poses')
f=np.fromfile(base/'faces','u4').reshape(-1,3)
rows=json.load(open(base/'poses.json'))
for row in rows:
 name=row['tag']
 skin=np.fromfile(base/(name+'.skin'),'f4').reshape(-1,3).astype(float)
 lines=np.fromfile(base/(name+'.lines'),'f4').reshape(-1,4).astype(float)
 P=lines[:,:3]
 roots=lines[:,3]==0
 Q=P[roots]
 gap,j,target=Surface(skin,f).closest(Q)
 row.update(rootMax=round(float(gap.max()),4),root95=round(float(np.percentile(gap,95)),4),
            rootAt=Q[gap.argmax()].round(1).tolist())
 p,F=closed(skin,f)
 d,faces,h,n=igl.signed_distance(np.ascontiguousarray(P[~roots]),p,F,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
 keep=faces<len(f)
 d=d[keep];x=P[~roots][keep]
 count=np.abs(x[:,0])<95
 row.update(count=len(d),gap=round(float(d.min()),3),inside05=int(np.sum(d<-.5)),inside2=int(np.sum(d<-2.)),
            worst=x[d.argmin()].round(1).tolist(),below100=int(np.sum((d<-.5)&(x[:,1]< -100.))))
 print(name,row['yaw'],row['rootMax'],len(d),row['inside05'],row['inside2'],row['gap'],row['worst'],flush=True)
 writejson('qa/'+os.getenv('CHECK','poses')+'.json',rows)

