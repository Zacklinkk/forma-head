"""Held-out shape comparison across independent topologies.
Use ratios. A photo alone has no absolute scale. Compare the projected upper
silhouette by radial support functions, avoiding topology/landmark dependencies.
"""
from iso_shapes import *
import json
source=root/os.getenv('OUT','isoFit')
info=json.loads((source/'predict.json').read_text())
def values(p):
 # nose tip defines the origin. Denominator is the outer ear-to-ear span
 # in a window around the face, excluding the shoulders.
 t=p[p[:,2].argmax()]
 x,y,z=(p.astype('d')-t).T
 left=(y>-47)&(y<54)&(z>-145)
 earSpan=np.ptp(x[left])
 points=dict(height=float(y.max()),width=float(np.ptp(x[y>56])),depth=-float(z[y>0].min()),cheek=float(np.ptp(x[(y>5)&(y<33)&(z>-90)])),earspan=float(earSpan))
 vals={k:v/earSpan for k,v in points.items()if k!='earspan'}
 vals['tallWide']=points['height']/points['width']
 vals['depthWide']=points['depth']/points['width']
 # Radial support of only the upper half. Weight directions, not vertex count.
 d=np.radians(np.arange(-70,71,5))
 m=y>44
 arc=np.array([(x[m]*np.sin(a)+y[m]*np.cos(a)).max() for a in d])/earSpan
 return vals,arc,points
pred={k:values(np.fromfile(source/(k+'.f32'),'f').reshape(-1,3))for k in info}
target={k:values(load(k)[0])for k in names}
rows={'scale':'ear span','classes':names,'target':{k:{'ratio':v[0],'raw':v[2]}for k,v in target.items()},'fits':{}}
for mode in ['prior','iso1','iso3','groom1','groom3']+(['iso4','groom4']if 'iso_medium_4'in pred else []):
 errs=[];details={}
 for k,(actual,sil,point) in target.items():
  key='prior'if mode=='prior'else mode[:-1]+'_'+k+'_'+mode[-1]
  v,arc,raw=pred[key];de={x:abs(v[x]-actual[x])*100 for x in actual}
  de['arc']=float(np.mean(np.abs(arc-sil))*100)
  errs.append(de)
  details[k]={'ratio':v,'raw':raw,'error':de,'state':info[key].get('state')}
 means={k:float(np.mean([o[k]for o in errs]))for k in errs[0]}
 rows['fits'][mode]={'maePoints':means,'results':details}
 print(mode,' '.join(k+'=%.2f'%v for k,v in means.items()),flush=True)
Path('qa/v75',source.name+'.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))

