from wild_error import matchpoints,root,load,np,json,Path
import sys
run=sys.argv[1]if len(sys.argv)>1 else 'annotated'
def quant(a):return [round(float(x),3)for x in np.percentile(a,[50,90])]
def result(a):
 b=np.array([x['err'] for x in a])
 return {'count':len(b),'measures':{g:{l:quant(b[:,i,j])for j,l in enumerate(['mouth','eyes','nose','jaw','brow','core'])}for i,g in enumerate(groups)}}
groups=['detect','base','shared'] if run.startswith('shared')else ['detect','production','correct14','pins6','pins14','symmetric14','labelOnly']
o=json.loads(Path('qa/v75/'+run+'.json').read_text())['errors']
db=load('subject');raw=db
jobs={i['id']:i for i in json.loads((root/'subject-jobs.json').read_text())}
rows=[]
for k,z in o.items():
 gt=matchpoints('subject',k,db[k],jobs)
 span=np.linalg.norm(gt[36]-gt[45]);gap=np.linalg.norm(gt[62]-gt[66])/span
 ratio=np.linalg.norm(gt[48]-gt[54])/span
 brow=np.linalg.norm(gt[19]-gt[24])/span
 smile=np.linalg.norm((gt[48]+gt[54])*.5-(gt[62]+gt[66])*.5)/span
 err=[[z[g][l]for l in ['mouth','eye','nose','jaw','brow','core']]for g in groups]
 rows.append({'key':k,'opening':gap,'width':ratio,'smile':smile,'yaw':abs(np.degrees(np.arctan2(raw[k]['obs']['mat'][8],raw[k]['obs']['mat'][10]))),'err':err})
report={'all':result(rows)}
for k in ['opening','width','smile','yaw']:
 s=sorted(rows,key=lambda v:v[k]);n=len(s)//4
 for i,d in enumerate((s[:n],s[-n:])):
  a=result(d);a['range']=[d[0][k],d[-1][k]]
  report[k+str(i)]=a
for l,d in report.items():print(l,d['count'],' '.join(str(d['measures'][g]['mouth'][0])for g in groups))
Path('qa/v75/'+run+'-regions.json').write_text(json.dumps(report,indent=2))

