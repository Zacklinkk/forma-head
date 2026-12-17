"""Conforming local subdivision of the lip, cheek and adjacent lower face.

The chart mesh may have two or more UVs at a welded geometric point. Every edge
decision is made on the welded mesh. Its copies on the UV islands all receive the
same edge decision. Points lie on a cubic Hermite arc in 3D. Anatomical indices,
UV coordinates and weights follow the original edge's parameter, even at a seam.
"""
from geom import *
from scipy.sparse import vstack
from envelope import boundaries
def edges(f):
 pairs=np.stack((f,np.roll(f,-1,1)),axis=2).reshape(-1,2)
 e,ix,count=np.unique(np.sort(pairs,axis=1),axis=0,return_inverse=True,return_counts=True)
 return e,ix.reshape(f.shape),count
def split(f,m):
 # m is an array of midpoint indices with -1 on unsplit edges.
 # Cyclic permutations retain the winding of every original triangle.
 facegroups=[]
 bits=(m>=0)@np.array([1,2,4])
 for k in range(8):
  ok=bits==k
  t=f[ok];h=m[ok]
  def add(*a):facegroups.append(np.column_stack(a))
  if k==0:facegroups.append(t);continue
  if k in [1,2,4]:
   offset=[1,2,4].index(k)
   a,b,c=np.roll(t,-offset,1).T;u=h[:,offset]
   add(a,u,c);add(u,b,c)
  elif k in [3,6,5]:
   offset=[3,6,5].index(k)
   a,b,c=np.roll(t,-offset,1).T;u,v,_=np.roll(h,-offset,1).T
   add(u,b,v);add(a,u,v);add(a,v,c)
  else:
   a,b,c=t.T;u,v,w=h.T
   add(a,u,w);add(b,v,u);add(c,w,v);add(u,v,w)
 return np.concatenate(facegroups).astype('i4')
def arc(V,F,E):
 n=norm(V,F)
 a,b=E.T;d=V[b]-V[a]
 l=n[a];r=n[b]
 t=lambda v:(d*v).sum(1)[:,None]*v
 # Slope-limited cubic projection. Avoid bulging when normals disagree at a fold.
 blend=smooth(-.23,.73,np.sum(l*r,1))*.129
 return .5*(V[a]+V[b])+blend[:,None]*(t(r)-t(l))
def adapt_once(p,vs,f,vid,ix,tex,T,vis,reference,level):
 e,order,count=edges(f)
 # Use the same reference array in the two fits, independent of the final silhouette.
 mid=reference[e].mean(axis=1)
 x,y,z=mid.T;a=abs(x)
 length=np.linalg.norm(reference[e[:,1]]-reference[e[:,0]],axis=1)
 cheek=(y< -9.)&(y> -113.)&(z> -51.)&(a<70.8)
 lip=(abs(y+70.)<18.5)&(z>2.3)&(a<37.)
 chin=(y< -72.)&(y> -122.)&(z> -21.)&(a<45.)
 active=(count==2)&((cheek&(length>(.83 if level==0 else 1.29)))|(lip&(length>(.43 if level==0 else .76)))|(chin&(length>(.87 if level==0 else 1.18))))
 # Leave a one-ring buffer around the oral/lid openings.
 fixed=np.zeros(len(p),bool);fixed[e[count==1]]=1
 active&=~(fixed[e[:,0]]|fixed[e[:,1]])
 unique=np.where(active)[0];E=e[unique];n=len(E)
 newIds=np.full(len(e),-1,'i4');newIds[active]=len(p)+np.arange(n)
 edgeid=newIds[order]
 uvEdges,uvOrder,_=edges(ix)
 lut=np.full(len(uvEdges),-1,'i4');lut[uvOrder]=edgeid
 use=lut>=0
 ue=uvEdges[use]
 uvCorner=np.full(len(lut),-1,'i4');uvCorner[use]=len(tex)+np.arange(len(ue))
 fi=split(f,edgeid);ti=split(ix,uvCorner[uvOrder])
 vi=np.r_[vid,lut[use]]
 assert np.array_equal(vi[ti],fi)
 assert not np.any(fi<0)
 extend=lambda V:np.concatenate((V,V[E].mean(1)))
 P=np.concatenate((p,arc(p,f,E)))
 V=extend(vs);guide=extend(reference)
 UV=np.concatenate((tex,tex[ue].mean(1)))
 if T is not None:T=vstack([T,.5*(T[E[:,0]]+T[E[:,1]])]).tocsr()
 return (P,V,fi,vi,ti,UV,T,vis),guide
def detail(p,vs,f,vid,ix,tex,T,vis,reference,log=False):
 result=(p,vs,f,vid,ix,tex,T,vis)
 def report(P,F):
  e,_,_=edges(F);m=P[e].mean(axis=1)
  length=np.linalg.norm(P[e[:,1]]-P[e[:,0]],axis=1)
  def regions(V):
   x,y,z=V.T;a=abs(x)
   return dict(cheeks=(y< -21)&(y> -98)&(z> -44)&(a>35)&(a<69),mouth=(y< -55)&(y> -90)&(z>3)&(a<35))
  mm=regions(m);cc=regions(P[F].mean(axis=1))
  return dict(vertices=len(P),faces=len(F),boundaries=sorted(len(i) for i in boundaries(F)),zones={k:dict(vertices=int(t.sum()),faces=int(cc[k].sum()),edgeMedian=float(np.median(length[mm[k]])),edge95=float(np.percentile(length[mm[k]],95)))for k,t in regions(P).items()})
 if log:stats=[report(p,f)]
 for k in range(2):
  result,reference=adapt_once(*result,reference,k)
  if log:stats.append(report(result[0],result[2]))
 if log:
  assert stats[0]['boundaries']==stats[-1]['boundaries']
  writejson('build/refine.json',stats);print('Refinement',stats[-1])
 return result

