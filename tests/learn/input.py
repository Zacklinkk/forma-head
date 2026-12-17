"""Feature extraction uses only results from a single RGB image. A photo never
carries ground-truth pose, subject metadata, geometry or other views here."""
import json,sys,os,numpy as np
from pathlib import Path
from split import parts
root=Path('build/v76');old=root.parent/'v75'
read=lambda f:json.loads(f.read_bytes())
def observations():
 out=root/'points.npz'
 if out.exists():
    v=np.load(out,allow_pickle=False)
    return {k:v[k] for k in v}
 bags=[];code=[]
 for name in ('ast-pixels','aug','real','webInputs'):
    d=read((old if name in ('ast-pixels','webInputs')else root)/name/'results.json')
    if name=='aug':assert len(d)==1516
    if name=='real':assert len(d)==60
    for k,o in d.items():
        if name=='webInputs'and k not in ['R1','R2','R3']:continue
        hit=o['obs']
        X=np.r_[np.asarray(hit['points']).ravel(),np.array(hit['mat']).reshape(-1)] if hit else np.full(478*3+16,np.nan)
        bags.append(X);code.append(k)
 assert len(code)==len(set(code))
 q=np.asarray(bags);p=dict(names=np.array(code),points=q[:,:-16].reshape(-1,478,3),mat=q[:,-16:].reshape(-1,4,4))
 np.savez(out,**p)
 return p

def rows(stage,mode):
 result=[]
 for i in parts[stage]:
    if mode in ['train','base','all']:result.append((i,f'scan-{i:03d}-0'))
    if mode in ['train','all']:
        assert stage!='test'
        result.extend((i,f'scan-{i:03d}-{a}') for a in [-34,34])
        result.extend((i,f'view-{i:03d}-{j}')for j in range(18))
    if mode in ['stress','all']:
        result.extend((i,f'view-{i:03d}-{j}')for j in range(18,22))
 return result

def subset(rows):
 out=observations()
 idx={k:j for j,k in enumerate(out['names'])}
 a=[idx[n]for i,n in rows]
 valid=np.isfinite(out['points'][a]).all(axis=(1,2))
 result={k:v[a][valid]for k,v in out.items()}
 result['pid']=np.array([i for i,k in rows])[valid]
 return result
def landmarks(data):
 P=data['points'][:,:468]*[1,-1,-1]
 R=data['mat'][:,:3,:3]
 C=P-P.mean(axis=1,keepdims=True)
 C/=np.sqrt((C*C).sum(2).mean(1))[:,None,None]
 X=C@R.transpose(0,2,1)
 t=np.arctan2(R[:,0,1],R[:,0,0])
 c,s=np.cos(t)[:,None],np.sin(t)[:,None]
 Y=np.stack([c*C[:,:,0]+s*C[:,:,1],c*C[:,:,1]-s*C[:,:,0],C[:,:,2]],axis=-1)
 u,v=R[:,2,0],R[:,2,1]
 return {'canonical':X,'screen':Y,'nuisance':np.stack([u,v,u**2,u*v,v**2,u**3,v**3,u*u*v,u*v*v,t,t*u,t*v],axis=1)}
def descriptor(f,form):
 A=f['canonical'];B=f['screen'];D=f['nuisance']
 def slug(q):return q.reshape(len(q),-1)
 head=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
 mid=[33,133,263,362,168,1,5,6,2,4,129,98,326,358,61,291,13,14,0,17,199,175,18,200]
 if form.startswith('enc'):
    z=np.load(root/'aux.npz');index={k:i for i,k in enumerate(z['names'])}
    v=z['V'][[index[k]for k in f['names']]].astype(float)
    if form=='enc1':return v[:,0]
    if form=='enc05':return v[:,1]
    if form=='encAB':return slug(v)
    if form=='encAdd':return np.c_[slug(A),slug(v)*.46]
    if form=='encSmall':return np.c_[slug(A),slug(v)*.17]
 if form=='xyz':return slug(A)
 if form=='xy':return slug(B[:,:,:2])
 if form=='norm':return slug(A[:,:,:2])
 if form=='rim':return slug(A[:,head+mid])
 if form=='xy+n':return np.concatenate([slug(B[:,:,:2]),slug(A[:,:,:2])],1)
 if form=='sides':return np.concatenate([slug(A),slug(B[:,head+mid,:2])*2],1)
 if form=='both':return np.concatenate([slug(A),slug(B[:,:,:2])],1)
 if form=='z':return slug(A[:,:,2])
 raise KeyError(form)
if __name__=='__main__':
 d=observations();print(len(d['names']))
 for mode in ['train','base','stress']:
    for stage in ['train','validation']:
        if stage=='train'and mode!='train':continue
        rr=rows(stage,mode);data=subset(rr);print(mode,stage,len(rr),len(data['pid']))
 print(landmarks(subset([(1,'scan-001-0'),(1,'scan-001--34'),(1,'scan-001-34')]))['canonical'][:,[234,454,33,263,1]].round(2))
