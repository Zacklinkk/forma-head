# Estimate back / front / side envelope corrections at fixed elevations.
# Dark hair data and camera conventions from match.py. No pictures leave the build.
import argparse
import json
from pathlib import Path
import re

import numpy as np
from match import cuts, x, y, mask
from scipy.ndimage import gaussian_filter1d
Y=[-116,-96,-76,-56,-35,-10,16,40,69,95,122,145,168,201,241,275]
def span(m,t,cut,a):
  xx=x[m & (abs(y-t)<6)]
  if len(xx)<94:return np.array([np.nan]*2)
  if a==0 and cut in (9,11,17) and t>8:return np.array([np.nan]*2)
  return np.quantile(xx,[.02,.98])
def stats(m,a,cut):
  return np.vstack([span(m,t,cut,a) for t in Y])
def envelope(d,k):
  F,L,B=[stats(mask(d,k,a)[0],a,k) for a in [0,90,180]]
  return np.column_stack([F[:,0],F[:,1],B[:,0],B[:,1],L[:,0],L[:,1]])
def profile(d,k):
  c=envelope(d,k); ref=envelope('ideal',k); q=ref-c
  # Tie and neck are separated: never optimize an invisible part of the
  # back view by filling it with front strands. Keep the ears as a boundary.
  if k in (9,11,17):q[6:,0:2]=0
  fx=(q[:,1]-q[:,0])*.5
  bx=(q[:,3]-q[:,2])*.5
  span=np.where(np.isfinite(fx),np.where(np.isfinite(bx),.68*fx+.32*bx,fx),bx)
  depth=q[:,4];shift=.5*(q[:,1]+q[:,0])
  if k in (9,17,11):depth[5:]=0
  arr=np.column_stack([span,shift,depth])
  lo,hi=np.array([-20,-9,-12]),np.array([20,9,21])
  a=gaussian_filter1d(np.clip(np.nan_to_num(arr),lo,hi),.89,axis=0,mode='nearest')
  return np.round(a).astype(int).tolist()
def propose(residual, base, step):
    """Apply a bounded fraction of the new error, preserving existing corrections."""
    if base['rows'] != Y or set(base['control']) != set(map(str, cuts)):
        raise ValueError('Wrong profile schema or cuts')
    result = {}
    for k in cuts:
        prior = np.asarray(base['control'][str(k)], dtype=float)
        if prior.shape != (len(Y), 3) or not np.isfinite(prior).all():
            raise ValueError('Invalid input profile for ' + str(k))
        change = np.clip(np.array(residual[k], dtype=float) * step, [-4, -2, -4], [4, 2, 4])
        value = np.clip(prior + change, [-20, -9, -12], [20, 9, 21])
        result[k] = np.round(value, 2).tolist()
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Measure errors at 16 heights. Outputs stay under analysis/.')
    parser.add_argument('folder')
    parser.add_argument('--update', type=Path, help='Base residual profile to update into a separate candidate')
    parser.add_argument('--step', type=float, default=.35)
    args = parser.parse_args()
    if not re.fullmatch(r'[A-Za-z0-9_-]+', args.folder) or not 0 < args.step <= 1:
        parser.error('Use a local batch name and a step in (0, 1].')
    out = {k: profile(args.folder, k) for k in cuts}
    prefix = Path('analysis') / args.folder
    for k in cuts:
        print(k, out[k][:6])
    measured = prefix.with_name(args.folder+'-profile.json')
    target = prefix.with_name(args.folder+'-candidate.json')
    if args.update and args.update.resolve() in (target.resolve(), measured.resolve()):
        raise ValueError('Input and output profiles must be different')
    measured.write_text(json.dumps(dict(rows=Y, control=out))+'\n')
    if args.update:
        proposed = propose(out, json.loads(args.update.read_text()), args.step)
        target.write_text(json.dumps(dict(rows=Y, control=proposed))+'\n')
        print('Candidate for evaluation:', target)
