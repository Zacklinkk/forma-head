"""Learn a compact residual on known-control renders. No portraits required.

Fit and tune on disjoint seeds. Only evaluate 1792..2047 after training.
The stored operator contains coefficients, never examples or descriptors.
"""
from pathlib import Path
import argparse
import base64
import gzip
import json
import numpy as np
from scipy.linalg import solve, svd

root = Path(__file__).resolve().parents[2] / 'qa/train'
keys = json.loads((root / 'schema.json').read_text())['keys']
jaw = [keys.index(k) for k in 'chin chinWidth jawDrop mandible lowerFace width jawArc chinRound jawRound cheekFill chinOut mentalPad jawTaper jawSlope'.split()]
core = [keys.index(k) for k in 'eyeSize spacing slant browHeight mouthWidth nasal bridge alar jawDrop mandible chin chinWidth width lowerFace malar'.split()]
def rms(a):
    return float(np.sqrt(np.mean(a ** 2)))
def evaluate(v, y):
    d = v[:, :113] - y[:, :113]
    return dict(controls=rms(d), jaw=rms(d[:, jaw]), core=rms(d[:, core]),
                preset=float(((v[:, 113] > .5) == y[:, 113]).mean()))
def score(v, y):
    e = evaluate(v, y)
    return e['controls'] + .58 * e['core'] + .55 * e['jaw']
def encode(m):
    scales = np.maximum(1.e-12, np.abs(m).max(0)) / 32000.
    q = np.rint(m / scales).astype('<i2')
    return base64.b64encode(q.tobytes()).decode('ascii'), q.astype(np.float64), scales
def normalize(group, train):
    dev = group[train].std(0)
    w = (.3 * np.median(dev) + dev + 1.e-8) ** (-.45)
    return w / np.linalg.norm(dev * w)
def learn(data, y, train, valid):
    centers = {k: x[train].mean(0) for k,x in data.items()}
    norms = {k: normalize(x,train) for k,x in data.items()}
    z = {k: (x - centers[k]) * norms[k] for k,x in data.items()}
    gram = {k: v[train] @ v[train].T for k,v in z.items()}
    overlap = {k: v[valid] @ v[train].T for k,v in z.items()}
    delta = y - data['base']
    bias = delta[train].mean(0)
    d = delta[train] - bias
    params = []
    # These ablations use identical train/validation splits.
    families = [
        ('base', [dict(base=1.)]),
        ('projected', [dict(base=1., pose=.39, aligned=a) for a in [.65,1.7]]),
        ('full', [dict(base=1., pose=.4, aligned=a, head=h, detail=b)
                  for a,h,b in [(.75,1.,.34), (1.5,.74,.41), (.7,1.41,.54),
                                (.55,1.,.13), (1.6,1.45,.23)]])]
    for family, configs in families:
        options = []
        for weights in configs:
            c = sum(w*w*gram[k] for k,w in weights.items())
            p = sum(w*w*overlap[k] for k,w in weights.items())
            for penalty in [.012,.05,.18,.64,2.3,6.,16.]:
                kernel = c.copy()
                kernel.flat[::len(kernel)+1] += penalty
                coeff = solve(kernel, d, assume_a='pos')
                v = p @ coeff + bias
                pred = data['base'][valid]+np.clip(v,-.42,.42)
                options.append((score(pred,y[valid]),weights,penalty))
        value,scale,penalty = min(options,key=lambda r:r[0])
        print(family, 'validation score',round(value,6),scale,penalty, flush=True)
        params.append((family, scale, penalty))
    return params

def train_model(data, y, train, scale, penalty):
    forms = list(scale)
    X = np.column_stack([data[k] for k in forms])
    norm = np.concatenate([normalize(data[k],train)*scale[k] for k in forms])
    center = X[train].mean(0)
    target = y[train]-data['base'][train]
    avg = target.mean(0)
    z = (X[train]-center)*norm
    gram = z @ z.T
    gram.flat[::len(z)+1] += penalty
    weights = z.T @ solve(gram, target-avg, assume_a='pos')
    u,s,vt = svd(weights,full_matrices=False)
    U,uq,us = encode(u*norm[:,None])
    V,vq,vs = encode(vt.T)
    scale = us*vs*s
    bias = avg - ((center @ uq)*scale) @ vq.T
    model = dict(code='forma.input.v1', forms=forms, rank=len(s), bias=bias.tolist(),
                 U=U, V=V, scale=scale.tolist())
    return model, ((X @ uq)*scale) @ vq.T + bias

def run(validation_only):
    limit = 1792 if validation_only else 2048
    files = sorted((int(p.stem),p) for p in (root/'features').glob('*.dat') if int(p.stem)<limit)
    ids = np.array([j for j,p in files])
    rows = np.stack([np.fromfile(p,'<f4') for j,p in files]).astype(np.float64)
    if rows.shape[1]!=3038 or not np.isfinite(rows).all():
        raise ValueError(f'Unexpected feature data {rows.shape}')
    status,y,extras,base,head,aligned,detail,pose,brow = np.split(rows,[3,117,124,238,314,1640,2966,2972],axis=1)
    data = dict(base=base, head=head, aligned=aligned, detail=detail, pose=pose)
    good = status[:,0]>.45
    train = (ids<1536)&good
    valid = (ids>=1536)&(ids<1792)
    test = ids>=1792
    print('Accepted', train.sum(), valid.sum(), test.sum(), 'of', len(ids), 'views')
    print('Fit percentiles',np.percentile(status,[5,50,95],0))
    if train.sum()<1100 or valid.sum()<200 or not validation_only and test.sum()<200:
        raise ValueError('Sample set incomplete')
    candidates = learn(data, y, train, valid)
    dev = (ids<1792)&good
    sample = valid if validation_only else test
    fit = train if validation_only else dev
    info = dict(training=int(fit.sum()), validation=int(valid.sum()), test=int(test.sum()),
                accepted=int(good[test].sum()), baseline=evaluate(base[sample],y[sample]))
    predictions = {}
    for family,scale,penalty in candidates:
        model,change = train_model(data,y,fit,scale,penalty)
        reliability = np.where(status[:,0]<.18,0,status[:,0])
        pred = base + reliability[:,None]*np.clip(change,-.42,.42)
        info[family] = evaluate(pred[sample],y[sample])
        predictions[family] = pred[sample]
        if family=='full' and not validation_only:
            model['source'] = dict(method='gnm-v4-synthetic-residual-v1', rows=info['training'], normalization=scale, ridge=penalty)
            with (root/'transfer.bin').open('wb') as f:
                with gzip.GzipFile(fileobj=f,filename='',mode='wb',mtime=0) as z:
                    z.write(json.dumps(model,separators=(',',':'),allow_nan=False).encode())
    print(json.dumps(info,indent=2),flush=True)
    if not validation_only:
        (root/'transfer-summary.json').write_text(json.dumps(info,indent=2)+'\n')
        (root/'comparison.json').write_text(json.dumps(dict(ids=ids[sample].tolist(),
          truth=y[sample].tolist(), base=base[sample].tolist(), **{k+'_fit':v.tolist() for k,v in predictions.items()})))
if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--validation-only',action='store_true')
    run(parser.parse_args().validation_only)
