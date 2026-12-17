"""Measure the final fitted geometry, using local rather than image space.
Run tests/guide-quality.mjs first. These are descriptive checks for the
bundled looks. A different direction can be a deliberate styling choice.
"""
from pathlib import Path
import json,os,numpy as np
base=Path('build/gcheck')
styles=json.loads((base/(os.getenv('CHECK','auditFinal')+'.json')).read_text())
report={}
def unit(p):
 return p/np.maximum(1.e-9,np.linalg.norm(p,axis=-1,keepdims=True))
def quant(p):
 return np.percentile(p,[10,50,90],axis=0).round(2).tolist()
def fraction(x):
 return round(float(np.mean(x)),4)
for key,spec in styles.items():
 k=int(key)
 a,n,tie=np.fromfile(base/(key+'.meta'),'u4').reshape(-1,3).astype('i8').T
 p=np.fromfile(base/(key+'.lines'),'f4').reshape(-1,3).astype('f8')
 e=a+n-1
 count=len(a)
 assert len(p)==e[-1]+1 and np.isfinite(p).all()
 at=lambda u:p[a+np.rint((n-1)*u).astype('i8')]
 roots=p[a];tips=p[e];mid=at(.49)
 x,y,z=roots.T
 step=np.linalg.norm(np.diff(p,axis=0),axis=1)
 step[e[:-1]]=0
 length=np.add.reduceat(np.r_[step,0.],a)
 directions=unit(at(.77)-at(.15))
 out=dict(name=spec['name'],guides=count,arcLengthMM=quant(length),regions={})
 for zone,mask in {'frontal':(z>-35)&(y>30),'crown':(y>=75)&(z<=-35),'temporal':(y<75)&(abs(x)>48)&(z<=-35)&(z>=-112),'posterior':(z<-112)&(y<75)}.items():
  if not mask.any():continue
  out['regions'][zone]={'count':int(mask.sum()),'arcLengthMM':quant(length[mask]),
    'medianHorizontalDisplacementMM':round(float(np.median((tips[mask]-roots[mask])[:,0])),2),
    'downwardEnd':fraction(tips[mask,1]<roots[mask,1]),'backwardEnd':fraction(tips[mask,2]<roots[mask,2])}
 if spec['kind']==1:
  # The default whorl is offset on the ellipsoidal scalp. Compare with
  # the actual tangent plane near its centre, excluding the singularity.
  R=roots[:,[0,2]]-[8.,-109.]
  radial=np.linalg.norm(R,axis=1)
  b=(radial>7.)&(radial<32.)&(y>75.)
  N=unit((roots-[0,12,-74])/np.square([73,97,102]))
  V=unit(directions-N*np.sum(directions*N,axis=1,keepdims=True))
  W=unit(V[b][:,[0,2]]);U=unit(R[b])
  out['whorl']={'count':int(b.sum()),'outward':fraction((U*W).sum(1)>0),
    'clockwiseXZ':fraction((U[:,1]*W[:,0]-U[:,0]*W[:,1])>0)}
 if tie.any():
  valid=tie>0
  pin=p[a[valid]+tie[valid]]
  centre=np.median(pin,axis=0)
  out['tie']={'count':len(pin),'centreMM':centre.round(2).tolist(),
   'bandRadiusMM':quant(np.linalg.norm(pin-centre,axis=1)),'belowKnot':fraction(tips[valid,1]<pin[:,1])}
 if spec['kind'] in [2,3]:
  mask=n>=28
  g=np.repeat(np.arange(count),n)
  q=p[a[0]:]
  lateral=(np.abs(q[:,0])>60.)&(q[:,1]>-119.)&(q[:,1]<-67.)&(q[:,2]<-61)&(q[:,2]>-81)
  out['sideLocks']=len(np.unique(g[lateral]))
  out['curtains']={'count':int(mask.sum()),'tipHeightMM':quant(tips[mask,1]),'belowFollicle':fraction(tips[mask,1]<y[mask])}
 report[k]=out
 print(k,spec['name'],count,out.get('whorl')or out.get('tie')or out.get('curtains')or out['arcLengthMM'])
Path('qa/guide-directions.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')

