"""One neutral timestamp per v1 studio participant. Extract target geometry
separately, with no target camera, scale or calibration passed to the rig fit.
Cameras chosen only by recorded head transform/extrinsics, never RGB results.
"""
import os
from mf_setup import *
import numpy as np
def load(n):
 p=path(n);prefix=mid(n)
 T=np.loadtxt(p/(prefix+'_transform.txt'))
 raw=(p/(prefix+'.obj')).read_text().splitlines()
 W=np.array([[float(v)for v in t.split()[1:4]]for t in raw if t.startswith('v ')])
 V=(W-T[:3,3])@T[:3,:3]
 F=np.array([[int(v.split('/')[0])-1 for v in t.split()[1:4]]for t in raw if t.startswith('f ')])
 return p,T,V,F
def cameras(n):
 p,T,V,F=load(n)
 meta={}
 for part in (p/'KRT').read_text().strip().split('\n\n'):
    L=part.splitlines()
    c=np.array([v.split()for v in L[5:8]],float);O=-c[:3,:3].T@c[:3,3]
    x,y,z=(O-T[:3,3])@T[:3,:3]-[0.,17.,44.]
    meta[L[0].strip()]=[float(np.degrees(np.arctan2(x,z))),float(np.degrees(np.arctan2(y,np.hypot(x,z))))]
 result={}
 for a,b in [(0,0),(-18,0),(18,0),(-35,0),(35,0),(0,-15),(0,15)]:
    def cost(k):
        y,t=meta[k]
        return (a-y)**2+1.3*(b-t)**2
    remaining=[k for k in meta if k not in result]
    k=min(remaining,key=cost)
    if cost(k)>23**2:continue
    result[k]=[a,b,*[round(t,2)for t in meta[k]]]
 (p/'cameras.json').write_text(json.dumps(result))
 print(n,'mid',mid(n),'nose',V[:,2].argmax(),[q[2:]for q in result.values()],flush=True)
 return result
def studio(n):
 from scene import Scaffold,base,solve_transform
 p,T,V,F=load(n)
 # Locate the nasal tip within the tracked nasal patch, then let the shared
 # rigid fit remove any remaining roll. No target scan is resized.
 tip=V[2997]
 assert np.linalg.norm(tip-[0,2,70])<34
 near=np.linalg.norm(V-tip,axis=1)<20
 V-=V[near][np.argmax(V[near][:,2])]
 def crop(V):
    v=(abs(V[:,0])<95)&(V[:,1]>-94)&(V[:,1]<96)&(V[:,2]>-106)
    return F[np.all(v[F],axis=1)]
 t=Scaffold(V,crop(V),tip=np.zeros(3))
 X,A,b=solve_transform(base,t);det=np.linalg.det(A)**(1./3)
 V=V@(A/det).T
 V-=V[near][np.argmax(V[near][:,2])]
 return Scaffold(V,crop(V),tip=np.zeros(3),span=float(151*det))
def label(n):
 import inverse
 dest=inverse.d/'teachers'/f'{201+n:03d}.json'
 if dest.exists()and not os.getenv("REPLACE"):return
 t=studio(n)
 z,h=inverse.solve(t)
 dest.write_text(json.dumps(z,allow_nan=False))
 print('studio',n,round(t.span,1),len(h),flush=True)
def inputs():
 import hashlib
 items=[];audit=[]
 for i in v1:
    p=path(i)
    for k,(cam,data)in enumerate(json.loads((p/'cameras.json').read_text()).items()):
        fp=p/(cam+'_'+mid(i)+'.png')
        ident=f'studio-{i:02d}-{k}'
        items.append(dict(id=ident,path=str(fp),keep=True,mask=True))
        audit.append(dict(id=ident,takeup=data,sha256=hashlib.sha256(fp.read_bytes()).hexdigest()))
 (folder.parent/'studio-jobs.json').write_text(json.dumps(items))
 Path('qa/v76/studio-inputs.json').write_text(json.dumps(audit,indent=1))
 print('selected',len(items),flush=True)
if __name__=='__main__':
 if sys.argv[1]=='cameras':list(map(cameras,v1))
 if sys.argv[1]=='label':
    from multiprocessing import Pool
    with Pool(4)as pool:pool.map(label,v1)
 if sys.argv[1]=='prepare':inputs()
