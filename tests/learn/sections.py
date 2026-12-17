"""Surface diagnostics of transverse facial relief in a *common* scan frame.
These are geometric diagnostics, not a medical scale or clinical measurements.
Apex and normalization come from the reference, once and equally for each arm.
"""
import sys,os,json,numpy as np
from pathlib import Path
sys.path.insert(0,'tests')
from ast_metric import samples,base,Target,solve_transform,T,zones,check,score
from ast_depth import front
from input import read,root,old
levels=['brow','zygoma','cheek','jaw','chin']
# Pairs of equally spaced intervals from a parasagittal plane towards the cheek.
stations=np.array([[.355,.15,.35],[.077,.17,.401],[-.075,.17,.383],[-.214,.15,.336],[-.334,.116,.255]])
def cartesian(t):
    # 5 slabs x both sides x 5 heights x 9 stations per profile.
    Q=np.zeros((5,2,5,9,3))
    for j,(h,a,b) in enumerate(stations):
        Q[j,...,0]=np.array([-1,1])[:,None,None]*np.linspace(a,b,9)
        Q[j,...,1]=(h+np.linspace(-.019,.019,5))[:,None]
    return np.ascontiguousarray((Q*t.span+t.tip).reshape(-1,3))
def traces(p,f,q):return front(p,f,q).reshape(5,2,5,9)
def angles(u):
    return np.degrees(np.arctan(u))
def one(pred,gt,span,valid):
    # Fit local slopes to each half of a section; integrate rather than using
    # a single nearest vertex. Requiring all stations prevents a shortcut.
    A=pred*100/span;B=gt*100/span
    full=valid.all(-1)
    def mean(x,mask=full):
        return float(np.mean(x[mask]))if mask.any()else None
    def metric(x):
        w=(stations[:,2]-stations[:,1])[:,None,None]*100
        slope=lambda q:angles((-q@np.linspace(-2,2,5))/10/(w/8))
        interior=slope(x[...,:5]);edge=slope(x[...,4:])
        return x[...,0]-x[...,-1],edge-interior,edge
    d,u,v=metric(A);r,b,c=metric(B)
    def summary(m):
        return dict(n=int(m.sum()),retreat=mean(abs(d-r),m),bias=mean(d-r,m),reference=mean(r,m),prediction=mean(d,m),curvature=mean(abs(u-b),m),inclination=mean(abs(v-c),m))
    out=summary(full)
    out['profile']={name:summary(full&(np.arange(5)==j)[:,None,None])for j,name in enumerate(levels)}
    return out
def relief(t,meshes):
    q=cartesian(t);actual=traces(t.p,t.f,q)
    predicted={key:traces(v,T,q)for key,v in meshes.items()}
    # Keep only exterior intersections. A ray through the palpebral
    # aperture could otherwise hit the inside of the occiput.
    def valid(x):
        hit=np.isfinite(x)&(x>=t.tip[2]-.59*t.span)
        jump=np.abs(np.diff(np.where(hit,x,t.tip[2]),axis=-1))
        return hit & (jump.max(-1,keepdims=True)<t.span*.148)
    good=valid(actual)
    for x in predicted.values():good&=valid(x)
    clean=np.where(good,actual,0.)
    return {k:one(np.where(good,v,0.),clean,t.span,good)for k,v in predicted.items()}
def aligned(t,V):
    pose=solve_transform(samples(V),t)
    return V@pose[1]+pose[2]
def compare(t,meshes):
    p={k:aligned(t,v)for k,v in meshes.items()}
    prof=relief(t,p)
    out={}
    for k,v in meshes.items():
        x=score(samples(v),t)
        pos=samples(p[k])[check];d2,ind,near=t.closest(pos)
        keep=base[check]
        m=(abs(keep[:,0])>36)&(keep[:,1]<15)
        x['lateral']=float(np.sqrt(np.maximum(d2[m],0)).mean()*100/t.span)
        x['sections']=prof[k]
        out[k]=x
    return out
def mat(path):return np.fromfile(path,'f').reshape(-1,3).astype('d')
def verify(i):
 k=f'scan-{i:03d}';d=root/'validate';t=Target(i)
 meshes={'old':mat(old/f'ast-outputs/{k}-frontal.f32')}
 for key in ['norm','mixed','xyz','mean','z','sides','direct']:meshes[key]=mat(d/f'{k}-0_{key}.f32')
 return compare(t,meshes)
if __name__=='__main__':
 from split import parts
 from multiprocessing import Pool
 if 'prepare' in sys.argv:
    d=root/'validate'
    cases=read(d/'input.json')
    q=[dict(key=f'scan-{i:03d}-0_direct',pose=read(old/f'ast-direct/scan-{i:03d}.json')['volume'])for i in parts['validation']]
    (d/'input.json').write_text(json.dumps([c for c in cases if not c['key'].endswith('_direct')]+q))
 else:
    with Pool(4) as pool:out=pool.map(verify,parts['validation'])
    (root/'validate/profiles.json').write_text(json.dumps(out))
    for name in out[0]:
        values=[p[name]for p in out]
        print(name,np.round(np.mean([[q['relative'],q['lateral'],*[q['sections'][k]for k in ('n','retreat','bias','reference','prediction','curvature','inclination')]]for q in values],0),3))
    for area in levels:
        print(area,np.round([np.nanmean(np.array([[q[k]['sections']['profile'][area][l]for l in ('n','prediction','reference','bias','retreat','inclination')]for q in out],float),axis=0)for k in ['old','mean','mixed','direct']],2))
