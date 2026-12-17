from strata import *
from envelope import closed
import os
base=Path('build/gcheck')
f=np.fromfile(base/'faces','u4').reshape(-1,3)
key=os.getenv('CHECK','audit7')
record=json.load(open(base/(key+'.json')))
for k,entry in record.items():
 P=np.fromfile(base/(k+'.skin'),'f4').reshape(-1,3).astype(float)
 Q=np.fromfile(base/(k+'.lines'),'f4').reshape(-1,3).astype(float)
 start,n,pin=np.fromfile(base/(k+'.meta'),'u4').reshape(-1,3).astype(int).T
 end=start+n-1
 assert np.isfinite(Q).all() and start[-1]+n[-1]==len(Q)
 stem=Q[start];mid=Q[(start+end)//2];tips=Q[end]
 d,j,s=Surface(P,f).closest(stem)
 entry.update(maxGap=float(d.max()),p99Gap=float(np.quantile(d,.99)))
 delta=Q[1:]-Q[:-1]
 V=unit(delta);L=np.linalg.norm(delta,axis=1)
 t=np.full(len(Q),-1.)
 g=np.repeat(np.arange(len(start)),n);h=np.arange(start[0],len(Q))-start[g]
 t[start[0]:]=h/(n[g]-1)
 span=np.r_[L,0.];span[end]=0;span[:start[0]]=0
 sums=np.bincount(g,span[start[0]:])
 entry.update(lengthQuantiles=np.quantile(sums,[0,.1,.5,.9,1]).round(2).tolist())
 dot=(V[1:]*V[:-1]).sum(1).clip(-1,1)
 valid=(t[1:-1]>0)&(t[1:-1]<1)&(L[:-1]>.38)&(L[1:]>.38)
 peak=np.degrees(np.arccos(dot[valid]))
 entry.update(bends=int(len(peak)),over105=int((peak>105).sum()),over155=int((peak>155).sum()),p99Turn=round(float(np.percentile(peak,99)),2))
 worst=np.where(valid)[0][np.argsort(-peak)[:6]]+1
 entry.update(bendAt=Q[worst].round(1).tolist())
 tags=dict(front=(mid[:,2]>-1)&(mid[:,1]>21),top=(mid[:,1]>86),sides=(np.abs(mid[:,0])>54)&(mid[:,1]<72),nape=(mid[:,2]<-116)&(mid[:,1]<20),tail=(pin>0))
 entry.update(regions={r:dict(count=int(m.sum()),down=round(float(np.mean(tips[m,1]<stem[m,1])),3),average=(tips[m]-stem[m]).mean(0).round(1).tolist()) for r,m in tags.items()if m.sum()})
 if not os.getenv('GEOMETRY_ONLY'):
  s,F=closed(P,f)
  ids=np.flatnonzero((t>=.09)&(Q[:,1]>-175))
  dist,face,q,nm=igl.signed_distance(np.ascontiguousarray(Q[ids]),s,F,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
  m=face<len(f);ids=ids[m];dist=dist[m]
  inside=dist<-.5
  index=ids[np.argmin(dist)]
  entry.update(probes=len(ids),inside05=int(inside.sum()),inside2=int((dist<-2.).sum()),deepest=round(float(dist.min()),2),where=Q[index].round(1).tolist(),
    penetration=round(float(np.mean(inside)*100),3),intrusionsPerStrand=len(np.unique(g[ids[inside]-start[0]])))
  idxs=ids[np.argsort(dist)[:6]]
  entry.update(deepAt=Q[idxs].round(1).tolist())
  np.savez_compressed(base/(k+'-depth.npz'),i=ids,d=dist.astype('f4'))
 print(k,entry['name'],entry.get('maxGap',0).__round__(4),entry['over105'],entry['p99Turn'],entry.get('penetration'),entry.get('inside2'),entry.get('deepest'),entry.get('where'),flush=True)
 writejson('qa/'+key+'.json',record)
