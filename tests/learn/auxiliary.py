"""Optional research-only feature ablations. No network downloaded at inference.
Read only the 40 shape activations from the public 3DDFA-V2 image encoder.
No BFM, no expressive coefficients, no raw identity embeddings.
"""
import numpy as np,cv2,sys,os
from input import *
from multiprocessing import Pool
from functools import lru_cache
@lru_cache
def enc(net):
 return cv2.dnn.readNetFromONNX(str(root/(net+'_120x120.onnx')))
def raster(n):
 if n.startswith('scan-'):return old/f'ast-images/{n}.png'
 if n.startswith('view-'):return root/f'images/{n}.png'
 if n.startswith('real-'):return root/f'real/{n}.png'
 if n.startswith('paired'):return root/f'paired-hits/{n}.png'
 if n.startswith('R'):return old/f'webInputs/{n}.png'
 raise ValueError(n)
def extract(a):
 cv2.setNumThreads(1)
 n,p=a;I=cv2.imread(str(raster(n)))
 if I is None:raise FileNotFoundError(n)
 # Use 68-like bounds below brow line, excluding unreliable sides above brow.
 ids=[i for i in range(468)if i not in (10,338,297,332,284,251,389,162,21,54,103,67,109)]
 P=p[ids,:2]
 mask=P[:,1]>=p[[70,105,107,336,334,300],1].min()-2
 if mask.sum()>200:P=P[mask]
 low=P.min(0);high=P.max(0)
 origin=(low+high)*.5
 step=np.max(high-low)*np.sqrt(2)/120.
 results=[]
 for net in ('mb1','mb05'):
    img=cv2.warpAffine(I,np.array([[step,0,origin[0]-59.5*step],[0,step,origin[1]-59.5*step]]),(120,120),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
    inp=np.ascontiguousarray((img.transpose(2,0,1)[None].astype('f')-127.5)/128.)
    model=enc(net);model.setInput(inp)
    results.append(model.forward().ravel()[12:52].copy())
 return results
def run():
 d=observations();keep=np.isfinite(d['points']).all((1,2));keys=d['names'][keep]
 with Pool(4)as pool:
    out=[]
    for j,result in enumerate(pool.imap(extract,zip(keys,d['points'][keep]),chunksize=2)):
        out.append(result)
        if j%100==0:print(j,len(keys),flush=True)
 np.savez(root/'aux.npz',names=keys,V=np.array(out))
if __name__=='__main__':run()
