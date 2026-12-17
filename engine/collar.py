from strata import *
import os
folder=os.getenv("FOLDER","collar")
root=Path("build")/folder
sf=np.fromfile(root/'shirt.F','u4').reshape(-1,3).astype('i4')
F=np.fromfile(root/'skin.F','u4').reshape(-1,3).astype('i4')
res={}
for (name,props,*ang) in json.load(open(root/'cases.json')):
 p=np.fromfile(root/(name+'.skin'),'f4').reshape(-1,3).astype('f8')
 s=np.fromfile(root/(name+'.shirt'),'f4').reshape(-1,3).astype('f8')
 sx,sy,sz=s.T
 group=np.arange(len(s))//164
 # Signed clearance with an oriented exterior, omit the collar opening where the
 # garment deliberately folds over the neck and the non-garment side of that fold.
 n=norm(s,sf)
 sg=np.sign(np.median((n*(s-[0,-246,-94])).sum(1)[group>12]))
 x,y,z=p.T
 region=(y<-146.) & (np.hypot(x,z+94)>67.)
 region|=(y<-190.) & (z<-90)
 reg=np.flatnonzero(region)
 more=F[region[F].all(1)]
 test=np.concatenate((p[reg],p[more].mean(axis=1)))
 d,j,q=Surface(s,sf).closest(test)
 out=(test-q)
 u=(n[sf[j]].mean(axis=1)*out).sum(1)*sg
 c=group[sf[j]].mean(1)
 ok=(c>=9)
 row={}
 for mask,label in [(test[:,2]<-94,'back'),(test[:,2]>=-94,'front')]:
  b=ok&mask
  if not b.any():continue
  i=np.argmax(np.where(b,u,-1e8))
  val=dict(count=int((b&(u>0)).sum()),maxOutside=round(float(u[i]),3),p=test[i].round(1).tolist(),group=round(float(c[i]),1))
  row[label]=val
  print(name,label,*val.values(),flush=True)
 res[name]=row
writejson('qa/'+folder+'.json',res)

