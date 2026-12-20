"""Refit the compact photo operator from synthetic, known-control renders.
Rows = 113 controls, a preset interpolation, 99 offset triplets and the
four feature groups produced by src/photo/estimate.js. Split by render,
then reflect *within training only*. No filenames or rows are exported.
"""
from pathlib import Path
import base64, gzip, json, zipfile, os
import numpy as np
from scipy.linalg import solve, svd

os.chdir(Path(__file__).resolve().parents[2] / "qa" / "train")
schema=json.loads(Path('schema.json').read_text())
keys=schema['keys']
nodes=np.array(schema['nodes'])
indices=schema['indices']
n=len(keys)
outdim=n+1+3*len(nodes)
def flip_order():
    with zipfile.ZipFile('face_landmarker.task') as f:
        data=f.read('geometry_pipeline_metadata_landmarks.binarypb')
    rows=np.frombuffer(data,dtype='B',count=25*468,offset=8).reshape(-1,5)
    assert (rows[:,0]==29).all()
    pts=rows[:,1:].copy().view('<f4').reshape(468,5)[:,:3]
    order=np.linalg.norm(pts[:,None,:]-pts[None,:,:]*[-1,1,1],axis=2).argmin(1)
    assert len(set(order))==468 and np.all(order[order]==np.arange(468))
    return order
def mirror(x,y):
    order=flip_order()
    xyz,xy,nu,local=np.split(x,[1404,2340,2352],axis=1)
    xyz=xyz.reshape(len(x),468,3)[:,order]*[-1,1,1]
    xy=xy.reshape(len(x),468,2)[:,order]*[-1,1]
    nu=nu*[-1,1,1,-1,1,-1,1,1,-1,-1,1,-1]
    patches=[i if order[k]==k else indices.index(order[k]) for i,k in enumerate(indices)]
    local=local.reshape(len(x),-1,7,7)[:,patches,:,::-1]
    X=np.column_stack([a.reshape(len(x),-1) for a in (xyz,xy,nu,local)])
    Y=y.copy()
    for j,key in enumerate(keys):
        if key.endswith('Bias') or key in ('noseRootX','noseOffset','lipOffset','chinOffset'):Y[:,j]*=-1
    perm=np.linalg.norm(nodes[:,None,:]-nodes[None,:,:]*[-1,1,1],axis=2).argmin(1)
    assert np.all(perm[perm]==np.arange(len(perm)))
    Y[:,n+1:]=(y[:,n+1:].reshape(len(y),-1,3)[:,perm]*[-1,1,1]).reshape(len(y),-1)
    return X,Y

def encode(M):
    scale=np.maximum(1e-12,np.max(abs(M),axis=0))/32000.
    q=np.round(M/scale).astype('<i2')
    return base64.b64encode(q.tobytes()).decode(),q.astype(float),scale
def error(pred,goal):
    visible='eyeSize spacing eyeLevel slant mouthLevel mouthWidth browHeight alar bridge tip width lowerFace chinWidth jawDrop cheekFill'.split()
    main=[keys.index(k) for k in visible]
    rms=lambda a: round(float(np.sqrt(np.mean(a*a))),5)
    err=pred-goal
    return {'allControls':rms(err[:,:n]),'visible15':rms(err[:,main]),'field':rms(err[:,n+1:]),'presetAccuracy':round(float(np.mean((pred[:,n]>.5)==(goal[:,n]>.5))),4)}
def train():
    files=sorted(Path('learn').glob('*.dat'),key=lambda p:int(p.stem))
    idx=np.array([int(p.stem) for p in files])
    samples=np.stack([np.fromfile(p,'<f4') for p in files]).astype(float)
    assert (idx<800).sum()>500 and ((idx>=800)&(idx<1000)).any() and samples.shape[1]==outdim+2352+49*len(indices) and np.isfinite(samples).all()
    train,test=idx<1000,idx>=1000
    Y,X=np.split(samples,[outdim],axis=1)
    xr,yr=mirror(X[train],Y[train])
    x,y=np.vstack([X[train],xr]),np.vstack([Y[train],yr])
    center=x.mean(0);avg=y.mean(0)
    # Fit a single reliability gain on a held-out part of the training
    # partition. Keep mirror twins on the same side of that split.
    inner=np.tile(idx[train]<800,2)
    valid=np.arange(len(x))[~inner & (np.arange(len(x))<train.sum())]
    xc=x[inner].mean(0)
    yc=y[inner,n+1:].mean(0)
    def scale_group(a,weight):
        v=a.std(0)
        # Fractional whitening avoids elevating nearly constant features.
        w=(.3*np.median(v)+v)**(-.47)
        return w*(weight/np.linalg.norm(v*w))
    norm=np.concatenate([scale_group(a,w) for a,w in zip(np.split(x,[1404,2340,2352],axis=1),[1,.88,.6,.24])])
    zi=(x[inner]-xc)*norm
    ki=zi@zi.T
    ki.flat[::len(zi)+1]+=.048
    field=((x[valid]-xc)*norm)@zi.T@solve(ki,y[inner,n+1:]-yc,assume_a='pos')
    gain=float(np.clip(np.sum(field*(y[valid,n+1:]-yc))/np.sum(field**2),0,1))
    print('Local field gain from inner validation',gain)
    z=(x-center)*norm
    K=z@z.T
    K.flat[::len(x)+1]+=.048
    coefs=solve(K,y-avg,assume_a='pos')
    weights=z.T@coefs
    weights[:,n+1:]*=gain
    u,s,vt=svd(weights,full_matrices=False)
    rank=160
    U,uq,us=encode(u[:,:rank]*norm[:,None])
    V,vq,vs=encode(vt[:rank,:].T)
    scale=us*vs*s[:rank]
    bias=avg-((center@uq)*scale)@vq.T
    limits=[.28 if k.endswith('Bias') else .88 for k in keys]
    base=np.delete(avg,n).tolist()
    model={**schema,'code':'forma.input.v1','rank':rank,'forms':['xyz','xy','nuisance','local'],
       'U':U,'V':V,'scale':scale.tolist(),'bias':bias.tolist(),'center':base,'average':base,
       'lo':[-v for v in limits],'hi':limits,'styleIndex':n,
       'source':{'method':'synthetic-render-ridge-v1','frames':int(train.sum()),'fieldGain':gain}}
    if test.any():
        truth=Y[test]
        prediction=((X[test]@uq)*scale)@vq.T+bias
        info={'train':int(train.sum()),'test':int(test.sum()),'mean':error(np.broadcast_to(avg,truth.shape),truth),'prediction':error(prediction,truth)}
        print(json.dumps(info),flush=True)
        Path('fit-summary.json').write_text(json.dumps(info,indent=2)+'\n')
    basis=json.loads(gzip.decompress(Path('base.gz').read_bytes()))
    assert set(basis)==set('P columns D views idx weights strips'.split())
    basis['regression']=model
    packed=json.dumps(basis,separators=(',',':'),allow_nan=False).encode()
    Path('photo.bin').write_bytes(gzip.compress(packed,compresslevel=7,mtime=0))
if __name__=='__main__':train()
