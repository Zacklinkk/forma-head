"""Adult-size statistical regularizer. Fit only on public NIOSH
anthropometry, separate from portrait validation and renderer trials."""
from pathlib import Path
import numpy as np,json,csv
root=Path('build/v75')
def load():
 file=root/'stats/RespiratorUsersData-all-subjects.csv'
 rows=[]
 fields='INTPUPBR MINFRBR MAXFRBR BIZYGOBR BIGONLBR MENSELL NOSEBR LIPLTH HEADBR BITCOR HEADLTH'.split()
 for r in csv.DictReader(file.open(encoding='latin1')):
  try:v=[float(r[k].replace(',',''))for k in fields]
  except (ValueError,AttributeError,KeyError):continue
  if all(0<z<1000 for z in v):rows.append(v)
 return np.asarray(rows),fields
def make(rows):
 # The application has no absolute scale. Express distances relative
 # to pupil spacing, then regularize against the mean of the inputs.
 scale=63.24/rows[:,0,None]
 r=rows*scale
 x=r[:,1:8];y=r[:,8:]
 def pred(x,y,z):
  mu=x.mean(0);center=y.mean(0);st=x.std(0)
  u=(x-mu)/st
  inv=np.linalg.solve(u.T@u+len(x)*.24*np.eye(u.shape[1]),u.T@(y-center))
  return center+((z-mu)/st)@inv,inv/st[:,None],mu,center,st
 scores=[]
 for i in range(5):
  test=np.arange(len(x))%5==i;tr=~test
  fit,_,_,m,_=pred(x[tr],y[tr],x[test])
  scores.extend(np.c_[np.abs(y[test]-fit),np.abs(y[test]-m)].tolist())
 _,B,mu,my,dev=pred(x,y,x)
 neat=lambda a:a.round(6).tolist()
 q=dict(samples=len(rows),xmean=neat(mu),ymean=neat(my),deviation=neat(dev),slope=neat(B))
 return q,neat(np.mean(scores,0))
if __name__=='__main__':
 rows,fields=load()
 fit,errs=make(rows)
 print(len(rows),fields,rows.mean(0).round(2))
 print(fit)
 print('5-fold relative MAE vs mean',errs)
 write=lambda name,d:Path(name).write_text(json.dumps(d,indent=2)+'\n')
 write('qa/v75/prior.json',dict(**fit,features=fields,absErrorFit=errs[:3],absErrorMean=errs[3:],units='scene mm, normalized to 63.24 pupil spacing. BITCOR is an arc, not head height'))
 write('src/lib/cranial-prior.json',fit)
