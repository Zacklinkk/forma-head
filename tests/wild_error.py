"""300-W landmark comparison. No fitting of a correspondence map on test labels.
Results are diagnostics, not official 68-point benchmark scores.
Compute coverage for the intended face and split error sources by area.
"""
from pathlib import Path
import numpy as np,json,sys
root=Path('build/v75')
labels=json.loads((root/'wild-labels.json').read_text())
def matchpoints(name,k,d,frame):
 w,h=labels[k]['dims']
 gt=np.array(labels[k]['marks'],float)
 if name.startswith('wild-main') or name.startswith('auto'):
  gt=(gt+.5)*[d['iw']/w,d['ih']/h]-.5
  if d.get('roi'):
   roi=np.array(d['roi']); gt=(gt+.5-roi[:2])*[d['w']/roi[2], d['h']/roi[3]]-.5
 else:
  x,y,W,H=frame[k]['box']
  gt=((gt+.5)*[d['iw']/w,d['ih']/h]-[x,y])*[d['w']/W,d['h']/H]-.5
 return gt
def ij(points,src):
 return np.array([points[x]if type(x)==int else np.mean(points[x],axis=0) for x in src])
def pairwise(p):
 return np.linalg.norm(p,axis=-1)
def distpoly(points,line):
 a=line[:-1];v=line[1:]-a;f=points[:,None]-a[None]
 t=np.clip((v[None]*f).sum(2)/np.maximum((v*v).sum(1),1.e-7),0,1)
 return pairwise(f-t[:,:,None]*v[None]).min(1)
def errors(gt,x):
 p=np.array(x)[:,:2]
 span=np.linalg.norm(gt[36]-gt[45])
 # Hair, ears and scalp have no labels in 300-W. Only use jawline
 # distance, visible corners and 2D brow, lip and nose correspondences.
 groups={
 'eye':([36,39,42,45],[33,133,362,263]),
 'mouth':([48,54,51,57,62,66],[61,291,0,17,13,14]),
 'nose':([30,31,33,35],[4,98,2,327]),
 'brow':(list(range(17,27)),[[70,46],[63,53],[105,52],[66,65],[107,55],[336,285],[296,295],[334,282],[293,283],[300,276]])
 }
 point={k:pairwise(gt[i]-ij(p,j))/span for k,(i,j)in groups.items()}
 point['core']=np.hstack([point[k]for k in ['eye','mouth','nose']])
 line=p[[127,234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454,356]]
 point['jaw']=distpoly(gt[1:16],line)/span
 return {k:round(v.mean()*100,4)for k,v in point.items()}
def load(tag):
 return json.loads((root/tag/'results.json').read_text())
def reduce(tag):
 data=load(tag)
 frame={} if tag.startswith(('wild-main','auto')) else {i['id']:i for i in json.loads((root/(tag+'-jobs.json')).read_text())}
 out={}
 for k in sorted(labels):
  if k not in data:continue
  d=data[k]
  if not d.get('obs'):
   out[k]={'state':'multi'if '多张' in str(d.get('fail'))else 'miss'};continue
  gt=matchpoints(tag,k,d,frame)
  p=np.asarray(d['obs']['points'])[:,:2]
  def rect(q):return q.min(0),q.max(0)
  a,b=rect(gt[:48]);c,e=rect(p[[70,105,107,336,334,300,33,263,152,234,454,58,288,172,397,127,356]])
  cross=np.prod(np.maximum(0,np.minimum(b,e)-np.maximum(a,c)))
  iou=float(cross/np.maximum(1,np.prod(b-a)+np.prod(e-c)-cross))
  stats=errors(gt,p)
  mat=d['obs']['mat']
  yaw=float(np.degrees(np.arctan2(mat[8],mat[10])))
  out[k]={'state':'aligned' if iou>=.5 else 'offTarget','iou':round(iou,3),'angle':round(yaw,2),'width':round(np.linalg.norm(gt[36]-gt[45]),2),'errors':stats}
 return out
def summarise(data):
 labels=['eye','mouth','nose','brow','jaw','core']
 n=len(data)
 states={key:sum(row['state']==key for row in data.values()) for key in ('aligned','offTarget','multi','miss')}
 def stats(accept):
  subset=[r for r in data.values() if r['state']=='aligned'and accept(r)]
  if not subset:return {'n':0}
  return {'n':len(subset),**{k:[round(float(f([r['errors'][k]for r in subset])),3)for f in [np.median,lambda x:np.percentile(x,90)]]for k in labels}}
 return {'n':n,'states':states,'all':stats(lambda r:True),'frontal':stats(lambda r:abs(r['angle'])<=15),'oblique':stats(lambda r:abs(r['angle'])>15)}
if __name__=='__main__':
 summary={}
 for name in sys.argv[1:]or['wild-main','subject','reduced']:
  d=reduce(name)
  if len(d)!=600:raise RuntimeError((name,len(d)))
  print(name,json.dumps(summarise(d),separators=(',',':')))
  summary[name]=d
  Path('qa/v75/'+name+'-300W.json').write_text(json.dumps({'stats':summarise(d),'items':d},indent=1))
 if len(summary)>1:
  ids=[key for key,row in d.items() if all(df[key]['state']=='aligned'for df in summary.values())]
  shared={name:summarise({k:d[k]for k in ids})for name,d in summary.items()}
  Path('qa/v75/same-target-'+str(len(shared))+'.json').write_text(json.dumps(shared,indent=1))
  print('matched',len(ids),[s['all'].get('core') for s in shared.values()])
