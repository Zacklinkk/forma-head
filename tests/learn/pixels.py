"""Ablate image evidence beyond inferred landmarks. Uniform sampling uses
positions in the detected face only. No rendering clipping boundary metadata."""
from input import *
from auxiliary import raster
from functools import lru_cache
from multiprocessing import Pool
import cv2
grid=(27,27)
indices=[4,1,6,2,94,12,17,152,199,33,133,263,362,291,61,17,98,327,50,280,205,425,101,330,58,288,172,397,70,300,296,66,234,454,123,352,46,276]
def patch(image,p,mat):
    Y=cv2.cvtColor(image,cv2.COLOR_BGR2GRAY).astype('f')
    r=p[:468].mean(0);d=np.sqrt(np.mean(np.sum((p[:468]-r)**2,1)))
    roll=np.arctan2(mat[0,1],mat[0,0]);cs=np.cos(roll);sn=np.sin(roll)
    def get(A,mu,spread):
        U=mu+(A@np.array([[cs,-sn],[sn,cs]]))*d
        field=cv2.GaussianBlur(Y,(0,0),max(.37,spread*d))
        return cv2.remap(field,U.astype('f').reshape(-1,1,2),None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT).reshape(A.shape[:-1])
    y,x=np.mgrid[-1.4:1.6:27j,-1.40:1.40:27j]
    C=get(np.stack([x,y],-1),r[:2],.045)
    C-=C.mean()
    C/=max(6,C.std())
    Z=(C-cv2.GaussianBlur(C,(0,0),2))
    a,b=np.gradient(Z)
    L=np.sqrt(a*a+b*b+.06)
    D=np.stack([a/L,b/L],-1)
    y,x=np.mgrid[-.34:.34:7j,-.34:.34:7j]
    A=np.broadcast_to(np.stack([x,y],-1),(len(indices),7,7,2))
    patch=get(A,p[indices,None,None,:2],.035)
    means=patch.mean((1,2),keepdims=True)
    local=(patch-means)/(patch.std((1,2),keepdims=True)+6.)
    return [C.ravel(),Z.ravel(),D.ravel(),local.ravel()]
def run(x):
    cv2.setNumThreads(1);n,p,m=x
    return patch(cv2.imread(str(raster(n))),p,m)
def main():
    d=observations();keep=np.isfinite(d['points']).all((1,2));keys=d['names'][keep]
    with Pool(4)as pool:
        hits=pool.map(run,list(zip(keys,d['points'][keep],d['mat'][keep])),chunksize=8)
    out={k:np.stack(q)for k,q in zip(['light','band','flow','local'],zip(*hits))}
    np.savez(root/'pixels.npz',names=keys,**out)
if __name__=='__main__':main()
