"""Independent check on front-to-back shape. At a registered prediction's
exact (x,y) on the scan, cast a z ray into the external triangle mesh.
No 2D annotation transfer or assumed correspondence to the AST landmark file.
A forward miss is excluded *across all methods* on that scan and counted.
"""
from ast_metric import *
from numba import njit
out=folder.parent/'ast-depth'
out.mkdir(exist_ok=True)
@njit(cache=True)
def front(V,F,Q):
    # For exact ray/triangle interpolation create a linked list of queries
    # per 1x1 projected cell. The cell determines candidates only.
    H=420
    start=np.full((H,H),-1,np.int32)
    prev=np.full(len(Q),-1,np.int32)
    depth=np.full(len(Q),-np.inf)
    for i in range(len(Q)):
        a,b=int(np.floor(Q[i,0])+210),int(np.floor(Q[i,1])+210)
        if a<0 or a>=H or b<0 or b>=H:continue
        prev[i]=start[b,a];start[b,a]=i
    for m in range(len(F)):
        i,j,k=F[m]
        x,y,z=V[i];X,Y,Z=V[j];u,v,w=V[k]
        left=max(0,int(np.floor(min(x,X,u)))+210);right=min(H-1,int(np.floor(max(x,X,u)))+210)
        lower=max(0,int(np.floor(min(y,Y,v)))+210);upper=min(H-1,int(np.floor(max(y,Y,v)))+210)
        a,b=X-x,Y-y;c,d=u-x,v-y;det=a*d-b*c
        if abs(det)<1.e-12:continue
        for iy in range(lower,upper+1):
            for ix in range(left,right+1):
                r=start[iy,ix]
                while r!=-1:
                    f,g=Q[r,0]-x,Q[r,1]-y
                    s,t=(f*d-g*c)/det,(a*g-b*f)/det
                    if min(s,t,1.-s-t)>=-1.e-8:
                        depth[r]=max(depth[r],z+(Z-z)*s+(w-z)*t)
                    r=prev[r]
    return depth
modes=['seed','frontal','three','known','rim','rimThree','neutral','rawFront','rawThree','depth','volume']
def strains(i):
    key=f'scan-{i:03d}'
    tgt=Target(i)
    def full(data,name):return samples(np.fromfile(folder.parent/data/(key+'-'+name+'.f32'),'f').reshape(-1,3).astype(float))
    def subset(name):return np.fromfile(folder.parent/name/(key+'.samples'),'f').astype(float).reshape(4,len(ids),3)
    q=subset('ast-extra');r=subset('ast-direct')
    allX=[base,full('ast-outputs','frontal'),full('ast-outputs','three'),*q,full('ast-default','frontal'),full('ast-default','three'),*r[2:]]
    assert len(allX)==len(modes)
    P=np.ascontiguousarray([solve_transform(a,tgt)[0][check]for a in allX])
    at=P.reshape(-1,3)
    z=front(tgt.p,tgt.f,at)
    d=(at[:,2]-z).reshape(P.shape[:2])*100/tgt.span
    ok=np.isfinite(d).all(axis=0)
    if i<=8:
        # Intersections should lie on the scan surface. A nearest triangle
        # cannot be farther than this ray distance.
        t=np.flatnonzero(np.isfinite(z))[::37]
        view=at[t].copy();view[:,2]=z[t]
        assert np.max(tgt.closest(view)[0])<.0000001
        assert (tgt.closest(at[t])[0] <= (z[t]-at[t,2])**2+1.e-6).all()
    assert ok.mean()>.75 and d.shape==(len(modes),11392)
    d[:,~ok]=np.nan
    np.savez_compressed(out/(key+'.npz'),delta=d.astype('f'),modes=np.array(modes))
    print(i,round(ok.mean(),4),np.round(np.nanmean(abs(d),1)[[0,1,2,-1]],3),flush=True)
def run_depth():
    job=int(os.getenv('JOB','0'));jobs=int(os.getenv('JOBS','1'))
    for f in sorted((folder.parent/'ast-extra').glob('scan-???.scores'))[job::jobs]:
        if (out/(f.stem+'.npz')).exists()and not os.getenv('REPLACE'):continue
        k=int(f.stem[-3:])
        if os.getenv('MAX')and k>int(os.environ['MAX']):continue
        strains(k)
if __name__=='__main__':run_depth()
