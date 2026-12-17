"""Probe depth initialization. Measure the released unedited values and each
reset with the same scan, area samples, alignment and valid ray support."""
from ast_depth import *
directory=folder.parent/'ast-relief'
names=['frontal','three','nose','maxilla','chin','half','flat','threeHalf']
def fit(i):
 k=f'scan-{i:03d}'
 q=directory/(k+'.samples')
 result=directory/(k+'.metrics')
 if result.exists() and not os.getenv('REPLACE'):return
 obs=json.loads((folder.parent/'ast-score'/(k+'.json')).read_text())['methods']
 t=Target(i)
 rows=np.fromfile(q,'f').astype(float).reshape(len(names)-2,len(ids),3)
 allX=[samples(mesh(k+'-'+tag))for tag in ['frontal','three']]+list(rows)
 # Depth and nearest surface are deliberately kept separate.
 distances={};P=[]
 for key,A in zip(names,allX):
    X=solve_transform(A,t)[0][check]
    d2,j,M=t.closest(X)
    d=np.sqrt(np.maximum(d2,0))
    distances[key]=np.mean(d)*100/t.span
    if key in obs:assert abs(obs[key]['relative']-distances[key])<.00002
    P.append(X)
 P=np.ascontiguousarray(P);Q=P.reshape(-1,3)
 z=front(t.p,t.f,Q)
 delta=(Q[:,2]-z).reshape(P.shape[:2])*100/t.span
 mask=np.isfinite(delta).all(0)
 assert mask.mean()>.8
 output={}
 for key,x in zip(names,delta):
    h={'surface':distances[key],'rays':int(mask.sum()),'all':float(abs(x[mask]).mean())}
    for name,z in zones.items():
       Y=x[mask&z[check]]
       h[name]=float(abs(Y).mean())
       h[name+'Bias']=float(Y.mean())
    output[key]=h
 result.write_text(json.dumps(output,allow_nan=False))
 print(i,' '.join('%.4f'%q['surface']for q in output.values()),flush=True)
if __name__=='__main__':
 jobs=int(os.getenv('JOBS','1'));job=int(os.getenv('JOB','0'))
 for f in sorted(directory.glob('scan-???.samples'))[job::jobs]:
    i=int(f.stem[-3:])
    if (folder.parent/'ast-score'/f'scan-{i:03d}.json').exists():fit(i)
