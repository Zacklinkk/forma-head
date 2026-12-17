from strata import *
root=Path('build/throat')
ids=np.fromfile(root/'atlas.id','u2')
f=np.fromfile(root/'skin.f','u4').reshape(-1,3).astype('i4')
cases=json.load(open(root/'cases.json'));out={}
for name,*test in cases:
 s=np.fromfile(root/(name+'.skin'),'f4').reshape(-1,3).astype(float)
 a=np.fromfile(root/(name+'.atlas'),'f4').reshape(-1,3).astype(float)
 k=(s[:,1]<-60.)&(s[:,1]>-261.)
 tree=Surface(s,f[k[f].all(1)])
 nm=norm(s,f)
 groups=[]
 for sel in [[231],[232,233,234,235,236,237],list(range(238,250))]:
  region=np.isin(ids,sel)&(a[:,1]>-218.)
  p=a[region];distance,j,q=tree.closest(p)
  normals=nm[tree.f[j]].mean(axis=1)
  dist=((p-q)*normals).sum(1)
  il=dist.argmax()
  groups.append({'sampled':len(p),'outside':int((dist>.01).sum()),'worst':round(float(dist[il]),3),'at':p[il].round(2).tolist()})
 out[name]=dict(thyroid=groups[0],cartilage=groups[1],intrinsic=groups[2])
 if name in ['source','neutral','flat','female','throatUp','throatDown','swallow']:
  mesh=Surface(s,f[(s[:,1]<-120.)[f].all(1)])
  h=np.linspace(-177.,-124.,150)
  X=np.c_[np.zeros(len(h)),h,np.full(len(h),30.)]
  pts,j=mesh.ray(X,np.array([[0.,0.,-1.]]))
  use=(j>=0)&(pts[:,2]<-12)
  out[name]['profile']=pts[use].round(2).tolist()
 print(name,[(s['outside'],s['worst'])for s in groups],flush=True)
writejson('qa/throat.json',out)

