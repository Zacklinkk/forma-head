"""External headforms, independent of the Forma base topology. Read ASCII meshes."""
import os,sys,numpy as np
from pathlib import Path
root=Path('build/v75')
iso=root/'iso';iso.mkdir(exist_ok=True)
def load(k):
 f=next((root/'stats').glob(k+'*stl'))
 target=iso/(k+'.npz')
 if target.exists():
  o=np.load(target);return o['P'],o['F']
 data=b' '.join(s.split(b'vertex',1)[1]for s in f.read_bytes().splitlines()if b'vertex'in s)
 flat=np.fromstring(data,sep=' ',dtype=np.float32).reshape(-1,3)
 P,inv=np.unique(flat,return_inverse=True,axis=0);F=inv.ravel().reshape(-1,3).astype(np.int32)
 np.savez(target,P=P,F=F);return P,F
names=['medium','large','small','Short_Wide','Long_narrow']
if __name__=='__main__':
 for k in names:
  p,F=load(k)
  print(k,len(p),len(F),np.round(p.min(0),1),np.round(p.max(0),1),p.mean(0).round(1),flush=True)
  if k=='medium':print(p[[*p.argmin(0),*p.argmax(0)]].round(1),flush=True)

